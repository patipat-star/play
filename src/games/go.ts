import type { GameDef, GameOptions, GameStatus, Player } from './types';

/**
 * หมากล้อม (Go) — ผู้เล่น 0 = ดำ (เดินก่อน), ผู้เล่น 1 = ขาว
 * board: 0 ว่าง, 1 ดำ, 2 ขาว
 * การนับคะแนน: แบบญี่ปุ่น (พื้นที่ล้อม + เชลยที่จับได้) ขาวได้โคมิ 6.5
 */
export interface GoState {
  size: number;
  board: number[];
  turn: Player;
  captures: [number, number];
  /** กระดานก่อนตาเดินล่าสุด (ใช้ตรวจโคะ: ห้ามกลับไปเป็นรูปนี้ทันที) */
  prevKey: string;
  passes: number;
  resigned?: Player;
  komi: number;
}
export type GoMove = { pass: true } | { pass?: false; at: number };

const stone = (p: Player) => (p === 0 ? 1 : 2);

export function neighbors(size: number, i: number): number[] {
  const r = Math.floor(i / size), c = i % size;
  const out: number[] = [];
  if (r > 0) out.push(i - size);
  if (r < size - 1) out.push(i + size);
  if (c > 0) out.push(i - 1);
  if (c < size - 1) out.push(i + 1);
  return out;
}

/** Flood-fill หากลุ่มหมากและลมหายใจ (Liberties) */
export function group(board: number[], size: number, start: number) {
  const color = board[start];
  const stones: number[] = [];
  const libs = new Set<number>();
  const seen = new Uint8Array(board.length);
  const stack = [start];
  seen[start] = 1;
  while (stack.length) {
    const i = stack.pop()!;
    stones.push(i);
    for (const n of neighbors(size, i)) {
      if (board[n] === 0) libs.add(n);
      else if (board[n] === color && !seen[n]) {
        seen[n] = 1;
        stack.push(n);
      }
    }
  }
  return { stones, liberties: libs.size, libSet: libs };
}

const keyOf = (b: number[]) => b.join('');

/** วางหมาก คืนค่ากระดานใหม่และจำนวนหมากที่จับได้ หรือ null ถ้าผิดกติกา */
export function tryPlace(s: GoState, at: number): { board: number[]; captured: number[] } | null {
  if (s.board[at] !== 0) return null;
  const me = stone(s.turn), them = 3 - me;
  const board = s.board.slice();
  board[at] = me;
  const captured: number[] = [];
  for (const n of neighbors(s.size, at)) {
    if (board[n] === them) {
      const g = group(board, s.size, n);
      if (g.liberties === 0) for (const x of g.stones) {
        board[x] = 0;
        captured.push(x);
      }
    }
  }
  // ห้ามฆ่าตัวตาย (Suicide): หลังจับหมากแล้ว กลุ่มตัวเองต้องยังมีลมหายใจ
  if (group(board, s.size, at).liberties === 0) return null;
  // กฎโคะ: ห้ามให้กระดานกลับไปเหมือนก่อนตาเดินล่าสุดของคู่ต่อสู้
  if (keyOf(board) === s.prevKey) return null;
  return { board, captured };
}

export function createGo(opts?: GameOptions): GoState {
  const size = opts?.size ?? 9;
  return { size, board: Array(size * size).fill(0), turn: 0, captures: [0, 0], prevKey: '', passes: 0, komi: 6.5 };
}

function legal(s: GoState): GoMove[] {
  if (s.passes >= 2 || s.resigned !== undefined) return [];
  const out: GoMove[] = [];
  for (let i = 0; i < s.board.length; i++) if (s.board[i] === 0 && tryPlace(s, i)) out.push({ at: i });
  out.push({ pass: true });
  return out;
}

function apply(s: GoState, m: GoMove): GoState {
  if (m.pass) return { ...s, turn: s.turn === 0 ? 1 : 0, passes: s.passes + 1, prevKey: keyOf(s.board) };
  const r = tryPlace(s, m.at)!;
  const captures: [number, number] = [...s.captures];
  captures[s.turn] += r.captured.length;
  return { ...s, board: r.board, turn: s.turn === 0 ? 1 : 0, captures, prevKey: keyOf(s.board), passes: 0 };
}

