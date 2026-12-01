import type { GameDef, GameStatus, Player } from './types';

/**
 * หมากรุกจีน (Xiangqi) กระดาน 9x10 วางบนจุดตัด
 * K=ขุน(แม่ทัพ), A=ที่ปรึกษา, E=ช้าง, H=ม้า, R=รถศึก, C=ปืนใหญ่, P=ทหาร
 * ตัวพิมพ์ใหญ่ = แดง (ผู้เล่น 0) อยู่ล่าง แถว 5-9, ตัวพิมพ์เล็ก = ดำ (ผู้เล่น 1) แถว 0-4
 */
export interface XiangqiState {
  b: (string | null)[];
  turn: Player;
  quiet: number;
  reps: Record<string, number>;
}
export interface XiangqiMove {
  from: number;
  to: number;
}

const W = 9, H = 10;
const inB = (r: number, c: number) => r >= 0 && r < H && c >= 0 && c < W;
const owner = (p: string): Player => (p === p.toUpperCase() ? 0 : 1);
const ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
export const XQ_START = 'rheakaehr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RHEAKAEHR w';

export function inPalace(r: number, c: number, p: Player) {
  return c >= 3 && c <= 5 && (p === 0 ? r >= 7 : r <= 2);
}
const ownSide = (r: number, p: Player) => (p === 0 ? r >= 5 : r <= 4);

export function xqFromFEN(fen: string): XiangqiState {
  const [pos, turn] = fen.trim().split(/\s+/);
  const map: Record<string, string> = { b: 'e', n: 'h', B: 'E', N: 'H' };
  const b: (string | null)[] = [];
  for (const row of pos.split('/'))
    for (const ch of row) {
      if (/\d/.test(ch)) for (let i = 0; i < Number(ch); i++) b.push(null);
      else b.push(map[ch] ?? ch);
    }
  const s: XiangqiState = { b, turn: turn === 'b' ? 1 : 0, quiet: 0, reps: {} };
  s.reps[key(s)] = 1;
  return s;
}

export function xqToFEN(s: XiangqiState) {
  const map: Record<string, string> = { e: 'b', h: 'n', E: 'B', H: 'N' };
  let out = '';
  for (let r = 0; r < H; r++) {
    let e = 0;
    for (let c = 0; c < W; c++) {
      const p = s.b[r * W + c];
      if (!p) e++;
      else {
        if (e) out += e;
        e = 0;
        out += map[p] ?? p;
      }
    }
    if (e) out += e;
    if (r < H - 1) out += '/';
  }
  return `${out} ${s.turn === 0 ? 'w' : 'b'}`;
}

const key = (s: XiangqiState) => s.b.map((p) => p ?? '.').join('') + s.turn;

