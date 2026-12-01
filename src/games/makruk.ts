import type { GameDef, GameStatus, Player } from './types';

/**
 * หมากรุกไทย (Makruk)
 * K=ขุน, M=เม็ด, S=โคน, N=ม้า, R=เรือ, P=เบี้ย, F=เบี้ยหงาย (เดินเหมือนเม็ด)
 * ตัวพิมพ์ใหญ่ = ขาว (ผู้เล่น 0) อยู่ล่าง, ตัวพิมพ์เล็ก = ดำ (ผู้เล่น 1)
 */
export interface MakrukCount {
  /** 'board' = นับศักดิ์กระดาน (ไม่มีเบี้ยคว่ำเหลือ), 'piece' = นับศักดิ์หมาก (เหลือขุนเดี่ยว) */
  type: 'board' | 'piece';
  side: Player;
  n: number;
  limit: number;
}

export interface MakrukState {
  b: (string | null)[];
  turn: Player;
  ply: number;
  count: MakrukCount | null;
}

export interface MakrukMove {
  from: number;
  to: number;
}

export const MAKRUK_START = 'rnsmksnr/8/pppppppp/8/8/PPPPPPPP/8/RNSKMSNR w';

const N_OFF = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const K_OFF = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const inB = (r: number, c: number) => r >= 0 && r < 8 && c >= 0 && c < 8;
const owner = (p: string): Player => (p === p.toUpperCase() ? 0 : 1);
const sqName = (i: number) => 'abcdefgh'[i % 8] + (8 - Math.floor(i / 8));

export function makrukFromFEN(fen: string): MakrukState {
  const [pos, turn] = fen.trim().split(/\s+/);
  const b: (string | null)[] = [];
  for (const row of pos.split('/'))
    for (const ch of row) {
      if (/\d/.test(ch)) for (let i = 0; i < Number(ch); i++) b.push(null);
      else b.push(ch);
    }
  const s: MakrukState = { b, turn: turn === 'b' ? 1 : 0, ply: 0, count: null };
  s.count = updateCount(s, null, null);
  return s;
}

export function makrukToFEN(s: MakrukState) {
  let out = '';
  for (let r = 0; r < 8; r++) {
    let e = 0;
    for (let c = 0; c < 8; c++) {
      const p = s.b[r * 8 + c];
      if (!p) e++;
      else {
        if (e) out += e;
        e = 0;
        out += p;
      }
    }
    if (e) out += e;
    if (r < 7) out += '/';
  }
  return `${out} ${s.turn === 0 ? 'w' : 'b'}`;
}

/** ทิศการโจมตีของหมากแต่ละตัว (ไม่รวมการเดินของเบี้ยตรงไปข้างหน้า) */
function targets(b: (string | null)[], i: number, capturesOnly: boolean): number[] {
  const p = b[i]!;
  const me = owner(p);
  const t = p.toUpperCase();
  const r = Math.floor(i / 8), c = i % 8;
  const fwd = me === 0 ? -1 : 1;
  const out: number[] = [];
  const step = (dr: number, dc: number) => {
    if (!inB(r + dr, c + dc)) return;
    const to = (r + dr) * 8 + c + dc;
    const q = b[to];
    if (!q || owner(q) !== me) out.push(to);
  };
  switch (t) {
    case 'K':
      K_OFF.forEach(([dr, dc]) => step(dr, dc));
      break;
    case 'M':
    case 'F':
      DIAG.forEach(([dr, dc]) => step(dr, dc));
      break;
    case 'S':
      DIAG.forEach(([dr, dc]) => step(dr, dc));
      step(fwd, 0);
      break;
    case 'N':
      N_OFF.forEach(([dr, dc]) => step(dr, dc));
      break;
    case 'R':
      for (const [dr, dc] of ORTH) {
        let rr = r + dr, cc = c + dc;
        while (inB(rr, cc)) {
          const q = b[rr * 8 + cc];
          if (!q) out.push(rr * 8 + cc);
          else {
            if (owner(q) !== me) out.push(rr * 8 + cc);
            break;
          }
          rr += dr;
          cc += dc;
        }
      }
      break;
    case 'P':
      for (const dc of [-1, 1]) {
        if (!inB(r + fwd, c + dc)) continue;
        const to = (r + fwd) * 8 + c + dc;
        const q = b[to];
        if (q && owner(q) !== me) out.push(to);
        else if (capturesOnly) out.push(to);
      }
      if (!capturesOnly && inB(r + fwd, c) && !b[(r + fwd) * 8 + c]) out.push((r + fwd) * 8 + c);
      break;
  }
  return out;
}

