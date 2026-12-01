import type { GameDef, GameStatus, Player } from './types';

/**
 * หมากฮอสไทย (Thai Checkers)
 * b: 0 ว่าง, 1 เบี้ยผู้เล่น0, 2 ฮอสผู้เล่น0, -1 เบี้ยผู้เล่น1, -2 ฮอสผู้เล่น1
 * ผู้เล่น 0 อยู่ล่าง เดินขึ้น (แถวลดลง) • เล่นบนช่องดำ (แถว+คอลัมน์ เป็นเลขคี่)
 *
 * กติกาที่ใช้:
 * ✅ เบี้ยเดินทแยงไปข้างหน้า 1 ช่อง และกินไปข้างหน้าเท่านั้น
 * ✅ กินบังคับ (ถ้ามีตากิน ต้องกิน) และต้องกินต่อจนสุดสาย
 * ✅ ฮอสเดินทแยงได้ไกลสุดกระดาน กินจากระยะไกลได้ แต่ต้องลงช่องที่ติดหลังตัวที่ถูกกินทันที
 * ✅ เบี้ยที่ไปถึงแถวสุดท้ายกลายเป็นฮอส และตาเดินนั้นจบทันที
 * ✅ หมากที่ถูกกินระหว่างกินต่อ ยังคงขวางทางจนจบตาเดิน และห้ามกินซ้ำ
 */
export interface CheckersState {
  b: number[];
  turn: Player;
  quiet: number;
}
export interface CheckersMove {
  path: number[];
  caps: number[];
}

const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const inB = (r: number, c: number) => r >= 0 && r < 8 && c >= 0 && c < 8;
const ownerOf = (v: number): Player | null => (v > 0 ? 0 : v < 0 ? 1 : null);
const sq = (i: number) => 'abcdefgh'[i % 8] + (8 - Math.floor(i / 8));

export function createCheckers(): CheckersState {
  const b = Array(64).fill(0);
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 !== 1) continue;
      if (r <= 1) b[r * 8 + c] = -1;
      if (r >= 6) b[r * 8 + c] = 1;
    }
  return { b, turn: 0, quiet: 0 };
}

function captureSeqs(b: number[], from: number, me: Player, king: boolean): CheckersMove[] {
  const out: CheckersMove[] = [];
  const fwd = me === 0 ? -1 : 1;
  const lastRow = me === 0 ? 0 : 7;
  const board = b.slice();
  board[from] = 0;
  const rec = (at: number, path: number[], caps: number[]) => {
    const r = Math.floor(at / 8), c = at % 8;
    let extended = false;
    for (const [dr, dc] of DIAG) {
      if (!king && dr !== fwd) continue;
      let rr = r + dr, cc = c + dc;
      if (king) while (inB(rr, cc) && board[rr * 8 + cc] === 0) {
        rr += dr;
        cc += dc;
      }
      if (!inB(rr, cc)) continue;
      const mid = rr * 8 + cc;
      if (ownerOf(board[mid]) === me || board[mid] === 0 || caps.includes(mid)) continue;
      const lr = rr + dr, lc = cc + dc;
      if (!inB(lr, lc) || board[lr * 8 + lc] !== 0) continue;
      const land = lr * 8 + lc;
      extended = true;
      const np = [...path, land], nc = [...caps, mid];
      if (!king && lr === lastRow) out.push({ path: np, caps: nc });
      else rec(land, np, nc);
    }
    if (!extended && caps.length) out.push({ path, caps });
  };
  rec(from, [from], []);
  return out;
}

export function checkersLegal(s: CheckersState): CheckersMove[] {
  const caps: CheckersMove[] = [];
  const quiet: CheckersMove[] = [];
  const fwd = s.turn === 0 ? -1 : 1;
  for (let i = 0; i < 64; i++) {
    if (ownerOf(s.b[i]) !== s.turn) continue;
    const king = Math.abs(s.b[i]) === 2;
    caps.push(...captureSeqs(s.b, i, s.turn, king));
    const r = Math.floor(i / 8), c = i % 8;
    for (const [dr, dc] of DIAG) {
      if (!king && dr !== fwd) continue;
      let rr = r + dr, cc = c + dc;
      while (inB(rr, cc) && s.b[rr * 8 + cc] === 0) {
        quiet.push({ path: [i, rr * 8 + cc], caps: [] });
        if (!king) break;
        rr += dr;
        cc += dc;
      }
    }
  }
  return caps.length ? caps : quiet;
}

function apply(s: CheckersState, m: CheckersMove): CheckersState {
  const b = s.b.slice();
  const from = m.path[0], to = m.path[m.path.length - 1];
  let v = b[from];
  b[from] = 0;
  for (const x of m.caps) b[x] = 0;
  const row = Math.floor(to / 8);
  const wasMan = Math.abs(v) === 1;
  if (v === 1 && row === 0) v = 2;
  if (v === -1 && row === 7) v = -2;
  b[to] = v;
  return { b, turn: s.turn === 0 ? 1 : 0, quiet: m.caps.length || wasMan ? 0 : s.quiet + 1 };
}

function status(s: CheckersState): GameStatus {
  const has = s.b.some((v) => ownerOf(v) === s.turn);
  if (!has) return { over: true, winner: s.turn === 0 ? 1 : 0, reason: 'หมากถูกกินหมด' };
  if (checkersLegal(s).length === 0) return { over: true, winner: s.turn === 0 ? 1 : 0, reason: 'ไม่มีตาเดิน (ถูกอับ)' };
  if (s.quiet >= 80) return { over: true, winner: null, reason: 'ฮอสเดิน 40 ตาโดยไม่มีการกิน — เสมอ' };
  return { over: false, winner: null };
}

export const checkers: GameDef<CheckersState, CheckersMove> = {
  id: 'checkers',
  create: createCheckers,
  layout: () => ({ width: 8, height: 8, mode: 'cells' }),
  turn: (s) => s.turn,
  legalMoves: checkersLegal,
  apply,
  status,
  moveKey: (m) => m.path.join('-'),
  movePath: (m) => m.path,
  captures: (_s, m) => m.caps,
  pieceAt: (s, i) => {
    const v = s.b[i];
    return v ? { owner: v > 0 ? 0 : 1, kind: Math.abs(v) === 2 ? 'king' : 'man' } : null;
  },
  notation: (_s, m) => m.path.map(sq).join(m.caps.length ? 'x' : '-'),
  evaluate: (s, p) => {
    let v = 0;
    for (let i = 0; i < 64; i++) {
      const x = s.b[i];
      if (!x) continue;
      const o = x > 0 ? 0 : 1;
      const r = Math.floor(i / 8);
      let val = Math.abs(x) === 2 ? 350 : 100 + (o === 0 ? 7 - r : r) * 5;
      const c = i % 8;
      if (c === 0 || c === 7) val += 5;
      v += o === p ? val : -val;
    }
    return v;
  },
  record: (initial, moves) => {
    let s = initial;
    const parts: string[] = [];
    moves.forEach((m, i) => {
      if (i % 2 === 0) parts.push(`${i / 2 + 1}.`);
      parts.push(checkers.notation(s, m));
      s = apply(s, m);
    });
    return { format: 'PDN (หมากฮอสไทย)', text: `[GameType "Thai Checkers"]\n\n${parts.join(' ')}` };
  },
};
