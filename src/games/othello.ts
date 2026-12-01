import type { GameDef, GameStatus, Player } from './types';

/** โอเทลโล่ (Othello/Reversi) board: 0 ว่าง, 1 ดำ (ผู้เล่น 0 เดินก่อน), 2 ขาว */
export interface OthelloState {
  b: number[];
  turn: Player;
}
export type OthelloMove = { pass: true } | { pass?: false; at: number };

const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const inB = (r: number, c: number) => r >= 0 && r < 8 && c >= 0 && c < 8;
const col = (p: Player) => (p === 0 ? 1 : 2);

export function createOthello(): OthelloState {
  const b = Array(64).fill(0);
  b[27] = 2; b[28] = 1; b[35] = 1; b[36] = 2;
  return { b, turn: 0 };
}

/** หมากที่จะถูกพลิกทั้ง 8 ทิศ ถ้าวางที่ at */
export function flips(b: number[], at: number, p: Player): number[] {
  if (b[at] !== 0) return [];
  const me = col(p), them = 3 - me;
  const r = Math.floor(at / 8), c = at % 8;
  const out: number[] = [];
  for (const [dr, dc] of DIRS) {
    const line: number[] = [];
    let rr = r + dr, cc = c + dc;
    while (inB(rr, cc) && b[rr * 8 + cc] === them) {
      line.push(rr * 8 + cc);
      rr += dr;
      cc += dc;
    }
    if (line.length && inB(rr, cc) && b[rr * 8 + cc] === me) out.push(...line);
  }
  return out;
}

const placements = (b: number[], p: Player) => {
  const out: number[] = [];
  for (let i = 0; i < 64; i++) if (flips(b, i, p).length) out.push(i);
  return out;
};

function legal(s: OthelloState): OthelloMove[] {
  const mine = placements(s.b, s.turn);
  if (mine.length) return mine.map((at) => ({ at }));
  // ไม่มีตาเดิน: ต้องผ่านตา ถ้าคู่ต่อสู้ยังเดินได้ ไม่เช่นนั้นเกมจบ
  return placements(s.b, s.turn === 0 ? 1 : 0).length ? [{ pass: true }] : [];
}

function apply(s: OthelloState, m: OthelloMove): OthelloState {
  if (m.pass) return { b: s.b, turn: s.turn === 0 ? 1 : 0 };
  const b = s.b.slice();
  for (const f of flips(s.b, m.at, s.turn)) b[f] = col(s.turn);
  b[m.at] = col(s.turn);
  return { b, turn: s.turn === 0 ? 1 : 0 };
}

export const countDiscs = (s: OthelloState) => ({
  black: s.b.filter((x) => x === 1).length,
  white: s.b.filter((x) => x === 2).length,
});

function status(s: OthelloState): GameStatus {
  if (legal(s).length) return { over: false, winner: null };
  const { black, white } = countDiscs(s);
  return {
    over: true,
    winner: black > white ? 0 : white > black ? 1 : null,
    reason: `ไม่มีฝ่ายใดเดินได้ — ดำ ${black} : ขาว ${white}`,
  };
}

const CORNER_W = [
  100, -20, 10, 5, 5, 10, -20, 100, -20, -50, -2, -2, -2, -2, -50, -20, 10, -2, 1, 1, 1, 1, -2, 10, 5, -2, 1, 0, 0, 1,
  -2, 5, 5, -2, 1, 0, 0, 1, -2, 5, 10, -2, 1, 1, 1, 1, -2, 10, -20, -50, -2, -2, -2, -2, -50, -20, 100, -20, 10, 5, 5,
  10, -20, 100,
];

export const othello: GameDef<OthelloState, OthelloMove> = {
  id: 'othello',
  create: createOthello,
  layout: () => ({ width: 8, height: 8, mode: 'cells' }),
  turn: (s) => s.turn,
  legalMoves: legal,
  apply,
  status,
  moveKey: (m) => (m.pass ? 'pass' : String(m.at)),
  movePath: (m) => (m.pass ? [] : [m.at]),
  captures: (s, m) => (m.pass ? [] : flips(s.b, m.at, s.turn)),
  pieceAt: (s, i) => (s.b[i] ? { owner: s.b[i] === 1 ? 0 : 1, kind: 'disc' } : null),
  notation: (_s, m) => (m.pass ? 'ผ่าน' : 'abcdefgh'[m.at % 8] + (Math.floor(m.at / 8) + 1)),
  evaluate: (s, p) => {
    const me = col(p);
    let v = 0;
    const empties = s.b.filter((x) => x === 0).length;
    for (let i = 0; i < 64; i++) if (s.b[i]) v += (s.b[i] === me ? 1 : -1) * (empties > 12 ? CORNER_W[i] : 10);
    v += (placements(s.b, p).length - placements(s.b, p === 0 ? 1 : 0).length) * 4;
    return v;
  },
  record: (initial, moves) => {
    let s = initial;
    const parts = moves.map((m) => {
      const t = othello.notation(s, m);
      s = apply(s, m);
      return t === 'ผ่าน' ? '--' : t;
    });
    return { format: 'Othello transcript', text: parts.join(' ') };
  },
  info: (s) => {
    const { black, white } = countDiscs(s);
    return `ดำ ${black} • ขาว ${white}`;
  },
};
