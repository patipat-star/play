import mqtt, { type MqttClient } from 'mqtt';
import { reduceRoom, uidGen, type Action, type LoggedAction, type PlayerInfo, type RoomConfig, type RoomDoc, type RoomView } from './room';

/**
 * ตัวควบคุมห้อง
 * - เจ้าของห้อง (host) เป็น "ผู้เรียงลำดับ" (sequencer): รับคำขอ ประทับเวลา แล้วต่อท้าย log
 * - ผู้เล่นอีกฝ่ายส่ง "คำขอ" ไปยัง host และส่งซ้ำจนกว่าจะเห็นใน log (ทนเน็ตหลุด)
 * - log ทั้งก้อนถูกเก็บเป็น retained message บน MQTT broker → รีเฟรชแล้วกู้สถานะได้ทันที
 * - โหมดเครื่องเดียว: เก็บ log ใน localStorage
 */
const PUBLIC_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
];
/** สำหรับทดสอบ: ตั้ง localStorage 'bh.brokers' = JSON array ของ URL broker */
function brokerList(): string[] {
  try {
    const o = JSON.parse(localStorage.getItem('bh.brokers') ?? 'null');
    if (Array.isArray(o) && o.length) return o;
  } catch {
    /* ignore */
  }
  return PUBLIC_BROKERS;
}
export const BROKERS = brokerList();
export const PREFIX = 'boardhub-th/v1';

export type ConnState = 'connecting' | 'online' | 'reconnecting' | 'notfound' | 'error';

export interface LobbyEntry {
  code: string;
  game: string;
  hostName: string;
  hostAvatar: string;
  createdAt: number;
  broker: number;
  opts?: RoomConfig['opts'];
  /** ห้องจับคู่อัตโนมัติ (เปิดลิงก์หลักแล้วเข้าห้องเลย) */
  auto?: boolean;
  hostUid?: string;
  /** เวลาล่าสุดที่ host ยืนยันว่ายังอยู่ (heartbeat) */
  ts?: number;
}

type Listener = () => void;

const VALID = new Set(['start', 'menu', 'join', 'move', 'undo-req', 'undo-ok', 'undo-no', 'resign', 'draw-offer', 'draw-ok', 'draw-no', 'chat', 'rematch']);

export class RoomController {
  doc: RoomDoc | null = null;
  view: RoomView | null = null;
  conn: ConnState = 'connecting';
  isHost = false;
  /** เวลาของ host - เวลาเครื่องนี้ (มิลลิวินาที) */
  offset = 0;
  peerOnline: Record<string, boolean> = {};
  /** เวลาที่อีกฝ่ายหลุด (ใช้ผ่อนผันเวลาเดิน) */
  peerOfflineAt: Record<string, number> = {};
  /** เวลาที่เครื่องนี้ต่อสำเร็จล่าสุด */
  onlineSince = 0;
  broker = 0;
  private client: MqttClient | null = null;
  private pending = new Map<string, Action & { id: string }>();
  private listeners = new Set<Listener>();
  private resendTimer: ReturnType<typeof setInterval> | null = null;
  private notFoundTimer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;
  readonly me: PlayerInfo;
  readonly code: string;

  private brokerUrls: string[];
  constructor(code: string, me: PlayerInfo, brokerUrls: string[] = BROKERS) {
    this.brokerUrls = brokerUrls;
    this.code = code;
    this.me = me;
  }

  subscribe(fn: Listener) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit() {
    this.listeners.forEach((f) => f());
  }
  private setDoc(doc: RoomDoc) {
    this.doc = doc;
    this.view = reduceRoom(doc);
    // ลบคำขอที่ host บันทึกแล้วออกจากคิว
    for (const id of [...this.pending.keys()]) if (this.view.ids.has(id)) this.pending.delete(id);
    this.emit();
  }
  now() {
    return Date.now() + this.offset;
  }

  // ------------------------- โหมดเครื่องเดียว -------------------------
  startLocal(doc: RoomDoc) {
    this.isHost = true;
    this.conn = 'online';
    this.setDoc(doc);
  }

  // ------------------------- โหมดออนไลน์ -------------------------
  private topic(s: string) {
    return `${PREFIX}/r/${this.code}/${s}`;
  }

  /** สร้างห้องใหม่ (เป็น host) */
  async create(config: RoomConfig, brokerIndex = 0) {
    this.isHost = true;
    const doc: RoomDoc = { config, host: this.me, log: [] };
    await this.connect(brokerIndex, false);
    this.setDoc(doc);
    this.publishDoc();
    this.publishLobby();
    this.startBeat();
  }