/** จุดที่หมากตัวนี้เดิน/กินได้ (pseudo-legal) */
function targets(b: (string | null)[], i: number): number[] {
  const p = b[i]!;
  const me = owner(p);
  const t = p.toUpperCase();
  const r = Math.floor(i / W), c = i % W;
  const out: number[] = [];
  const ok = (rr: number, cc: number) => {
    if (!inB(rr, cc)) return false;
    const q = b[rr * W + cc];
    return !q || owner(q) !== me;
  };
  switch (t) {
    case 'K':
      for (const [dr, dc] of ORTH)
        if (inPalace(r + dr, c + dc, me) && ok(r + dr, c + dc)) out.push((r + dr) * W + c + dc);
      break;
    case 'A':
      for (const [dr, dc] of DIAG)
        if (inPalace(r + dr, c + dc, me) && ok(r + dr, c + dc)) out.push((r + dr) * W + c + dc);
      break;
    case 'E':
      for (const [dr, dc] of DIAG) {
        const rr = r + 2 * dr, cc = c + 2 * dc;
        // ช้างห้ามข้ามแม่น้ำ และ "ตาช้าง" (จุดกึ่งกลาง) ต้องว่าง
        if (inB(rr, cc) && ownSide(rr, me) && !b[(r + dr) * W + c + dc] && ok(rr, cc)) out.push(rr * W + cc);
      }
      break;
    case 'H':
      for (const [dr, dc] of ORTH) {
        if (!inB(r + dr, c + dc) || b[(r + dr) * W + c + dc]) continue; // ขาม้าถูกขัด
        const opts = dr === 0 ? [[-1, 2 * dc], [1, 2 * dc]] : [[2 * dr, -1], [2 * dr, 1]];
        for (const [ar, ac] of opts) if (ok(r + ar, c + ac)) out.push((r + ar) * W + c + ac);
      }
      break;
    case 'R':
      for (const [dr, dc] of ORTH) {
        let rr = r + dr, cc = c + dc;
        while (inB(rr, cc)) {
          const q = b[rr * W + cc];
          if (!q) out.push(rr * W + cc);
          else {
            if (owner(q) !== me) out.push(rr * W + cc);
            break;
          }
          rr += dr;
          cc += dc;
        }
      }
      break;
    case 'C':
      for (const [dr, dc] of ORTH) {
        let rr = r + dr, cc = c + dc;
        let screen = false;
        while (inB(rr, cc)) {
          const q = b[rr * W + cc];
          if (!screen) {
            if (!q) out.push(rr * W + cc);
            else screen = true;
          } else if (q) {
            // ปืนใหญ่กินได้เมื่อกระโดดข้าม "ฉาก" 1 ตัวพอดี
            if (owner(q) !== me) out.push(rr * W + cc);
            break;
          }
          rr += dr;
          cc += dc;
        }
      }
      break;
    case 'P': {
      const f = me === 0 ? -1 : 1;
      if (ok(r + f, c)) out.push((r + f) * W + c);
      if (!ownSide(r, me)) for (const dc of [-1, 1]) if (ok(r, c + dc)) out.push(r * W + c + dc);
      break;
    }
  }
  return out;
}

/** ขุนสองฝ่ายอยู่คอลัมน์เดียวกันโดยไม่มีหมากคั่น (ผิดกติกา) */
export function generalsFacing(b: (string | null)[]) {
  const rk = b.indexOf('K'), bk = b.indexOf('k');
  if (rk < 0 || bk < 0 || rk % W !== bk % W) return false;
  for (let i = bk + W; i < rk; i += W) if (b[i]) return false;
  return true;
}

function attacked(b: (string | null)[], sq: number, by: Player) {
  for (let i = 0; i < b.length; i++) {
    const p = b[i];
    if (p && owner(p) === by && targets(b, i).includes(sq)) return true;
  }
  return false;
}

export function xqInCheck(s: XiangqiState, p: Player = s.turn) {
  const k = s.b.indexOf(p === 0 ? 'K' : 'k');
  return k >= 0 && attacked(s.b, k, p === 0 ? 1 : 0);
}

export function xqLegal(s: XiangqiState): XiangqiMove[] {
  const out: XiangqiMove[] = [];
  for (let i = 0; i < s.b.length; i++) {
    const p = s.b[i];
    if (!p || owner(p) !== s.turn) continue;
    for (const to of targets(s.b, i)) {
      const nb = s.b.slice();
      nb[to] = p;
      nb[i] = null;
      const k = nb.indexOf(s.turn === 0 ? 'K' : 'k');
      if (generalsFacing(nb)) continue;
      if (attacked(nb, k, s.turn === 0 ? 1 : 0)) continue;
      out.push({ from: i, to });
    }
  }
  return out;
}

function apply(s: XiangqiState, m: XiangqiMove): XiangqiState {
  const b = s.b.slice();
  const cap = !!b[m.to];
  b[m.to] = b[m.from];
  b[m.from] = null;
  const n: XiangqiState = { b, turn: s.turn === 0 ? 1 : 0, quiet: cap ? 0 : s.quiet + 1, reps: cap ? {} : { ...s.reps } };
  const k = key(n);
  n.reps[k] = (n.reps[k] ?? 0) + 1;
  return n;
}

