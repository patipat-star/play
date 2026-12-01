import { useSyncExternalStore } from 'react';
import type { GameId } from '../games/types';
import type { GameStatus } from '../games/types';
import { uidGen, type PlayerInfo } from '../net/room';

/** เก็บ/อ่าน localStorage อย่างปลอดภัย (โหมดส่วนตัวอาจโยน error) */
export function getLS<T>(key: string, fallback: T): T {
  try {
    const t = localStorage.getItem(key);
    return t ? (JSON.parse(t) as T) : fallback;
  } catch {
    return fallback;
  }
}
export function setLS(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* ignore */
  }
}

// ---------------- โปรไฟล์ผู้เล่น (สร้างอัตโนมัติ ไม่ต้องสมัคร) ----------------
export const AVATARS = ['🦊', '🐼', '🐯', '🦁', '🐸', '🐵', '🐧', '🦉', '🐙', '🦄', '🐲', '🐨', '🐰', '🐻', '🐶', '🐱'];
const ADJ = ['นักรบ', 'จอม', 'เซียน', 'ยอด', 'ขุน', 'อัศวิน', 'นินจา', 'พญา'];
const NOUN = ['เสือ', 'มังกร', 'ช้าง', 'นกอินทรี', 'กระต่าย', 'แมวป่า', 'ม้าเร็ว', 'หมีขาว', 'จิ้งจอก', 'ฉลาม'];

export interface Profile extends PlayerInfo {
  sound: boolean;
  vibrate: boolean;
}

function makeProfile(): Profile {
  const r = (n: number) => Math.floor(Math.random() * n);
  return {
    uid: uidGen(),
    name: `${ADJ[r(ADJ.length)]}${NOUN[r(NOUN.length)]}${r(90) + 10}`,
    avatar: AVATARS[r(AVATARS.length)],
    sound: true,
    vibrate: true,
  };
}

let profile: Profile = getLS<Profile | null>('bh.profile', null) ?? makeProfile();
setLS('bh.profile', profile);
const subs = new Set<() => void>();
export function updateProfile(p: Partial<Profile>) {
  profile = { ...profile, ...p };
  setLS('bh.profile', profile);
  subs.forEach((f) => f());
}
export function getProfile() {
  return profile;
}
export function useProfile() {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => profile,
  );
}

// ---------------- ประวัติการแข่งขัน ----------------
export interface MatchRecord {
  id: string;
  game: GameId;
  opts?: { size?: 9 | 13 | 19 };
  date: number;
  mode: 'online' | 'bot' | 'local';
  players: [PlayerInfo, PlayerInfo];
  mySeat: 0 | 1 | null;
  moves: unknown[];
  result: GameStatus;
}

export function getArchive(): MatchRecord[] {
  return getLS<MatchRecord[]>('bh.archive', []);
}
export function saveMatch(m: MatchRecord) {
  const list = getArchive().filter((x) => x.id !== m.id);
  list.unshift(m);
  setLS('bh.archive', list.slice(0, 60));
}
export function getStats() {
  const list = getArchive();
  let w = 0, l = 0, d = 0;
  for (const m of list) {
    if (m.mySeat === null || m.mode === 'local') continue;
    if (m.result.winner === null) d++;
    else if (m.result.winner === m.mySeat) w++;
    else l++;
  }
  return { w, l, d, total: list.length };
}
