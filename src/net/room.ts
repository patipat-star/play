import { GAMES, findMove } from '../games';
import type { GameId, GameOptions, GameStatus, Player } from '../games/types';

/**
 * ระบบห้องแบบ "บันทึกการกระทำ" (Action Log / Event Sourcing)
 * - ทุกเหตุการณ์ (เข้าห้อง, เดิน, ขอย้อน, ยอมแพ้, แชท) ถูกต่อท้าย log ตามลำดับเดียว
 * - สถานะห้องคำนวณใหม่จาก log ด้วยฟังก์ชันบริสุทธิ์ reduceRoom() → ทุกเครื่องได้ผลตรงกันเสมอ
 * - การกระทำที่ผิดกติกา (เช่นเดินผิดตา, กดพร้อมกัน) ถูกเพิกเฉยอย่างกำหนดได้ จึงไม่เกิด race condition
 */
export interface PlayerInfo {
  uid: string;
  name: string;
  avatar: string;
  bot?: 1 | 2 | 3;
}

export interface RoomConfig {
  code: string;
  game: GameId;
  opts?: GameOptions;
  /** วินาทีต่อตา (0 = ไม่จำกัด) */
  moveTime: number;
  /** เวลาเกมรวมต่อคน หน่วยวินาที แบบนาฬิกาหมากรุก (0/ไม่มี = ไม่จำกัด) */
  gameTime?: number;
  /** วินาทีที่รอผู้เล่นเข้าห้อง */
  waitTime: number;
  allowUndo: boolean;
  public: boolean;
  /** 'online' = ออนไลน์, 'local' = เครื่องเดียว (เล่นกับเพื่อน/บอท) */
  mode: 'online' | 'local';
  hostSeat: Player;
  createdAt: number;
  /** true = สร้างห้องก่อน แล้วค่อยเลือกเกมในห้อง (game เป็นค่าเริ่มต้นเท่านั้น) */
  pick?: boolean;
  /** ห้องจับคู่อัตโนมัติ */
  auto?: boolean;
}

export type Action =
  | { t: 'join'; uid: string; name: string; avatar: string }
  | { t: 'bot'; level: 1 | 2 | 3 }
  | { t: 'move'; uid: string; key: string }
  | { t: 'undo-req'; uid: string }
  | { t: 'undo-ok'; uid: string }
  | { t: 'undo-no'; uid: string }
  | { t: 'undo-now'; uid: string }
  | { t: 'resign'; uid: string }
  | { t: 'draw-offer'; uid: string }
  | { t: 'draw-ok'; uid: string }
  | { t: 'draw-no'; uid: string }
  | { t: 'timeout'; seat: Player }
  | { t: 'chat'; uid: string; text: string }
  | { t: 'rematch'; uid: string }
  | { t: 'start'; uid: string; game: GameId; opts?: GameOptions; moveTime: number; gameTime?: number; allowUndo: boolean }
  | { t: 'menu'; uid: string };

export type LoggedAction = Action & { id: string; at: number };

export interface RoomDoc {
  config: RoomConfig;
  host: PlayerInfo;
  log: LoggedAction[];
}

export interface ChatLine {
  uid: string;
  name: string;
  text: string;
  at: number;
}

export interface RoomView {
  config: RoomConfig;
  /** ผู้เล่นตามที่นั่ง: index 0 = ฝ่ายเดินก่อน */
  seats: [PlayerInfo | null, PlayerInfo | null];
  /** waiting = รอคนที่ 2, choosing = ครบ 2 คน กำลังเลือกเกม */
  status: 'waiting' | 'choosing' | 'playing' | 'over';
  initial: unknown;
  state: unknown;
  moves: unknown[];
  states: unknown[];
  turnStart: number;
  /** เวลาเกมที่เหลือของแต่ละฝ่าย (มิลลิวินาที) ไม่รวมตาที่กำลังเดินอยู่ */
  bank: [number, number];
  result: GameStatus | null;
  pendingUndo: Player | null;
  pendingDraw: Player | null;
  chat: ChatLine[];
  round: number;
  rematch: Player[];
  /** ผลลัพธ์ของรอบที่จบไปแล้ว (สำหรับบันทึกประวัติ) */
  finishedRounds: { round: number; game: GameId; opts?: GameOptions; seats: [PlayerInfo, PlayerInfo]; moves: unknown[]; result: GameStatus }[];
  /** id ของ action ทั้งหมดใน log (ใช้ตรวจว่าคำขอถูกบันทึกแล้วหรือยัง) */
  ids: Set<string>;
  lastAt: number;
  /** ข้อความแจ้งเตือนล่าสุด เช่น "ขอเดินย้อนถูกปฏิเสธ" */
  notice: { text: string; at: number } | null;
}