export function xqStatus(s: XiangqiState): GameStatus {
  if (xqLegal(s).length === 0) {
    // ในหมากรุกจีน ทั้งรุกจนและอับ ถือว่าฝ่ายที่ไม่มีตาเดินแพ้
    return { over: true, winner: s.turn === 0 ? 1 : 0, reason: xqInCheck(s) ? 'รุกจน' : 'อับ (ไม่มีตาเดิน = แพ้)' };
  }
  if (Object.values(s.reps).some((v) => v >= 3)) return { over: true, winner: null, reason: 'ตำแหน่งซ้ำ 3 ครั้ง — เสมอ' };
  if (s.quiet >= 120) return { over: true, winner: null, reason: 'เดิน 60 ตาโดยไม่มีการกิน — เสมอ' };
  const attackers = s.b.some((p) => p && 'RHCP'.includes(p.toUpperCase()));
  if (!attackers) return { over: true, winner: null, reason: 'ไม่มีหมากโจมตีเหลือ — เสมอ' };
  return { over: false, winner: null };
}

/** สัญกรณ์ ICCS เช่น h2e2 (คอลัมน์ a-i, แถว 0-9 นับจากฝั่งแดง) */
const iccs = (i: number) => 'abcdefghi'[i % W] + (H - 1 - Math.floor(i / W));

const VAL: Record<string, number> = { R: 900, H: 400, C: 450, E: 200, A: 200, P: 100, K: 0 };

export const xiangqi: GameDef<XiangqiState, XiangqiMove> = {
  id: 'xiangqi',
  create: () => xqFromFEN(XQ_START),
  layout: () => ({ width: W, height: H, mode: 'points' }),
  turn: (s) => s.turn,
  legalMoves: xqLegal,
  apply,
  status: xqStatus,
  moveKey: (m) => `${m.from}-${m.to}`,
  movePath: (m) => [m.from, m.to],
  captures: (s, m) => (s.b[m.to] ? [m.to] : []),
  pieceAt: (s, i) => {
    const p = s.b[i];
    return p ? { owner: owner(p), kind: p.toUpperCase() } : null;
  },
  checkSquare: (s) => (xqInCheck(s) ? s.b.indexOf(s.turn === 0 ? 'K' : 'k') : null),
  notation: (s, m) => {
    const n = apply(s, m);
    return iccs(m.from) + (s.b[m.to] ? 'x' : '-') + iccs(m.to) + (xqInCheck(n) ? '+' : '');
  },
  evaluate: (s, p) => {
    let v = 0;
    for (let i = 0; i < s.b.length; i++) {
      const q = s.b[i];
      if (!q) continue;
      const t = q.toUpperCase();
      const o = owner(q);
      const r = Math.floor(i / W);
      let x = VAL[t];
      if (t === 'P' && !ownSide(r, o)) x += 80;
      if (t === 'H' || t === 'R' || t === 'C') x += (4 - Math.abs((i % W) - 4)) * 4;
      v += o === p ? x : -x;
    }
    return v;
  },
  record: (initial, moves) => {
    let s = initial;
    const parts: string[] = [];
    moves.forEach((m, i) => {
      if (i % 2 === 0) parts.push(`${i / 2 + 1}.`);
      parts.push(iccs(m.from) + iccs(m.to));
      s = apply(s, m);
    });
    return {
      format: 'Xiangqi FEN + ICCS',
      text: `[Game "Chinese Chess"]\n[FEN "${xqToFEN(initial)}"]\n[Format "ICCS"]\n\n${parts.join(' ')}\n\n; FEN ปัจจุบัน: ${xqToFEN(s)}`,
    };
  },
};
