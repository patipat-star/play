import type { GameDef, GameStatus, Player } from './types';

/**
 * หมากหนีบ (Mak Neeb) กระดาน 8x8 ฝ่ายละ 8 ตัวเรียงแถวหลัง
 * ✅ เดินแนวตรง (ขึ้น/ลง/ซ้าย/ขวา) กี่ช่องก็ได้ ห้ามกระโดดข้าม
 * ✅ กินแบบ "หนีบ": เดินไปประกบให้หมากศัตรู (แถวต่อเนื่อง 1 ตัวขึ้นไป) อยู่ระหว่างหมากเรา 2 ตัว ใน 4 ทิศ
 * ⚠️ การเดินเข้าไปอยู่ระหว่างหมากศัตรูเอง ไม่ถูกกิน
 * ✅ ไม่มีตาเดิน = ผ่านตา • กินหมดหรือเหลือ 1 ตัว (หนีบใครไม่ได้แล้ว) = แพ้
 * ✅ ครบ 50 ตาโดยไม่มีการกิน = ตัดสินด้วยจำนวนหมากที่เหลือ
 */
export interface MakNeebState {
  b: number[];
  turn: Player;
  quiet: number;
}
export type MakNeebMove = { pass: true } | { pass?: false; from: number; to: number };

const ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const inB = (r: number, c: number) => r >= 0 && r < 8 && c >= 0 && c < 8;
const col = (p: Player) => (p === 0 ? 1 : 2);

export function createMakNeeb(): MakNeebState {
  const b = Array(64).fill(0);
  for (let c = 0; c < 8; c++) {
    b[c] = 2;
    b[56 + c] = 1;
  }
  return { b, turn: 0, quiet: 0 };
}

export function pinches(b: number[], from: number, to: number, p: Player): number[] {
  const board = b.slice();
  board[to] = board[from];
  board[from] = 0;
  const me = col(p), them = 3 - me;
  const r = Math.floor(to / 8), c = to % 8;
  const out: number[] = [];
  for (const [dr, dc] of ORTH) {
    const line: number[] = [];
    let rr = r + dr, cc = c + dc;
    while (inB(rr, cc) && board[rr * 8 + cc] === them) {
      line.push(rr * 8 + cc);
      rr += dr;
      cc += dc;
    }
    if (line.length && inB(rr, cc) && board[rr * 8 + cc] === me) out.push(...line);
  }
  return out;
}

function slides(s: MakNeebState, p: Player) {
  const out: { from: number; to: number }[] = [];
  for (let i = 0; i < 64; i++) {
    if (s.b[i] !== col(p)) continue;
    const r = Math.floor(i / 8), c = i % 8;
    for (const [dr, dc] of ORTH) {
      let rr = r + dr, cc = c + dc;
      while (inB(rr, cc) && s.b[rr * 8 + cc] === 0) {
        out.push({ from: i, to: rr * 8 + cc });
        rr += dr;
        cc += dc;
      }
    }
  }
  return out;
}

const count = (s: MakNeebState, p: Player) => s.b.filter((x) => x === col(p)).length;

function status(s: MakNeebState): GameStatus {
  for (const p of [0, 1] as Player[]) {
    if (count(s, p) <= 1) return { over: true, winner: p === 0 ? 1 : 0, reason: `เหลือหมาก ${count(s, p)} ตัว หนีบต่อไม่ได้` };
  }
  const a = count(s, 0), b = count(s, 1);
  const byCount = (why: string): GameStatus => ({
    over: true,
    winner: a > b ? 0 : b > a ? 1 : null,
    reason: `${why} — นับหมาก ${a} : ${b}`,
  });
  if (s.quiet >= 100) return byCount('ครบ 50 ตาโดยไม่มีการกิน');
  if (!slides(s, 0).length && !slides(s, 1).length) return byCount('ทั้งสองฝ่ายเดินไม่ได้');
  return { over: false, winner: null };
}

function legal(s: MakNeebState): MakNeebMove[] {
  if (status(s).over) return [];
  const m = slides(s, s.turn);
  return m.length ? m : [{ pass: true }];
}

function apply(s: MakNeebState, m: MakNeebMove): MakNeebState {
  if (m.pass) return { ...s, turn: s.turn === 0 ? 1 : 0, quiet: s.quiet + 1 };
  const caps = pinches(s.b, m.from, m.to, s.turn);
  const b = s.b.slice();
  b[m.to] = b[m.from];
  b[m.from] = 0;
  for (const x of caps) b[x] = 0;
  return { b, turn: s.turn === 0 ? 1 : 0, quiet: caps.length ? 0 : s.quiet + 1 };
}

const sq = (i: number) => 'abcdefgh'[i % 8] + (8 - Math.floor(i / 8));

export const makneeb: GameDef<MakNeebState, MakNeebMove> = {
  id: 'makneeb',
  create: createMakNeeb,
  layout: () => ({ width: 8, height: 8, mode: 'cells' }),
  turn: (s) => s.turn,
  legalMoves: legal,
  apply,
  status,
  moveKey: (m) => (m.pass ? 'pass' : `${m.from}-${m.to}`),
  movePath: (m) => (m.pass ? [] : [m.from, m.to]),
  captures: (s, m) => (m.pass ? [] : pinches(s.b, m.from, m.to, s.turn)),
  pieceAt: (s, i) => (s.b[i] ? { owner: s.b[i] === 1 ? 0 : 1, kind: 'neeb' } : null),
  notation: (s, m) => {
    if (m.pass) return 'ผ่าน';
    const n = pinches(s.b, m.from, m.to, s.turn).length;
    return `${sq(m.from)}-${sq(m.to)}${n ? ` x${n}` : ''}`;
  },
  evaluate: (s, p) => {
    let v = (count(s, p) - count(s, p === 0 ? 1 : 0)) * 100;
    // หมากที่เสี่ยงถูกหนีบ (มีศัตรูอยู่ติด) ลดคะแนนเล็กน้อย
    for (let i = 0; i < 64; i++) {
      if (!s.b[i]) continue;
      const r = Math.floor(i / 8), c = i % 8;
      let adj = 0;
      for (const [dr, dc] of ORTH) if (inB(r + dr, c + dc) && s.b[(r + dr) * 8 + c + dc] && s.b[(r + dr) * 8 + c + dc] !== s.b[i]) adj++;
      v += (s.b[i] === col(p) ? -1 : 1) * adj * 6;
    }
    return v;
  },
  record: (initial, moves) => {
    let s = initial;
    const parts: string[] = [];
    moves.forEach((m, i) => {
      if (i % 2 === 0) parts.push(`${i / 2 + 1}.`);
      parts.push(makneeb.notation(s, m));
      s = apply(s, m);
    });
    return { format: 'Mak Neeb notation', text: parts.join(' ') };
  },
  info: (s) => `หมากเหลือ: ฝ่ายล่าง ${count(s, 0)} • ฝ่ายบน ${count(s, 1)}`,
};