export const BOT_UID = 'bot';

export function seatOf(v: RoomView, uid: string): Player | null {
  if (v.seats[0]?.uid === uid && v.seats[1]?.uid === uid) return v.config.mode === 'local' ? (GAMES[v.config.game].turn(v.state) as Player) : 0;
  if (v.seats[0]?.uid === uid) return 0;
  if (v.seats[1]?.uid === uid) return 1;
  return null;
}

function freshGame(v: RoomView) {
  const g = GAMES[v.config.game];
  v.initial = g.create(v.config.opts);
  v.state = v.initial;
  v.moves = [];
  v.states = [v.initial];
  v.result = null;
  v.pendingUndo = null;
  v.pendingDraw = null;
  v.rematch = [];
  const bank = (v.config.gameTime ?? 0) * 1000;
  v.bank = [bank, bank];
}

/** ค่าเวลาเกมที่รับได้: 0 (ไม่จำกัด) หรือ 5–120 นาที ทีละ 5 นาที */
export function validGameTime(s: unknown): boolean {
  return s === undefined || s === 0 || (typeof s === 'number' && s % 300 === 0 && s >= 300 && s <= 7200);
}

export function reduceRoom(doc: RoomDoc): RoomView {
  let g = GAMES[doc.config.game];
  const v: RoomView = {
    config: { ...doc.config },
    seats: [null, null],
    status: 'waiting',
    initial: null,
    state: null,
    moves: [],
    states: [],
    turnStart: doc.config.createdAt,
    bank: [0, 0],
    result: null,
    pendingUndo: null,
    pendingDraw: null,
    chat: [],
    round: 1,
    rematch: [],
    finishedRounds: [],
    ids: new Set(),
    lastAt: doc.config.createdAt,
    notice: null,
  };
  v.seats[doc.config.hostSeat] = doc.host;
  freshGame(v);
  const other = (p: Player): Player => (p === 0 ? 1 : 0);
  const finish = (res: GameStatus, at: number) => {
    v.status = 'over';
    v.result = res;
    v.pendingDraw = null;
    v.pendingUndo = null;
    v.finishedRounds.push({ round: v.round, game: v.config.game, opts: v.config.opts, seats: [v.seats[0]!, v.seats[1]!], moves: v.moves.slice(), result: res });
    v.lastAt = at;
  };
  const name = (s: Player) => v.seats[s]?.name ?? '';
  const startIfReady = (at: number) => {
    if (v.status === 'waiting' && v.seats[0] && v.seats[1]) {
      v.status = v.config.pick ? 'choosing' : 'playing';
      v.turnStart = at;
    }
  };
  /** หักเวลาที่ใช้ไปในตาปัจจุบันออกจากเวลาเกมของฝ่ายที่ถึงตา (เรียกก่อนเปลี่ยน turnStart) */
  const spend = (at: number) => {
    if (v.status !== 'playing' || !v.config.gameTime) return;
    const t = g.turn(v.state) as Player;
    v.bank[t] = Math.max(0, v.bank[t] - Math.max(0, at - v.turnStart));
  };
  /** ที่นั่งของผู้กระทำ (ในโหมดเครื่องเดียว ผู้กระทำคือฝ่ายที่ถึงตา) */
  const actor = (uid: string): Player | null => seatOf(v, uid);

  for (const a of doc.log) {
    if (v.ids.has(a.id)) continue;
    v.ids.add(a.id);
    switch (a.t) {
      case 'join': {
        if (v.seats[0]?.uid === a.uid || v.seats[1]?.uid === a.uid) break; // กลับเข้าห้องเดิม
        const empty = v.seats[0] ? (v.seats[1] ? null : 1) : 0;
        if (empty === null || v.status !== 'waiting') break; // ห้องเต็ม = เป็นผู้ชม
        v.seats[empty] = { uid: a.uid, name: a.name.slice(0, 24), avatar: a.avatar };
        startIfReady(a.at);
        break;
      }
      case 'bot': {
        const empty = v.seats[0] ? (v.seats[1] ? null : 1) : 0;
        if (empty === null || v.status !== 'waiting') break;
        v.seats[empty] = { uid: BOT_UID, name: `บอท ${['', 'ง่าย', 'กลาง', 'ยาก'][a.level]}`, avatar: '🤖', bot: a.level };
        startIfReady(a.at);
        break;
      }
      case 'move': {
        if (v.status !== 'playing') break;
        const turn = g.turn(v.state) as Player;
        const seat = v.seats[turn];
        if (!seat || seat.uid !== a.uid) break; // ไม่ใช่ตาของผู้เล่นนี้ (กดพร้อมกัน/ผิดตา) → เพิกเฉย
        const m = findMove(v.config.game, v.state, a.key);
        if (!m) break;
        spend(a.at);
        v.state = g.apply(v.state, m);
        v.moves.push(m);
        v.states.push(v.state);
        v.turnStart = a.at;
        v.lastAt = a.at;
        v.pendingUndo = null;
        v.pendingDraw = null;
        const st = g.status(v.state);
        if (st.over) finish(st, a.at);
        break;
      }
      case 'undo-req': {
        const s = actor(a.uid);
        if (s === null || v.status !== 'playing' || !v.config.allowUndo || v.pendingUndo !== null) break;
        if (!lastMoveIndexOf(v, s, g)) break;
        v.pendingUndo = s;
        // บอทยอมให้ย้อนเสมอ
        if (v.seats[other(s)]?.bot) {
          spend(a.at);
          doUndo(v, s, g, a.at);
        }
        break;
      }
      case 'undo-ok': {
        const s = actor(a.uid);
        if (s === null || v.pendingUndo === null || v.pendingUndo === s) break;
        spend(a.at);
        doUndo(v, v.pendingUndo, g, a.at);
        break;
      }
      case 'undo-no': {
        const s = actor(a.uid);
        if (s === null || v.pendingUndo === null || v.pendingUndo === s) break;
        v.pendingUndo = null;
        v.notice = { text: `${name(s)} ไม่อนุญาตให้เดินย้อน`, at: a.at };
        break;
      }
      case 'undo-now': {
        // โหมดฝึกซ้อม/เครื่องเดียว: ย้อนได้ทันที
        if (v.config.mode !== 'local' || v.moves.length === 0) break;
        spend(a.at);
        if (v.status === 'over') {
          v.status = 'playing';
          v.result = null;
          v.finishedRounds.pop();
        }
        const vsBot = v.seats.some((p) => p?.bot);
        let pops = 1;
        if (vsBot) {
          const human: Player = v.seats[0]?.bot ? 1 : 0;
          // ย้อนจนถึงตาของคน
          pops = 0;
          while (pops < v.moves.length) {
            pops++;
            if (g.turn(v.states[v.states.length - 1 - pops]) === human) break;
          }
        }
        popMoves(v, pops, a.at);
        break;
      }
      case 'resign': {
        const s = v.config.mode === 'local' && v.seats.some((p) => p?.bot) ? (v.seats[0]?.bot ? 1 : 0) : actor(a.uid);
        if (s === null || v.status !== 'playing') break;
        finish({ over: true, winner: other(s), reason: `${name(s)} ยอมแพ้` }, a.at);
        break;
      }
      case 'draw-offer': {
        const s = actor(a.uid);
        if (s === null || v.status !== 'playing' || v.pendingDraw !== null) break;
        if (v.config.mode === 'local' || v.seats[other(s)]?.bot) {
          finish({ over: true, winner: null, reason: 'ตกลงเสมอ' }, a.at);
          break;
        }
        v.pendingDraw = s;
        break;
      }
      case 'draw-ok': {
        const s = actor(a.uid);
        if (s === null || v.pendingDraw === null || v.pendingDraw === s || v.status !== 'playing') break;
        finish({ over: true, winner: null, reason: 'ตกลงเสมอ' }, a.at);
        break;
      }
      case 'draw-no': {
        const s = actor(a.uid);
        if (s === null || v.pendingDraw === null || v.pendingDraw === s) break;
        v.pendingDraw = null;
        v.notice = { text: `${name(s)} ปฏิเสธการขอเสมอ`, at: a.at };
        break;
      }
      case 'timeout': {
        if (v.status !== 'playing') break;
        const turn = g.turn(v.state) as Player;
        if (a.seat !== turn) break;
        const used = a.at - v.turnStart;
        const moveOut = !!v.config.moveTime && used >= v.config.moveTime * 1000 - 300;
        const gameOut = !!v.config.gameTime && used >= v.bank[turn] - 300;
        if (!moveOut && !gameOut) break; // ยังไม่หมดเวลาจริง
        finish({ over: true, winner: other(turn), reason: `${name(turn)} หมดเวลา` }, a.at);
        break;
      }
      case 'chat': {
        const s = actor(a.uid);
        const who = s !== null ? v.seats[s]! : null;
        v.chat.push({ uid: a.uid, name: who?.name ?? 'ผู้ชม', text: a.text.slice(0, 140), at: a.at });
        break;
      }
      case 'start': {
        // เลือกเกมในห้อง (ตอนครบ 2 คน หรือหลังจบเกมเพื่อเปลี่ยนเกม)
        if (v.status !== 'choosing' && v.status !== 'over') break;
        if (actor(a.uid) === null || !(a.game in GAMES)) break;
        const size = a.opts?.size;
        if (size !== undefined && ![9, 13, 19].includes(size)) break;
        if (![0, 30, 60, 180].includes(a.moveTime)) break;
        if (!validGameTime(a.gameTime)) break;
        if (v.finishedRounds.some((r) => r.round === v.round)) {
          v.seats = [v.seats[1], v.seats[0]]; // เกมใหม่สลับฝ่ายเดินก่อน
          v.round++;
        }
        v.config = { ...v.config, game: a.game, opts: a.game === 'go' ? { size: size ?? 9 } : undefined, moveTime: a.moveTime, gameTime: a.gameTime ?? 0, allowUndo: !!a.allowUndo };
        g = GAMES[a.game];
        freshGame(v);
        v.status = 'playing';
        v.turnStart = a.at;
        v.lastAt = a.at;
        break;
      }
      case 'menu': {
        if (v.status !== 'over' || actor(a.uid) === null) break;
        v.status = 'choosing';
        v.rematch = [];
        break;
      }
      case 'rematch': {
        if (v.status !== 'over') break;
        const s = actor(a.uid);
        if (s === null) break;
        if (!v.rematch.includes(s)) v.rematch.push(s);
        const o = other(s);
        if (v.seats[o]?.bot || v.config.mode === 'local') v.rematch.push(o);
        if (v.rematch.includes(0) && v.rematch.includes(1)) {
          // แมตช์ใหม่: สลับฝ่ายเพื่อความยุติธรรม
          v.seats = [v.seats[1], v.seats[0]];
          v.round++;
          freshGame(v);
          v.status = 'playing';
          v.turnStart = a.at;
        }
        break;
      }
    }
  }
  return v;
}