function attacked(b: (string | null)[], sq: number, by: Player) {
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (!p || owner(p) !== by) continue;
    const t = p.toUpperCase();
    if (t === 'P') {
      const fwd = by === 0 ? -1 : 1;
      const r = Math.floor(i / 8), c = i % 8;
      if (Math.floor(sq / 8) === r + fwd && Math.abs((sq % 8) - c) === 1) return true;
    } else if (targets(b, i, true).includes(sq)) return true;
  }
  return false;
}

export function makrukInCheck(s: MakrukState, p: Player = s.turn) {
  const k = s.b.indexOf(p === 0 ? 'K' : 'k');
  return k >= 0 && attacked(s.b, k, p === 0 ? 1 : 0);
}

function rawApply(s: MakrukState, m: MakrukMove) {
  const b = s.b.slice();
  let p = b[m.from]!;
  b[m.from] = null;
  const toRow = Math.floor(m.to / 8);
  // หงายเบี้ย: ขาวถึงแถวที่ 6 (row 2), ดำถึงแถวที่ 3 (row 5)
  if (p === 'P' && toRow === 2) p = 'F';
  if (p === 'p' && toRow === 5) p = 'f';
  b[m.to] = p;
  return b;
}

export function makrukLegal(s: MakrukState): MakrukMove[] {
  const out: MakrukMove[] = [];
  for (let i = 0; i < 64; i++) {
    const p = s.b[i];
    if (!p || owner(p) !== s.turn) continue;
    for (const to of targets(s.b, i, false)) {
      const nb = rawApply(s, { from: i, to });
      const k = nb.indexOf(s.turn === 0 ? 'K' : 'k');
      if (!attacked(nb, k, s.turn === 0 ? 1 : 0)) out.push({ from: i, to });
    }
  }
  return out;
}

const MAT: Record<string, number> = { R: 5, N: 3, S: 2.5, M: 1.5, F: 1.5, P: 1, K: 0 };

function material(b: (string | null)[], p: Player) {
  return b.reduce((a, q) => (q && owner(q) === p ? a + MAT[q.toUpperCase()] : a), 0);
}

/** ขีดจำกัดการนับศักดิ์หมาก ตามหมากของฝ่ายได้เปรียบ */
export function pieceHonourLimit(b: (string | null)[], strong: Player): number {
  const cnt = (t: string) => b.filter((q) => q && owner(q) === strong && q.toUpperCase() === t).length;
  if (cnt('R') >= 2) return 8;
  if (cnt('R') === 1) return 16;
  if (cnt('S') >= 2) return 22;
  if (cnt('S') === 1) return 44;
  if (cnt('N') >= 2) return 32;
  if (cnt('N') === 1) return 64;
  return 64;
}

/**
 * อัปเดตสถานะการนับหลังเดิน
 * - mover = ผู้ที่เพิ่งเดิน (null = ตำแหน่งเริ่มต้น)
 */
function updateCount(s: MakrukState, prev: MakrukCount | null, mover: Player | null): MakrukCount | null {
  let count = prev ? { ...prev } : null;
  if (count && mover === count.side) count.n++;
  const pieces = (p: Player) => s.b.filter((q) => q && owner(q) === p);
  const lone: Player | null = pieces(0).length === 1 ? 0 : pieces(1).length === 1 ? 1 : null;
  if (lone !== null && pieces(lone === 0 ? 1 : 0).length > 1) {
    if (!count || count.type !== 'piece' || count.side !== lone) {
      const total = s.b.filter(Boolean).length;
      // ฝ่ายขุนเดี่ยวเริ่มนับที่ (จำนวนหมากบนกระดาน + 1) ในตาเดินถัดไปของตน
      count = { type: 'piece', side: lone, n: total, limit: pieceHonourLimit(s.b, lone === 0 ? 1 : 0) };
    }
    return count;
  }
  const pawns = s.b.some((q) => q === 'P' || q === 'p');
  if (!pawns) {
    const m0 = material(s.b, 0), m1 = material(s.b, 1);
    const weaker: Player = m0 < m1 ? 0 : m1 < m0 ? 1 : s.turn;
    if (!count) count = { type: 'board', side: weaker, n: 0, limit: 64 };
    else if (count.type === 'board' && m0 !== m1 && count.side !== weaker) {
      // ฝ่ายที่นับกลับมาได้เปรียบ จึงหยุดนับ และให้ฝ่ายที่เสียเปรียบเริ่มนับใหม่
      count = { type: 'board', side: weaker, n: 0, limit: 64 };
    }
  }
  return count;
}