/** นับพื้นที่: บริเวณว่างที่ล้อมด้วยสีเดียวเท่านั้น */
export function territory(s: GoState): { black: number; white: number; owner: number[] } {
  const owner = Array(s.board.length).fill(0);
  const seen = new Uint8Array(s.board.length);
  let black = 0, white = 0;
  for (let i = 0; i < s.board.length; i++) {
    if (s.board[i] !== 0 || seen[i]) continue;
    const region: number[] = [];
    const borders = new Set<number>();
    const stack = [i];
    seen[i] = 1;
    while (stack.length) {
      const x = stack.pop()!;
      region.push(x);
      for (const n of neighbors(s.size, x)) {
        if (s.board[n] === 0) {
          if (!seen[n]) {
            seen[n] = 1;
            stack.push(n);
          }
        } else borders.add(s.board[n]);
      }
    }
    if (borders.size === 1) {
      const col = [...borders][0];
      for (const x of region) owner[x] = col;
      if (col === 1) black += region.length;
      else white += region.length;
    }
  }
  return { black, white, owner };
}

export function score(s: GoState) {
  const t = territory(s);
  return { black: t.black + s.captures[0], white: t.white + s.captures[1] + s.komi, terr: t };
}

function status(s: GoState): GameStatus {
  if (s.passes >= 2) {
    const sc = score(s);
    return {
      over: true,
      winner: sc.black > sc.white ? 0 : 1,
      reason: `ผ่านติดกัน 2 ครั้ง — ดำ ${sc.black} : ขาว ${sc.white}`,
    };
  }
  return { over: false, winner: null };
}

const coord = (size: number, i: number) => {
  const letters = 'ABCDEFGHJKLMNOPQRST'; // ข้ามตัว I ตามธรรมเนียมโกะ
  return letters[i % size] + (size - Math.floor(i / size));
};

export const go: GameDef<GoState, GoMove> = {
  id: 'go',
  create: createGo,
  layout: (s) => ({ width: s.size, height: s.size, mode: 'points' }),
  turn: (s) => s.turn,
  legalMoves: legal,
  apply,
  status,
  moveKey: (m) => (m.pass ? 'pass' : String(m.at)),
  movePath: (m) => (m.pass ? [] : [m.at]),
  captures: (s, m) => (m.pass ? [] : tryPlace(s, m.at)?.captured ?? []),
  pieceAt: (s, i) => (s.board[i] ? { owner: s.board[i] === 1 ? 0 : 1, kind: 'stone' } : null),
  notation: (s, m) => (m.pass ? 'ผ่าน' : coord(s.size, m.at)),
  evaluate: (s, p) => {
    const sc = score(s);
    let libs = 0;
    const seen = new Set<number>();
    for (let i = 0; i < s.board.length; i++) {
      if (!s.board[i] || seen.has(i)) continue;
      const g = group(s.board, s.size, i);
      g.stones.forEach((x) => seen.add(x));
      const sign = s.board[i] === stone(p) ? 1 : -1;
      libs += sign * (g.liberties === 1 ? -3 * g.stones.length : Math.min(g.liberties, 4) * 0.3);
      libs += sign * g.stones.length;
    }
    const diff = sc.black - sc.white;
    return (p === 0 ? diff : -diff) + libs;
  },
  record: (initial, moves) => {
    const sgfc = (i: number) => {
      const a = 'abcdefghijklmnopqrs';
      return a[i % initial.size] + a[Math.floor(i / initial.size)];
    };
    let s = initial;
    let body = '';
    for (const m of moves) {
      body += `;${s.turn === 0 ? 'B' : 'W'}[${m.pass ? '' : sgfc(m.at)}]`;
      s = apply(s, m);
    }
    const st = status(s);
    let re = '';
    if (st.over) {
      const sc = score(s);
      re = `RE[${st.winner === 0 ? 'B' : 'W'}+${Math.abs(sc.black - sc.white)}]`;
    }
    return {
      format: 'SGF',
      text: `(;GM[1]FF[4]CA[UTF-8]AP[BoardHub]SZ[${initial.size}]KM[${initial.komi}]RU[Japanese]${re}${body})`,
    };
  },
  info: (s) => {
    const sc = score(s);
    return `เชลย ดำ ${s.captures[0]} • ขาว ${s.captures[1]} | คะแนนประมาณ ดำ ${sc.black} : ขาว ${sc.white}`;
  },
};