/** ผู้เล่น s เคยเดินในรอบนี้หรือไม่ */
function lastMoveIndexOf(v: RoomView, s: Player, g: (typeof GAMES)[GameId]) {
  for (let i = v.moves.length - 1; i >= 0; i--) if (g.turn(v.states[i]) === s) return true;
  return false;
}

function doUndo(v: RoomView, s: Player, g: (typeof GAMES)[GameId], at: number) {
  // ย้อนจนถึงก่อนตาเดินล่าสุดของผู้ขอ
  let pops = 0;
  for (let i = v.moves.length - 1; i >= 0; i--) {
    pops++;
    if (g.turn(v.states[i]) === s) break;
  }
  popMoves(v, pops, at);
}

function popMoves(v: RoomView, n: number, at: number) {
  v.moves.splice(v.moves.length - n, n);
  v.states.splice(v.states.length - n, n);
  v.state = v.states[v.states.length - 1];
  v.pendingUndo = null;
  v.turnStart = at;
  v.lastAt = at;
}

/** คำนวณเวลาที่เหลือของตาปัจจุบัน (มิลลิวินาที) */
export function remainingMs(v: RoomView, now: number): number | null {
  if (v.status !== 'playing' || (!v.config.moveTime && !v.config.gameTime)) return null;
  const used = now - v.turnStart;
  let left = Infinity;
  if (v.config.moveTime) left = v.config.moveTime * 1000 - used;
  if (v.config.gameTime) left = Math.min(left, v.bank[GAMES[v.config.game].turn(v.state) as Player] - used);
  return Math.max(0, left);
}

export function newRoomCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function uidGen(): string {
  const a = new Uint8Array(8);
  crypto.getRandomValues(a);
  return Array.from(a, (x) => x.toString(16).padStart(2, '0')).join('');
}
