import type { GameDef, GameStatus, Player } from './types';

/**
 * หมากรุกสากล (International Chess)
 * กระดาน 64 ช่อง index = แถว*8 + คอลัมน์ โดยแถว 0 = rank 8 (ฝั่งดำ)
 * ตัวพิมพ์ใหญ่ = ขาว (ผู้เล่น 0), ตัวพิมพ์เล็ก = ดำ (ผู้เล่น 1)
 */
export interface ChessState {
  b: (string | null)[];
  turn: Player;
  castling: string;
  ep: number;
  half: number;
  full: number;
  reps: Record<string, number>;
}

export interface ChessMove {
  from: number;
  to: number;
  promo?: 'q' | 'r' | 'b' | 'n';
}

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const N_OFF = [
  [-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1],
];
const K_OFF = [
  [-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1],
];
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];

const isWhite = (p: string) => p === p.toUpperCase();
const owner = (p: string): Player => (isWhite(p) ? 0 : 1);
const sqName = (i: number) => 'abcdefgh'[i % 8] + (8 - Math.floor(i / 8));
export const sqIndex = (n: string) => (8 - Number(n[1])) * 8 + (n.charCodeAt(0) - 97);
const inB = (r: number, c: number) => r >= 0 && r < 8 && c >= 0 && c < 8;

export function fromFEN(fen: string): ChessState {
  const [pos, turn, castling, ep, half, full] = fen.trim().split(/\s+/);
  const b: (string | null)[] = [];
  for (const row of pos.split('/')) {
    for (const ch of row) {
      if (/\d/.test(ch)) for (let i = 0; i < Number(ch); i++) b.push(null);
      else b.push(ch);
    }
  }
  const s: ChessState = {
    b,
    turn: turn === 'b' ? 1 : 0,
    castling: castling === '-' ? '' : castling,
    ep: ep && ep !== '-' ? sqIndex(ep) : -1,
    half: Number(half ?? 0),
    full: Number(full ?? 1),
    reps: {},
  };
  s.reps[posKey(s)] = 1;
  return s;
}

export function toFEN(s: ChessState): string {
  let out = '';
  for (let r = 0; r < 8; r++) {
    let empty = 0;
    for (let c = 0; c < 8; c++) {
      const p = s.b[r * 8 + c];
      if (!p) empty++;
      else {
        if (empty) out += empty;
        empty = 0;
        out += p;
      }
    }
    if (empty) out += empty;
    if (r < 7) out += '/';
  }
  return `${out} ${s.turn === 0 ? 'w' : 'b'} ${s.castling || '-'} ${
    s.ep >= 0 ? sqName(s.ep) : '-'
  } ${s.half} ${s.full}`;
}

function posKey(s: ChessState): string {
  // ช่อง en passant นับเฉพาะเมื่อมีเบี้ยฝ่ายตรงข้ามอยู่ติดกัน (กินผ่านได้จริง)
  let ep = '-';
  if (s.ep >= 0) {
    const pawnRow = s.turn === 0 ? Math.floor(s.ep / 8) + 1 : Math.floor(s.ep / 8) - 1;
    const c = s.ep % 8;
    const mine = s.turn === 0 ? 'P' : 'p';
    for (const dc of [-1, 1]) {
      if (inB(pawnRow, c + dc) && s.b[pawnRow * 8 + c + dc] === mine) ep = String(s.ep);
    }
  }
  return s.b.map((p) => p ?? '.').join('') + s.turn + s.castling + ep;
}

