import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { GAMES } from '../games';
import { getLS, setLS } from '../lib/store';
import type { Player } from '../games/types';
import { RoomController } from '../net/controller';
import { BOT_UID, remainingMs, type RoomView } from '../net/room';
import BotWorker from '../bot/bot.worker?worker&inline';
import { chooseMove } from '../bot/ai';

/** ตัวควบคุมห้องที่เปิดอยู่ (คงอยู่ข้ามการเปลี่ยนหน้า) */
const controllers = new Map<string, RoomController>();
export function registerController(c: RoomController) {
  controllers.get(c.code)?.close();
  controllers.set(c.code, c);
}
export function getController(code: string) {
  return controllers.get(code);
}
export function dropController(code: string) {
  forgetRoom(code);
  controllers.get(code)?.close();
  controllers.delete(code);
}

export function useController(c: RoomController | undefined) {
  const version = useSyncExternalStore(
    (f) => (c ? c.subscribe(f) : () => {}),
    () => (c ? `${c.conn}|${c.doc?.log.length ?? -1}|${JSON.stringify(c.peerOnline)}|${c.isHost}` : ''),
  );
  return { c, version, view: c?.view ?? null };
}

/** ผ่อนผันหลังเชื่อมต่อใหม่ / เมื่ออีกฝ่ายหลุด */
export const REJOIN_GRACE = 6000;
export const OFFLINE_GRACE = 90_000;

// ---------- จำห้องที่กำลังเล่น เพื่อกลับเข้าเกมเดิมเมื่อเปิดลิงก์หลักอีกครั้ง ----------
const CUR = 'bh.current';
const CUR_TTL = 30 * 60_000;
export function rememberRoom(code: string, broker: number) {
  setLS(CUR, { code, broker, ts: Date.now() });
}
export function currentRoom(): { code: string; broker: number } | null {
  const r = getLS<{ code: string; broker: number; ts: number } | null>(CUR, null);
  return r && Date.now() - r.ts < CUR_TTL ? r : null;
}
export function forgetRoom(code?: string) {
  const r = getLS<{ code: string } | null>(CUR, null);
  if (r && (!code || r.code === code)) setLS(CUR, null);
}

let worker: Worker | null = null;
let req = 0;
function botWorker() {
  if (!worker) worker = new BotWorker();
  return worker;
}
function askInline(id: RoomView['config']['game'], state: unknown, level: 1 | 2 | 3) {
  return new Promise<unknown>((resolve) => setTimeout(() => resolve(chooseMove(id, state, level)), 30));
}
let workerBroken = false;
export function askBot(id: RoomView['config']['game'], state: unknown, level: 1 | 2 | 3) {
  if (workerBroken) return askInline(id, state, level);
  let w: Worker;
  try {
    w = botWorker();
  } catch {
    workerBroken = true;
    return askInline(id, state, level);
  }
  return new Promise<unknown>((resolve) => {
    let settled = false;
    const fail = () => {
      if (settled) return;
      settled = true;
      workerBroken = true;
      void askInline(id, state, level).then(resolve);
    };
    w.addEventListener('error', fail, { once: true });
    const my = ++req;
    const on = (e: MessageEvent<{ req: number; move: unknown }>) => {
      if (e.data.req !== my || settled) return;
      settled = true;
      w.removeEventListener('message', on);
      resolve(e.data.move);
    };
    w.addEventListener('message', on);
    w.postMessage({ id, state, level, req: my });
  });
}

/** งานของผู้ถือสิทธิ์ห้อง (host/เครื่องเดียว): ให้บอทเดิน และตัดสินหมดเวลา */
export function useAuthority(c: RoomController | undefined, view: RoomView | null) {
  const busy = useRef<string>('');
  useEffect(() => {
    if (!c || !view || !c.isHost || view.status !== 'playing') return;
    const g = GAMES[view.config.game];
    const turn = g.turn(view.state) as Player;
    const seat = view.seats[turn];
    if (!seat?.bot) return;
    const tag = `${view.round}:${view.moves.length}`;
    if (busy.current === tag) return;
    busy.current = tag;
    const started = Date.now();
    askBot(view.config.game, view.state, seat.bot).then((m) => {
      const cur = c.view;
      if (!cur || `${cur.round}:${cur.moves.length}` !== tag || cur.status !== 'playing' || m == null) return;
      const wait = Math.max(0, 450 - (Date.now() - started));
      setTimeout(() => {
        const now = c.view;
        if (!now || `${now.round}:${now.moves.length}` !== tag) return;
        c.hostSend({ t: 'move', uid: BOT_UID, key: g.moveKey(m) });
      }, wait);
    });
  }, [c, view]);

  useEffect(() => {
    if (!c || !view || !c.isHost || view.status !== 'playing' || (!view.config.moveTime && !view.config.gameTime)) return;
    const id = setInterval(() => {
      const v = c.view;
      if (!v || v.status !== 'playing') return;
      const now = Date.now();
      const left = remainingMs(v, now);
      if (left === null || left > 0) return;
      const seat = GAMES[v.config.game].turn(v.state) as Player;
      const p = v.seats[seat];
      // เพิ่งต่อกลับมา: รอให้ตาเดินที่ค้างส่งจากอีกฝ่ายมาถึงก่อน
      if (now - c.onlineSince < REJOIN_GRACE) return;
      // คนที่ต้องเดินหลุดการเชื่อมต่อ: ผ่อนผันให้กลับมาเดินต่อได้
      if (p && !p.bot && p.uid !== c.me.uid && c.peerOnline[p.uid] === false && now - (c.peerOfflineAt[p.uid] ?? now) < OFFLINE_GRACE) return;
      c.hostSend({ t: 'timeout', seat });
    }, 250);
    return () => clearInterval(id);
  }, [c, view]);
}

export function useNow(ms = 250) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}