  private beat: ReturnType<typeof setInterval> | null = null;
  /** host ประกาศซ้ำทุก 15 วินาทีว่าห้องยังรออยู่ (ห้องร้างจะหมดอายุเองจากรายการ) */
  private startBeat() {
    this.beat ??= setInterval(() => {
      if (this.isHost && this.view?.status === 'waiting' && this.client?.connected) this.publishLobby();
    }, 15_000);
  }

  /** เข้าห้องที่มีอยู่ (ถ้าเป็น host เดิมจะกลับมาคุมห้องต่อ) */
  async join(brokerIndex?: number) {
    const once = brokerIndex !== undefined ? [brokerIndex, ...this.brokerUrls.map((_, i) => i).filter((i) => i !== brokerIndex)] : this.brokerUrls.map((_, i) => i);
    // เซิร์ฟเวอร์สาธารณะบางตัวต่อไม่ติดเป็นครั้งคราว: วนลองทุกตัว 2 รอบก่อนบอกว่าไม่พบห้อง
    const order = [...once, ...once];
    for (const i of order) {
      if (this.closed) return;
      try {
        await this.connect(i, true);
        const found = await this.waitForDoc(4500);
        if (found) return;
        this.client?.end(true);
        this.client = null;
      } catch {
        this.client?.end(true);
        this.client = null;
      }
    }
    if (!this.closed) {
      this.conn = 'notfound';
      this.emit();
    }
  }

  private waitForDoc(ms: number) {
    return new Promise<boolean>((resolve) => {
      if (this.doc) return resolve(true);
      const un = this.subscribe(() => {
        if (this.doc) {
          un();
          clearTimeout(t);
          resolve(true);
        }
      });
      const t = setTimeout(() => {
        un();
        resolve(!!this.doc);
      }, ms);
    });
  }

  private connect(index: number, asGuest: boolean) {
    this.broker = index;
    this.conn = 'connecting';
    this.emit();
    return new Promise<void>((resolve, reject) => {
      const client = mqtt.connect(this.brokerUrls[index], {
        clientId: `bh_${this.me.uid}_${Math.random().toString(36).slice(2, 8)}`,
        clean: true,
        connectTimeout: 6000,
        reconnectPeriod: 2000,
        keepalive: 30,
        will: { topic: this.topic(`p/${this.me.uid}`), payload: '', retain: true, qos: 1 },
      });
      this.client = client;
      let first = true;
      const fail = setTimeout(() => {
        if (first) {
          first = false;
          reject(new Error('timeout'));
        }
      }, 7000);
      client.on('connect', () => {
        this.conn = 'online';
        this.onlineSince = Date.now();
        client.subscribe([this.topic('doc'), this.topic('in'), this.topic('p/+')], { qos: 1 });
        client.publish(this.topic(`p/${this.me.uid}`), '1', { retain: true, qos: 1 });
        if (this.isHost && this.doc) this.publishDoc();
        this.flushPending();
        this.emit();
        if (first) {
          first = false;
          clearTimeout(fail);
          resolve();
        }
      });
      client.on('reconnect', () => {
        if (!first) {
          this.conn = 'reconnecting';
          this.emit();
        }
      });
      client.on('offline', () => {
        if (!first) {
          this.conn = 'reconnecting';
          this.emit();
        }
      });
      client.on('error', () => {
        if (first) {
          first = false;
          clearTimeout(fail);
          reject(new Error('error'));
        }
      });
      client.on('message', (topic, payload) => this.onMessage(topic, payload.toString(), asGuest));
      this.resendTimer ??= setInterval(() => this.flushPending(), 2500);
    });
  }