/** ตรวจว่าช่อง sq ถูกโจมตีโดยฝ่าย by หรือไม่ */
export function attacked(b: (string | null)[], sq: number, by: Player): boolean {
  const r = Math.floor(sq / 8), c = sq % 8;
  const P = by === 0 ? 'P' : 'p', N = by === 0 ? 'N' : 'n', B = by === 0 ? 'B' : 'b',
    R = by === 0 ? 'R' : 'r', Q = by === 0 ? 'Q' : 'q', K = by === 0 ? 'K' : 'k';
  // เบี้ยขาวโจมตีขึ้น (แถวน้อยลง) จึงต้องอยู่แถวที่มากกว่า 1
  const pr = by === 0 ? r + 1 : r - 1;
  for (const dc of [-1, 1]) if (inB(pr, c + dc) && b[pr * 8 + c + dc] === P) return true;
  for (const [dr, dc] of N_OFF) if (inB(r + dr, c + dc) && b[(r + dr) * 8 + c + dc] === N) return true;
  for (const [dr, dc] of K_OFF) if (inB(r + dr, c + dc) && b[(r + dr) * 8 + c + dc] === K) return true;
  for (const [dirs, a, q] of [[DIAG, B, Q], [ORTH, R, Q]] as const) {
    for (const [dr, dc] of dirs) {
      let rr = r + dr, cc = c + dc;
      while (inB(rr, cc)) {
        const p = b[rr * 8 + cc];
        if (p) {
          if (p === a || p === q) return true;
          break;
        }
        rr += dr;
        cc += dc;
      }
    }
  }
  return false;
}

function kingSq(b: (string | null)[], p: Player) {
  return b.indexOf(p === 0 ? 'K' : 'k');
}

export function inCheck(s: ChessState, p: Player = s.turn) {
  const k = kingSq(s.b, p);
  return k >= 0 && attacked(s.b, k, p === 0 ? 1 : 0);
}

function pseudo(s: ChessState): ChessMove[] {
  const out: ChessMove[] = [];
  const me = s.turn;
  const them: Player = me === 0 ? 1 : 0;
  const b = s.b;
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (!p || owner(p) !== me) continue;
    const r = Math.floor(i / 8), c = i % 8;
    const t = p.toUpperCase();
    const push = (to: number) => out.push({ from: i, to });
    if (t === 'P') {
      const dir = me === 0 ? -1 : 1;
      const startRow = me === 0 ? 6 : 1;
      const lastRow = me === 0 ? 0 : 7;
      const addPawn = (to: number) => {
        if (Math.floor(to / 8) === lastRow) {
          for (const pr of ['q', 'r', 'b', 'n'] as const) out.push({ from: i, to, promo: pr });
        } else push(to);
      };
      const f1 = (r + dir) * 8 + c;
      if (inB(r + dir, c) && !b[f1]) {
        addPawn(f1);
        const f2 = (r + 2 * dir) * 8 + c;
        if (r === startRow && !b[f2]) push(f2);
      }
      for (const dc of [-1, 1]) {
        if (!inB(r + dir, c + dc)) continue;
        const to = (r + dir) * 8 + c + dc;
        const q = b[to];
        if (q && owner(q) === them) addPawn(to);
        else if (to === s.ep) push(to);
      }
    } else if (t === 'N' || t === 'K') {
      for (const [dr, dc] of t === 'N' ? N_OFF : K_OFF) {
        if (!inB(r + dr, c + dc)) continue;
        const to = (r + dr) * 8 + c + dc;
        const q = b[to];
        if (!q || owner(q) === them) push(to);
      }
      if (t === 'K') {
        // การเข้าป้อม: ขุนและเรือยังไม่เคยเดิน ช่องระหว่างว่าง และขุนไม่ผ่านช่องที่ถูกโจมตี
        const home = me === 0 ? 60 : 4;
        if (i === home && !attacked(b, home, them)) {
          const [kc, qc, R] = me === 0 ? ['K', 'Q', 'R'] : ['k', 'q', 'r'];
          if (s.castling.includes(kc) && b[home + 3] === R && !b[home + 1] && !b[home + 2] &&
            !attacked(b, home + 1, them) && !attacked(b, home + 2, them)) push(home + 2);
          if (s.castling.includes(qc) && b[home - 4] === R && !b[home - 1] && !b[home - 2] &&
            !b[home - 3] && !attacked(b, home - 1, them) && !attacked(b, home - 2, them)) push(home - 2);
        }
      }
    } else {
      const dirs = t === 'B' ? DIAG : t === 'R' ? ORTH : [...DIAG, ...ORTH];
      for (const [dr, dc] of dirs) {
        let rr = r + dr, cc = c + dc;
        while (inB(rr, cc)) {
          const q = b[rr * 8 + cc];
          if (!q) push(rr * 8 + cc);
          else {
            if (owner(q) === them) push(rr * 8 + cc);
            break;
          }
          rr += dr;
          cc += dc;
        }
      }
    }
  }
  return out;
}

