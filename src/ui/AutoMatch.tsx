import { Bot, LayoutGrid } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { RoomController, pickAutoRoom, scanLobby } from '../net/controller';
import { newRoomCode, type RoomConfig } from '../net/room';
import { go as nav } from '../lib/router';
import { getLS, getProfile } from '../lib/store';
import { JoinByCode } from './JoinByCode';
import { currentRoom, registerController } from './useRoom';

const SKIP = 'bh.skip';
export function skipRoom(code: string) {
  try {
    const list: string[] = JSON.parse(sessionStorage.getItem(SKIP) ?? '[]');
    sessionStorage.setItem(SKIP, JSON.stringify([...list, code].slice(-30)));
  } catch {
    /* ignore */
  }
}
export function skipped(): Set<string> {
  try {
    return new Set(JSON.parse(sessionStorage.getItem(SKIP) ?? '[]'));
  } catch {
    return new Set();
  }
}
export function clearSkips() {
  try {
    sessionStorage.removeItem(SKIP);
  } catch {
    /* ignore */
  }
}

/**
 * เปิดลิงก์หลัก → เข้าห้องทันที
 * 1) สแกนห้องอัตโนมัติที่มีคนรออยู่ → เข้าห้องที่เก่าที่สุด
 * 2) ไม่มี → สร้างห้องใหม่แล้วรอ (คนถัดไปที่เปิดลิงก์จะมาเข้าห้องนี้)
 */
export function AutoMatch() {
  const started = useRef(false);
  const [error, setError] = useState(false);
  const [msg, setMsg] = useState('กำลังหาห้องว่าง…');

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const me = getProfile();
    const cur = currentRoom();
    if (cur && !skipped().has(cur.code)) {
      nav(`room/${cur.code}?b=${cur.broker}&auto=1`);
      return;
    }
    (async () => {
      try {
        const { broker, rooms } = await scanLobby(1500);
        const room = pickAutoRoom(rooms, me.uid, skipped());
        if (room) {
          nav(`room/${room.code}?b=${room.broker}&auto=1`);
          return;
        }
        setMsg('กำลังเปิดห้องใหม่…');
        const prefs = getLS<{ moveTime?: number }>('bh.prefs', {});
        const config: RoomConfig = {
          code: newRoomCode(),
          game: 'checkers',
          moveTime: prefs.moveTime ?? 60,
          waitTime: 300,
          allowUndo: true,
          public: true,
          mode: 'online',
          hostSeat: Math.random() < 0.5 ? 0 : 1,
          createdAt: Date.now(),
          pick: true,
          auto: true,
        };
        const c = new RoomController(config.code, me);
        registerController(c);
        await c.create(config, broker);
        nav(`room/${config.code}?b=${broker}&auto=1`);
      } catch {
        setError(true);
      }
    })();
  }, []);

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-5 p-6 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-amber text-3xl shadow-lg shadow-amber/30">♟</div>
      <div className="text-xl font-bold">บอร์ดเกมฮับ</div>
      {!error ? (
        <div className="flex items-center gap-3 text-slate-300">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-amber border-t-transparent" />
          {msg}
        </div>
      ) : (
        <div className="max-w-sm rounded-xl bg-coral/15 p-3 text-sm text-red-600 ring-1 ring-coral/30">
          เชื่อมต่อเซิร์ฟเวอร์ออนไลน์ไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่ หรือเล่นกับบอทไปก่อนได้
          <button className="btn-amber mt-3 w-full" onClick={() => location.reload()}>ลองใหม่</button>
        </div>
      )}
      <div className="flex gap-2">
        <button className="btn-ghost text-sm" onClick={() => nav('menu')}><Bot className="h-4 w-4" />เล่นกับบอท</button>
        <button className="btn-ghost text-sm" onClick={() => nav('menu')}><LayoutGrid className="h-4 w-4" />เมนูเกมทั้งหมด</button>
      </div>
      <JoinByCode className="w-full max-w-sm text-left" />
    </div>
  );
}