  private onMessage(topic: string, text: string, asGuest: boolean) {
    if (topic.startsWith(this.topic('p/'))) {
      const uid = topic.slice(this.topic('p/').length);
      const on = text === '1';
      if (!on && this.peerOnline[uid] !== false) this.peerOfflineAt = { ...this.peerOfflineAt, [uid]: Date.now() };
      this.peerOnline = { ...this.peerOnline, [uid]: on };
      this.emit();
      return;
    }
    if (!text) return;
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      return;
    }
    if (topic === this.topic('doc')) {
      const d = data as RoomDoc & { sentAt?: number };
      if (!d?.config || !Array.isArray(d.log) || d.config.code !== this.code) return;
      if (this.isHost && this.doc && d.log.length <= this.doc.log.length) return; // host ถือฉบับล่าสุดเอง
      if (d.host.uid === this.me.uid) {
        // host กลับมาหลังรีเฟรช: รับ log ล่าสุดแล้วคุมห้องต่อ
        this.isHost = true;
        this.startBeat();
        if (!this.doc || d.log.length >= this.doc.log.length) this.setDoc({ config: d.config, host: d.host, log: d.log });
        return;
      }
      if (d.sentAt) this.offset = d.sentAt - Date.now();
      this.setDoc({ config: d.config, host: d.host, log: d.log });
      if (asGuest) this.ensureJoined();
      return;
    }
    if (topic === this.topic('in') && this.isHost && this.doc) {
      const a = data as LoggedAction;
      if (!a || typeof a.id !== 'string' || !VALID.has(a.t)) return;
      if (this.view?.ids.has(a.id)) return;
      if (JSON.stringify(a).length > 2000) return;
      this.append(a);
    }
  }

  private joinedOnce = false;
  private ensureJoined() {
    if (this.joinedOnce || !this.view) return;
    this.joinedOnce = true;
    const seated = this.view.seats.some((s) => s?.uid === this.me.uid);
    if (!seated && this.view.status === 'waiting') this.send({ t: 'join', uid: this.me.uid, name: this.me.name, avatar: this.me.avatar });
  }

  /** host: ต่อท้าย log แล้วเผยแพร่ */
  private append(a: Action & { id?: string }) {
    if (!this.doc) return;
    const entry = { ...a, id: a.id ?? uidGen(), at: Date.now() } as LoggedAction;
    this.setDoc({ ...this.doc, log: [...this.doc.log, entry] });
    this.publishDoc();
    if (this.doc.config.mode === 'online') this.publishLobby();
  }

  private publishDoc() {
    if (!this.doc) return;
    if (this.doc.config.mode === 'local') {
      saveLocal(this.doc);
      return;
    }
    this.client?.publish(this.topic('doc'), JSON.stringify({ ...this.doc, sentAt: Date.now() }), { retain: true, qos: 1 });
  }

  private publishLobby() {
    if (!this.client || !this.doc || !this.view) return;
    const t = `${PREFIX}/lobby/${this.code}`;
    if (this.doc.config.public && this.view.status === 'waiting') {
      const e: LobbyEntry = {
        code: this.code,
        game: this.doc.config.pick ? '' : this.doc.config.game,
        hostName: this.doc.host.name,
        hostAvatar: this.doc.host.avatar,
        createdAt: this.doc.config.createdAt,
        broker: this.broker,
        opts: this.doc.config.pick ? undefined : this.doc.config.opts,
        auto: !!this.doc.config.auto,
        hostUid: this.doc.host.uid,
        ts: Date.now(),
      };
      this.client.publish(t, JSON.stringify(e), { retain: true, qos: 1 });
    } else this.client.publish(t, '', { retain: true, qos: 1 });
  }

  /** ส่งการกระทำ: host ต่อท้ายเอง, ผู้เล่นอื่นส่งคำขอและรอให้ host บันทึก */
  send(a: Action) {
    if (this.isHost) return this.append(a);
    const withId = { ...a, id: uidGen() };
    this.pending.set(withId.id, withId);
    this.flushPending();
  }

  /** host เท่านั้น: ให้บอทเดิน / ตัดสินหมดเวลา */
  hostSend(a: Action) {
    if (this.isHost) this.append(a);
  }

  private flushPending() {
    if (!this.client?.connected) return;
    for (const a of this.pending.values()) this.client.publish(this.topic('in'), JSON.stringify(a), { qos: 1 });
  }

  close() {
    this.closed = true;
    if (this.resendTimer) clearInterval(this.resendTimer);
    if (this.beat) clearInterval(this.beat);
    if (this.notFoundTimer) clearTimeout(this.notFoundTimer);
    if (this.client) {
      if (this.isHost) this.client.publish(`${PREFIX}/lobby/${this.code}`, '', { retain: true });
      this.client.publish(this.topic(`p/${this.me.uid}`), '', { retain: true });
      this.client.end();
    }
    this.listeners.clear();
  }
}