function rawApply(s: ChessState, m: ChessMove): ChessState {
  const b = s.b.slice();
  const p = b[m.from]!;
  const t = p.toUpperCase();
  const captured = b[m.to];
  let castling = s.castling;
  let ep = -1;
  b[m.to] = m.promo ? (s.turn === 0 ? m.promo.toUpperCase() : m.promo) : p;
  b[m.from] = null;
  let isCapture = !!captured;
  if (t === 'P' && m.to === s.ep && !captured) {
    // กินผ่าน: เบี้ยที่ถูกกินอยู่แถวเดียวกับต้นทาง
    b[Math.floor(m.from / 8) * 8 + (m.to % 8)] = null;
    isCapture = true;
  }
  if (t === 'P' && Math.abs(m.to - m.from) === 16) ep = (m.to + m.from) / 2;
  if (t === 'K' && Math.abs(m.to - m.from) === 2) {
    if (m.to > m.from) {
      b[m.from + 1] = b[m.from + 3];
      b[m.from + 3] = null;
    } else {
      b[m.from - 1] = b[m.from - 4];
      b[m.from - 4] = null;
    }
  }
  const strip = (sq: number) => {
    if (sq === 60) castling = castling.replace(/[KQ]/g, '');
    if (sq === 4) castling = castling.replace(/[kq]/g, '');
    if (sq === 63) castling = castling.replace('K', '');
    if (sq === 56) castling = castling.replace('Q', '');
    if (sq === 7) castling = castling.replace('k', '');
    if (sq === 0) castling = castling.replace('q', '');
  };
  if (t === 'K') castling = castling.replace(s.turn === 0 ? /[KQ]/g : /[kq]/g, '');
  strip(m.from);
  strip(m.to);
  return {
    b,
    turn: s.turn === 0 ? 1 : 0,
    castling,
    ep,
    half: t === 'P' || isCapture ? 0 : s.half + 1,
    full: s.turn === 1 ? s.full + 1 : s.full,
    reps: s.reps,
  };
}

export function legalMoves(s: ChessState): ChessMove[] {
  return pseudo(s).filter((m) => {
    const n = rawApply(s, m);
    return !inCheck(n, s.turn);
  });
}

function apply(s: ChessState, m: ChessMove): ChessState {
  const n = rawApply(s, m);
  const reps = n.half === 0 ? {} : { ...s.reps };
  const k = posKey(n);
  reps[k] = (reps[k] ?? 0) + 1;
  n.reps = reps;
  return n;
}

function insufficient(b: (string | null)[]): boolean {
  const pcs = b.map((p, i) => [p, i] as const).filter(([p]) => p && p.toUpperCase() !== 'K');
  if (pcs.length === 0) return true;
  if (pcs.length === 1 && 'NB'.includes(pcs[0][0]!.toUpperCase())) return true;
  if (pcs.every(([p]) => p!.toUpperCase() === 'B')) {
    const colors = new Set(pcs.map(([, i]) => (Math.floor(i / 8) + (i % 8)) % 2));
    return colors.size === 1;
  }
  return false;
}

export function status(s: ChessState): GameStatus {
  const moves = legalMoves(s);
  if (moves.length === 0) {
    if (inCheck(s)) return { over: true, winner: s.turn === 0 ? 1 : 0, reason: 'รุกจน (Checkmate)' };
    return { over: true, winner: null, reason: 'อับ (Stalemate) — เสมอ' };
  }
  if (s.half >= 100) return { over: true, winner: null, reason: 'กติกา 50 ตา — เสมอ' };
  if (Object.values(s.reps).some((v) => v >= 3))
    return { over: true, winner: null, reason: 'ตำแหน่งซ้ำ 3 ครั้ง — เสมอ' };
  if (insufficient(s.b)) return { over: true, winner: null, reason: 'หมากไม่พอรุกจน — เสมอ' };
  return { over: false, winner: null };
}

