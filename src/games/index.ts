import { checkers } from './checkers';
import { chess } from './chess';
import { go } from './go';
import { makneeb } from './makneeb';
import { makruk } from './makruk';
import { othello } from './othello';
import type { GameDef, GameId, GameOptions, Player } from './types';
import { xiangqi } from './xiangqi';

export const GAMES: Record<GameId, GameDef> = { checkers, makruk, chess, xiangqi, go, makneeb, othello };

export interface GameMeta {
  id: GameId;
  name: string;
  en: string;
  tag: string;
  sides: [string, string];
  blurb: string;
}

export const GAME_META: GameMeta[] = [
  { id: 'checkers', name: 'หมากฮอสไทย', en: 'Thai Checkers', tag: 'ยอดนิยม', sides: ['ฝ่ายแดง', 'ฝ่ายดำ'], blurb: 'เดินทแยง กินบังคับ เข้าฮอสแล้ววิ่งได้ยาวสุดกระดาน' },
  { id: 'makruk', name: 'หมากรุกไทย', en: 'Makruk', tag: 'มรดกไทย', sides: ['ฝ่ายขาว', 'ฝ่ายดำ'], blurb: 'ขุน เม็ด โคน ม้า เรือ เบี้ย หงายเบี้ย และกติกานับศักดิ์' },
  { id: 'chess', name: 'หมากรุกสากล', en: 'Chess', tag: 'คลาสสิก', sides: ['ฝ่ายขาว', 'ฝ่ายดำ'], blurb: 'กติกาครบ เข้าป้อม กินผ่าน โปรโมต 50 ตา และอับ' },
  { id: 'xiangqi', name: 'หมากรุกจีน', en: 'Xiangqi', tag: 'ไอคอนสากล', sides: ['ฝ่ายแดง', 'ฝ่ายดำ'], blurb: 'กระดาน 9x10 มีแม่น้ำ พระราชวัง ตัวหมากเป็นไอคอนดูง่าย' },
  { id: 'go', name: 'หมากล้อม', en: 'Go / Baduk', tag: '9 • 13 • 19', sides: ['ฝ่ายดำ', 'ฝ่ายขาว'], blurb: 'ล้อมพื้นที่ จับหมาก กฎโคะ นับคะแนนอัตโนมัติ' },
  { id: 'makneeb', name: 'หมากหนีบ', en: 'Mak Neeb', tag: 'เล่นง่าย', sides: ['ฝ่ายล่าง', 'ฝ่ายบน'], blurb: 'เดินแนวตรงแบบเรือ ประกบหนีบหมากศัตรูให้หมดกระดาน' },
  { id: 'othello', name: 'โอเทลโล่', en: 'Othello', tag: 'ครอบครัว', sides: ['ฝ่ายดำ', 'ฝ่ายขาว'], blurb: 'วางหมากพลิกสีทั้ง 8 ทิศ ใครมีสีบนกระดานมากกว่าชนะ' },
];

export const metaOf = (id: GameId) => GAME_META.find((g) => g.id === id)!;

/** สร้างสถานะเกมจากลำดับตาเดิน (ตรวจความถูกต้องทุกตา) */
export function replay(id: GameId, opts: GameOptions | undefined, moves: unknown[]) {
  const g = GAMES[id];
  let s = g.create(opts);
  const states = [s];
  for (const m of moves) {
    const k = g.moveKey(m);
    const legal = g.legalMoves(s).find((x) => g.moveKey(x) === k);
    if (!legal) throw new Error(`illegal move ${k}`);
    s = g.apply(s, legal);
    states.push(s);
  }
  return states;
}

export function findMove(id: GameId, s: unknown, key: string) {
  const g = GAMES[id];
  return g.legalMoves(s).find((x) => g.moveKey(x) === key) ?? null;
}

export type { GameId, Player };
