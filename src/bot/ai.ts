import { GAMES } from '../games';
import { group, neighbors, tryPlace, type GoMove, type GoState } from '../games/go';
import type { GameDef, GameId, Player } from '../games/types';

export type BotLevel = 1 | 2 | 3;

const WIN = 1_000_000;

/**
 * บอท: ค้นหาแบบ Negamax + Alpha-Beta pruning + Iterative deepening (จำกัดเวลา)
 * - ระดับ 1 (ง่าย): มองตาเดียว + สุ่มบ้าง
 * - ระดับ 2 (กลาง): มองล่วงหน้า ~0.5 วินาที
 * - ระดับ 3 (ยาก): มองล่วงหน้า ~1.5 วินาที
 */
export function chooseMove(id: GameId, s: unknown, level: BotLevel, rnd: () => number = Math.random): unknown {
  const g = GAMES[id];
  const moves = g.legalMoves(s);
  if (moves.length === 0) return null;
  if (moves.length === 1) return moves[0];
  if (id === 'go') return goBot(s as GoState, moves as GoMove[], level, rnd);

  const me = g.turn(s);
  if (level === 1) {
    // ง่าย: เลือกตาที่ดีที่สุดแบบตื้น ๆ แต่มีโอกาสสุ่ม 35%
    if (rnd() < 0.35) return moves[Math.floor(rnd() * moves.length)];
    return bestShallow(g, s, moves, me, rnd);
  }
  const budget = level === 2 ? 450 : 1400;
  const deadline = Date.now() + budget;
  let best = moves[0];
  let ordered = order(g, s, moves);
  for (let depth = 1; depth <= 12; depth++) {
    let alpha = -Infinity;
    let iterBest = ordered[0];
    const scored: { m: unknown; v: number }[] = [];
    let aborted = false;
    for (const m of ordered) {
      const v = -negamax(g, g.apply(s, m), depth - 1, -Infinity, -alpha, deadline);
      if (Number.isNaN(v)) {
        aborted = true;
        break;
      }
      scored.push({ m, v: v + rnd() * 0.5 });
      if (v > alpha) {
        alpha = v;
        iterBest = m;
      }
    }
    if (aborted) break;
    best = iterBest;
    if (alpha >= WIN / 2) break;
    scored.sort((a, b) => b.v - a.v);
    ordered = scored.map((x) => x.m);
    if (Date.now() > deadline) break;
  }
  return best;
}

function order(g: GameDef, s: unknown, moves: unknown[]) {
  return moves
    .map((m) => ({ m, k: g.captures(s, m).length }))
    .sort((a, b) => b.k - a.k)
    .map((x) => x.m);
}

function bestShallow(g: GameDef, s: unknown, moves: unknown[], me: Player, rnd: () => number) {
  let best = moves[0], bv = -Infinity;
  for (const m of moves) {
    const n = g.apply(s, m);
    const st = g.status(n);
    const v = st.over ? (st.winner === me ? WIN : st.winner === null ? 0 : -WIN) : g.evaluate(n, me) + rnd() * 30;
    if (v > bv) {
      bv = v;
      best = m;
    }
  }
  return best;
}

/** คืนค่า NaN เมื่อหมดเวลา เพื่อยกเลิกรอบค้นหานั้น */
function negamax(g: GameDef, s: unknown, depth: number, alpha: number, beta: number, deadline: number): number {
  if (Date.now() > deadline) return NaN;
  const st = g.status(s);
  const p = g.turn(s);
  if (st.over) return st.winner === null ? 0 : st.winner === p ? WIN + depth : -WIN - depth;
  if (depth <= 0) return g.evaluate(s, p);
  let best = -Infinity;
  for (const m of order(g, s, g.legalMoves(s))) {
    const v = -negamax(g, g.apply(s, m), depth - 1, -beta, -alpha, deadline);
    if (Number.isNaN(v)) return NaN;
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

/** บอทหมากล้อม: ใช้ฮิวริสติก (จับหมาก, หนีอาตาริ, ไม่อุดตาตัวเอง) */
function goBot(s: GoState, moves: GoMove[], level: BotLevel, rnd: () => number): GoMove {
  const me = s.turn === 0 ? 1 : 2;
  const them = 3 - me;
  let best: GoMove = { pass: true };
  let bv = level === 1 ? -5 : 0.5;
  const occupied = s.board.some((x) => x !== 0);
  for (const m of moves) {
    if (m.pass) continue;
    const i = m.at;
    const nb = neighbors(s.size, i);
    // อุดตาตัวเอง: ทุกจุดรอบ ๆ เป็นหมากเรา
    if (nb.every((n) => s.board[n] === me)) continue;
    const r = tryPlace(s, i);
    if (!r) continue;
    let v = r.captured.length * 12;
    const g = group(r.board, s.size, i);
    if (g.liberties === 1) v -= 10 + g.stones.length * 2; // เดินเข้าอาตาริเอง
    else v += Math.min(g.liberties, 4);
    for (const n of nb) {
      if (s.board[n] === me && group(s.board, s.size, n).liberties === 1) v += 9; // ช่วยกลุ่มที่ถูกอาตาริ
      if (s.board[n] === them) {
        const lib = group(r.board, s.size, n).liberties;
        if (lib === 1) v += 5; // อาตาริฝ่ายตรงข้าม
        v += 0.6;
      }
    }
    const row = Math.floor(i / s.size), col = i % s.size;
    const edge = Math.min(row, col, s.size - 1 - row, s.size - 1 - col);
    if (!occupied) v += edge >= 2 ? 3 : 0;
    else if (edge === 0) v -= 1.5;
    else if (edge === 2 || edge === 3) v += 1;
    v += rnd() * (level === 1 ? 6 : level === 2 ? 2 : 0.8);
    if (v > bv) {
      bv = v;
      best = m;
    }
  }
  return best;
}