export function san(s: ChessState, m: ChessMove): string {
  const p = s.b[m.from]!;
  const t = p.toUpperCase();
  let out = '';
  if (t === 'K' && Math.abs(m.to - m.from) === 2) out = m.to > m.from ? 'O-O' : 'O-O-O';
  else {
    const cap = !!s.b[m.to] || (t === 'P' && m.to === s.ep);
    if (t === 'P') {
      if (cap) out += sqName(m.from)[0];
    } else {
      out += t;
      const others = legalMoves(s).filter(
        (o) => o.to === m.to && o.from !== m.from && s.b[o.from] === p,
      );
      if (others.length) {
        const sameFile = others.some((o) => o.from % 8 === m.from % 8);
        const sameRank = others.some((o) => Math.floor(o.from / 8) === Math.floor(m.from / 8));
        if (!sameFile) out += sqName(m.from)[0];
        else if (!sameRank) out += sqName(m.from)[1];
        else out += sqName(m.from);
      }
    }
    if (cap) out += 'x';
    out += sqName(m.to);
    if (m.promo) out += '=' + m.promo.toUpperCase();
  }
  const n = apply(s, m);
  if (inCheck(n)) out += legalMoves(n).length === 0 ? '#' : '+';
  return out;
}

const VAL: Record<string, number> = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 0 };

export const chess: GameDef<ChessState, ChessMove> = {
  id: 'chess',
  create: () => fromFEN(START),
  layout: () => ({ width: 8, height: 8, mode: 'cells' }),
  turn: (s) => s.turn,
  legalMoves,
  apply,
  status,
  moveKey: (m) => `${m.from}-${m.to}${m.promo ?? ''}`,
  movePath: (m) => [m.from, m.to],
  variantLabel: (m) => (m.promo ? m.promo : ''),
  captures: (s, m) => {
    if (s.b[m.to]) return [m.to];
    const p = s.b[m.from];
    if (p && p.toUpperCase() === 'P' && m.to === s.ep) return [Math.floor(m.from / 8) * 8 + (m.to % 8)];
    return [];
  },
  pieceAt: (s, i) => {
    const p = s.b[i];
    return p ? { owner: owner(p), kind: p.toUpperCase() } : null;
  },
  checkSquare: (s) => (inCheck(s) ? kingSq(s.b, s.turn) : null),
  notation: san,
  evaluate: (s, p) => {
    let v = 0;
    for (let i = 0; i < 64; i++) {
      const q = s.b[i];
      if (!q) continue;
      const r = Math.floor(i / 8), c = i % 8;
      const center = 3.5 - Math.max(Math.abs(r - 3.5), Math.abs(c - 3.5));
      const t = q.toUpperCase();
      let x = VAL[t] + (t === 'N' || t === 'B' ? center * 8 : t === 'P' ? center * 3 : 0);
      if (t === 'P') x += (owner(q) === 0 ? 6 - r : r - 1) * 6;
      v += owner(q) === p ? x : -x;
    }
    return v;
  },
  record: (initial, moves) => {
    let s = initial;
    const parts: string[] = [];
    moves.forEach((m, i) => {
      if (s.turn === 0 || i === 0) parts.push(s.turn === 0 ? `${s.full}.` : `${s.full}...`);
      parts.push(san(s, m));
      s = apply(s, m);
    });
    const st = status(s);
    const result = !st.over ? '*' : st.winner === null ? '1/2-1/2' : st.winner === 0 ? '1-0' : '0-1';
    const date = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
    return {
      format: 'PGN',
      text: `[Event "BoardHub"]\n[Date "${date}"]\n[White "White"]\n[Black "Black"]\n[Result "${result}"]\n[FEN "${toFEN(initial)}"]\n\n${parts.join(' ')} ${result}\n\n; FEN ปัจจุบัน: ${toFEN(s)}`,
    };
  },
};