function apply(s: MakrukState, m: MakrukMove): MakrukState {
  const n: MakrukState = { b: rawApply(s, m), turn: s.turn === 0 ? 1 : 0, ply: s.ply + 1, count: null };
  n.count = updateCount(n, s.count, s.turn);
  return n;
}

export function makrukStatus(s: MakrukState): GameStatus {
  if (makrukLegal(s).length === 0) {
    if (makrukInCheck(s)) return { over: true, winner: s.turn === 0 ? 1 : 0, reason: 'รุกจน' };
    return { over: true, winner: null, reason: 'อับ — เสมอ' };
  }
  if (s.b.filter(Boolean).length === 2) return { over: true, winner: null, reason: 'เหลือขุนเดี่ยวทั้งสองฝ่าย — เสมอ' };
  if (s.count && s.count.n >= s.count.limit)
    return {
      over: true,
      winner: null,
      reason: `${s.count.type === 'piece' ? 'นับศักดิ์หมาก' : 'นับศักดิ์กระดาน'}ครบ ${s.count.limit} — เสมอ`,
    };
  return { over: false, winner: null };
}

function notation(s: MakrukState, m: MakrukMove) {
  const p = s.b[m.from]!.toUpperCase();
  const cap = !!s.b[m.to];
  const n = apply(s, m);
  let out = (p === 'P' ? '' : p) + sqName(m.from) + (cap ? 'x' : '-') + sqName(m.to);
  if (p === 'P' && n.b[m.to]!.toUpperCase() === 'F') out += '=F';
  if (makrukInCheck(n)) out += makrukLegal(n).length === 0 ? '#' : '+';
  return out;
}

const VAL: Record<string, number> = { R: 500, N: 300, S: 250, M: 180, F: 180, P: 100, K: 0 };

export const makruk: GameDef<MakrukState, MakrukMove> = {
  id: 'makruk',
  create: () => makrukFromFEN(MAKRUK_START),
  layout: () => ({ width: 8, height: 8, mode: 'cells' }),
  turn: (s) => s.turn,
  legalMoves: makrukLegal,
  apply,
  status: makrukStatus,
  moveKey: (m) => `${m.from}-${m.to}`,
  movePath: (m) => [m.from, m.to],
  captures: (s, m) => (s.b[m.to] ? [m.to] : []),
  pieceAt: (s, i) => {
    const p = s.b[i];
    return p ? { owner: owner(p), kind: p.toUpperCase() } : null;
  },
  checkSquare: (s) => (makrukInCheck(s) ? s.b.indexOf(s.turn === 0 ? 'K' : 'k') : null),
  notation,
  evaluate: (s, p) => {
    let v = 0;
    for (let i = 0; i < 64; i++) {
      const q = s.b[i];
      if (!q) continue;
      const r = Math.floor(i / 8), c = i % 8;
      const center = 3.5 - Math.max(Math.abs(r - 3.5), Math.abs(c - 3.5));
      const x = VAL[q.toUpperCase()] + center * 6;
      v += owner(q) === p ? x : -x;
    }
    return v;
  },
  record: (initial, moves) => {
    let s = initial;
    const parts: string[] = [];
    moves.forEach((m, i) => {
      if (i % 2 === 0) parts.push(`${i / 2 + 1}.`);
      parts.push(notation(s, m));
      s = apply(s, m);
    });
    return {
      format: 'Makruk FEN + PGN',
      text: `[Event "BoardHub หมากรุกไทย"]\n[Variant "Makruk"]\n[FEN "${makrukToFEN(initial)}"]\n\n${parts.join(' ')}\n\n; FEN ปัจจุบัน: ${makrukToFEN(s)}`,
    };
  },
  info: (s) =>
    s.count
      ? `${s.count.type === 'piece' ? 'นับศักดิ์หมาก' : 'นับศักดิ์กระดาน'} (${s.count.side === 0 ? 'ขาว' : 'ดำ'}นับ): ${s.count.n}/${s.count.limit}`
      : null,
};