// ------------------------- รายการห้องสาธารณะ -------------------------
export function watchLobby(onChange: (rooms: LobbyEntry[]) => void, broker = 0, urls = BROKERS) {
  const rooms = new Map<string, LobbyEntry>();
  let client: MqttClient | null = null;
  try {
    client = mqtt.connect(urls[broker] ?? urls[0], { connectTimeout: 6000, reconnectPeriod: 4000, clientId: `bhl_${uidGen()}` });
    client.on('connect', () => client!.subscribe(`${PREFIX}/lobby/+`));
    client.on('message', (topic, payload) => {
      const code = topic.split('/').pop()!;
      const text = payload.toString();
      if (!text) rooms.delete(code);
      else {
        try {
          const e = JSON.parse(text) as LobbyEntry;
          // แสดงเฉพาะห้องที่สร้างไม่เกิน 30 นาที
          if (Date.now() - e.createdAt < 30 * 60_000 && /^\d{6}$/.test(e.code)) rooms.set(code, e);
          else rooms.delete(code);
        } catch {
          rooms.delete(code);
        }
      }
      onChange([...rooms.values()].sort((a, b) => b.createdAt - a.createdAt));
    });
  } catch {
    /* ไม่มีเน็ต: แสดงรายการว่าง */
  }
  return () => {
    client?.end(true);
  };
}

// ------------------------- เก็บเกมเครื่องเดียว -------------------------
const LOCAL_KEY = 'bh.local.';
export function saveLocal(doc: RoomDoc) {
  try {
    localStorage.setItem(LOCAL_KEY + doc.config.code, JSON.stringify(doc));
  } catch {
    /* storage เต็ม/ถูกปิด */
  }
}
export function loadLocal(code: string): RoomDoc | null {
  try {
    const t = localStorage.getItem(LOCAL_KEY + code);
    return t ? (JSON.parse(t) as RoomDoc) : null;
  } catch {
    return null;
  }
}

// ------------------------- จับคู่อัตโนมัติ -------------------------
/** ห้องอัตโนมัติที่ยังมี host อยู่จริง (heartbeat ไม่เกิน 50 วินาที) และยังรอคนที่ 2 */
export function isLiveAutoRoom(e: LobbyEntry, now = Date.now()) {
  return !!e.auto && !e.game && typeof e.ts === 'number' && now - e.ts < 50_000;
}

/** เรียงห้องตามลำดับ "เก่าก่อน" แบบกำหนดได้ ทุกเครื่องได้ลำดับเดียวกัน */
export function olderRoom(a: LobbyEntry, b: LobbyEntry) {
  return a.createdAt !== b.createdAt ? a.createdAt - b.createdAt : a.code < b.code ? -1 : a.code > b.code ? 1 : 0;
}

export function pickAutoRoom(rooms: LobbyEntry[], myUid: string, skip: Set<string>, now = Date.now()) {
  return rooms.filter((e) => isLiveAutoRoom(e, now) && e.hostUid !== myUid && !skip.has(e.code)).sort(olderRoom)[0] ?? null;
}

/**
 * สแกนรายการห้องจากทุก broker พร้อมกัน
 * (เครื่องสองเครื่องอาจต่อ broker ได้ไม่เหมือนกัน ถ้าดูแค่ตัวแรกจะมองไม่เห็นห้องของอีกฝ่าย)
 * broker ที่คืนให้ = ตัวลำดับต้นสุดที่ต่อได้ ใช้สร้างห้องใหม่
 */
export function scanLobby(ms = 1500, urls = BROKERS): Promise<{ broker: number; rooms: LobbyEntry[] }> {
  return new Promise((resolve, reject) => {
    const found = new Map<string, LobbyEntry>();
    const ok: number[] = [];
    let pending = urls.length;
    const finish = () => {
      if (--pending > 0) return;
      if (!ok.length) return reject(new Error('offline'));
      resolve({ broker: Math.min(...ok), rooms: [...found.values()] });
    };
    urls.forEach((url, broker) => {
      const rooms = new Map<string, LobbyEntry>();
      let client: MqttClient;
      try {
        client = mqtt.connect(url, { connectTimeout: 5000, reconnectPeriod: 0, clientId: `bhs_${uidGen()}` });
      } catch {
        finish();
        return;
      }
      let done = false;
      const end = (connected: boolean) => {
        if (done) return;
        done = true;
        clearTimeout(fail);
        client.end(true);
        if (connected) {
          ok.push(broker);
          for (const [code, e] of rooms) if (!found.has(code)) found.set(code, { ...e, broker });
        }
        finish();
      };
      const fail = setTimeout(() => end(false), 6000);
      client.on('error', () => end(false));
      client.on('close', () => end(false));
      client.on('connect', () => {
        clearTimeout(fail);
        client.subscribe(`${PREFIX}/lobby/+`);
        setTimeout(() => end(true), ms);
      });
      client.on('message', (topic, payload) => {
        const code = topic.split('/').pop()!;
        try {
          const t = payload.toString();
          if (t) rooms.set(code, JSON.parse(t) as LobbyEntry);
          else rooms.delete(code);
        } catch {
          /* ignore */
        }
      });
    });
  });
}
