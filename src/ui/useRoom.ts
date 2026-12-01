import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { GAMES } from '../games';
import type { Player } from '../games/types';
import { RoomController } from '../net/controller';
import { BOT_UID, remainingMs, type RoomView } from '../net/room';
import BotWorker from '../bot/bot.worker?worker&inline';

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

let worker: Worker | null = null;
let req = 0;
function botWorker() {
  if (!worker) worker = new BotWorker();
  return worker;
}
export function askBot(id: RoomView['config']['game'], state: unknown, level: 1 | 2 | 3) {
  return new Promise<unknown>((resolve) => {
    const w = botWorker();
    const my = ++req;
    const on = (e: MessageEvent<{ req: number; move: unknown }>) => {
      if (e.data.req !== my) return;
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
    if (!c || !view || !c.isHost || view.status !== 'playing' || !view.config.moveTime) return;
    const id = setInterval(() => {
      const v = c.view;
      if (!v || v.status !== 'playing') return;
      const left = remainingMs(v, Date.now());
      if (left !== null && left <= 0) c.hostSend({ t: 'timeout', seat: GAMES[v.config.game].turn(v.state) as Player });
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
