import { describe, expect, it } from 'vitest';
import { checkers, checkersLegal, type CheckersState } from '../src/games/checkers';
import { createGo, go, group, score, tryPlace, type GoState } from '../src/games/go';
import { createMakNeeb, makneeb, type MakNeebState } from '../src/games/makneeb';
import { makruk } from '../src/games/makruk';
import { othello, type OthelloState } from '../src/games/othello';
import { generalsFacing, xiangqi, xqFromFEN, xqInCheck, xqLegal, xqStatus, type XiangqiState } from '../src/games/xiangqi';
import { GAMES, replay } from '../src/games';
import type { GameDef } from '../src/games/types';

function perft<S>(g: GameDef<S>, s: S, d: number): number {
  if (d === 0) return 1;
  const ms = g.legalMoves(s);
  if (d === 1) return ms.length;
  let n = 0;
  for (const m of ms) n += perft(g, g.apply(s, m), d - 1);
  return n;
}

describe('perft เทียบค่ามาตรฐาน', () => {
  it('หมากรุกไทย 23 / 529 / 12012', () => {
    const s = makruk.create();
    expect([1, 2, 3].map((d) => perft(makruk, s, d))).toEqual([23, 529, 12012]);
  });
  it('หมากรุกจีน 44 / 1920 / 79666', () => {
    const s = xiangqi.create();
    expect([1, 2, 3].map((d) => perft(xiangqi, s, d))).toEqual([44, 1920, 79666]);
  });
  it('โอเทลโล่ 4 / 12 / 56 / 244 / 1396', () => {
    const s = othello.create();
    expect([1, 2, 3, 4, 5].map((d) => perft(othello, s, d))).toEqual([4, 12, 56, 244, 1396]);
  });
});

// ---------------- หมากรุกจีน ----------------
const X = (n: string) => (9 - Number(n.slice(1))) * 9 + (n.charCodeAt(0) - 97); // a0 = มุมล่างซ้ายฝั่งแดง
const xHas = (s: XiangqiState, f: string, t: string) => xqLegal(s).some((m) => m.from === X(f) && m.to === X(t));

describe('หมากรุกจีน', () => {
  it('ขุนและที่ปรึกษาออกนอกพระราชวังไม่ได้', () => {
    const s = xqFromFEN('5k3/9/9/9/9/9/9/9/9/3KA4 w');
    expect(xHas(s, 'd0', 'c0')).toBe(false); // ซ้ายออกนอกวัง
    expect(xHas(s, 'd0', 'd1')).toBe(true);
    expect(xHas(s, 'e0', 'f1')).toBe(true);
    const a = xqFromFEN('5k3/9/9/9/9/9/9/9/5A3/3K5 w');
    expect(xHas(a, 'f1', 'g2')).toBe(false);
  });
  it('ช้างห้ามข้ามแม่น้ำ และถูกขัดตาช้าง', () => {
    const s = xqFromFEN('4k4/9/9/9/9/2E6/9/9/9/4K4 w');
    expect(xHas(s, 'c4', 'a6')).toBe(false); // ข้ามแม่น้ำ
    expect(xHas(s, 'c4', 'e2')).toBe(true);
    const blocked = xqFromFEN('4k4/9/9/9/9/9/9/9/3P5/2E1K4 w');
    expect(xHas(blocked, 'c0', 'e2')).toBe(false);
  });
  it('ม้าถูกขัดขา', () => {
    const s = xqFromFEN('3k5/9/9/9/9/9/9/9/1P7/1H2K4 w');
    expect(xHas(s, 'b0', 'a2')).toBe(false);
    expect(xHas(s, 'b0', 'c2')).toBe(false);
    expect(xHas(s, 'b0', 'd1')).toBe(true);
  });
  it('ปืนใหญ่ต้องข้ามฉาก 1 ตัวพอดีจึงกินได้', () => {
    const s = xqFromFEN('3k5/9/1r7/9/9/9/9/1p7/9/1C2K4 w');
    expect(xHas(s, 'b0', 'b7')).toBe(true); // กินรถข้ามเบี้ย
    expect(xHas(s, 'b0', 'b2')).toBe(false); // ไปเฉย ๆ ข้ามฉากไม่ได้
    const noScreen = xqFromFEN('3k5/9/1r7/9/9/9/9/9/9/1C2K4 w');
    expect(xHas(noScreen, 'b0', 'b7')).toBe(false);
  });
  it('ทหารเดินด้านข้างได้หลังข้ามแม่น้ำเท่านั้น และถอยไม่ได้', () => {
    const before = xqFromFEN('4k4/9/9/9/9/9/4P4/9/9/3K5 w');
    expect(xqLegal(before).filter((m) => m.from === X('e3')).length).toBe(1);
    const after = xqFromFEN('4k4/9/9/9/4P4/9/9/9/9/3K5 w');
    expect(xqLegal(after).filter((m) => m.from === X('e5')).length).toBe(3);
  });
  it('ห้ามขุนเผชิญหน้ากัน (flying general)', () => {
    const s = xqFromFEN('4k4/9/9/9/9/9/9/9/9/3K5 w');
    expect(xHas(s, 'd0', 'e0')).toBe(false);
    expect(generalsFacing(xqFromFEN('4k4/9/9/9/9/9/9/9/9/4K4 w').b)).toBe(true);
    // หมากที่คั่นกลางขุนออกจากแนวไม่ได้
    const pin = xqFromFEN('4k4/9/9/9/4R4/9/9/9/9/4K4 w');
    expect(xqLegal(pin).some((m) => m.from === X('e5') && m.to % 9 !== 4)).toBe(false);
  });
  it('รุกจน และอับ = แพ้', () => {
    const mate = xqFromFEN('3k5/3R5/3R5/9/9/9/9/9/9/4K4 b');
    expect(xqInCheck(mate)).toBe(true);
    expect(xqStatus(mate)).toMatchObject({ over: true, winner: 0 });
  });
});

// ---------------- หมากล้อม ----------------
function goFrom(rows: string[], turn: 0 | 1 = 0): GoState {
  const s = createGo({ size: rows.length as 9 });
  s.board = rows.join('').split('').map((c) => (c === 'X' ? 1 : c === 'O' ? 2 : 0));
  s.turn = turn;
  return s;
}
const at = (s: GoState, r: number, c: number) => r * s.size + c;

describe('หมากล้อม', () => {
  it('Flood-fill นับลมหายใจกลุ่ม', () => {
    const s = goFrom(['XX.......', 'X........', ...Array(7).fill('.........')]);
    expect(group(s.board, 9, 0).liberties).toBe(3);
    expect(group(s.board, 9, 0).stones.length).toBe(3);
  });
  it('กินกลุ่มที่ถูกล้อม และนับเชลย', () => {
    const s = goFrom(['OX.......', 'X........', ...Array(7).fill('.........')], 0);
    const g = goFrom(['.O.......', 'OXO......', '.........', ...Array(6).fill('.........')], 1);
    const n = go.apply(g, { at: at(g, 2, 1) });
    expect(n.board[at(n, 1, 1)]).toBe(0);
    expect(n.captures[1]).toBe(1);
    expect(s.board[0]).toBe(2);
  });
  it('ห้ามเดินฆ่าตัวตาย แต่ถ้าการวางนั้นกินหมากได้ถือว่าเดินได้', () => {
    const s = goFrom(['.O.......', 'O........', ...Array(7).fill('.........')], 0);
    expect(tryPlace(s, 0)).toBe(null);
    const cap = goFrom(['.OX......', 'OX.......', 'X........', ...Array(6).fill('.........')], 0);
    expect(tryPlace(cap, 0)).not.toBe(null);
  });
  it('กฎโคะ: ห้ามกินคืนทันที แต่เดินที่อื่นก่อนแล้วกินคืนได้', () => {
    let s = goFrom(['.XO......', 'XO.O.....', '.XO......', ...Array(6).fill('.........')], 0);
    s = go.apply(s, { at: at(s, 1, 2) }); // ดำกินขาวที่ (1,1)
    expect(s.board[at(s, 1, 1)]).toBe(0);
    expect(tryPlace(s, at(s, 1, 1))).toBe(null); // ขาวกินคืนทันทีไม่ได้ (โคะ)
    s = go.apply(s, { at: at(s, 8, 8) });
    s = go.apply(s, { at: at(s, 8, 0) });
    expect(tryPlace(s, at(s, 1, 1))).not.toBe(null);
  });
  it('ผ่าน 2 ครั้งจบเกมและนับคะแนน (พื้นที่ + เชลย + โคมิ)', () => {
    let s = goFrom(['....X.O..', '....X.O..', '....X.O..', '....X.O..', '....X.O..', '....X.O..', '....X.O..', '....X.O..', '....X.O..']);
    const sc = score(s);
    expect(sc.black).toBe(36);
    expect(sc.white).toBe(18 + 6.5);
    s = go.apply(s, { pass: true });
    s = go.apply(s, { pass: true });
    expect(go.status(s)).toMatchObject({ over: true, winner: 0 });
    expect(go.legalMoves(s)).toEqual([]);
  });
  it('รองรับกระดาน 9/13/19 และ SGF', () => {
    for (const size of [9, 13, 19] as const) expect(go.create({ size }).board.length).toBe(size * size);
    const s = go.create({ size: 13 });
    expect(go.record(s, [{ at: 0 }, { pass: true }]).text).toContain('SZ[13]');
  });
});

// ---------------- หมากฮอสไทย ----------------
function ck(rows: string[], turn: 0 | 1 = 0): CheckersState {
  const map: Record<string, number> = { w: 1, W: 2, b: -1, B: -2 };
  return { b: rows.join('').split('').map((c) => map[c] ?? 0), turn, quiet: 0 };
}
const sq = (n: string) => (8 - Number(n[1])) * 8 + (n.charCodeAt(0) - 97);

describe('หมากฮอสไทย', () => {
  it('ตั้งกระดานฝ่ายละ 8 ตัว และเดินแรกมี 7 ตา', () => {
    const s = checkers.create();
    expect(s.b.filter((v: number) => v > 0).length).toBe(8);
    expect(checkersLegal(s).length).toBe(7);
  });
  it('กินบังคับ: มีตากินต้องกิน ตาเดินธรรมดาถูกตัดออก', () => {
    const s = ck(['........', '........', '........', '........', '...b....', '..w.....', '........', 'w.......']);
    const ms = checkersLegal(s);
    expect(ms.length).toBe(1);
    expect(ms[0].caps).toEqual([sq('d4')]);
  });
  it('เบี้ยกินถอยหลังไม่ได้', () => {
    const s = ck(['........', '........', '........', '........', '..w.....', '...b....', '........', '........']);
    expect(checkersLegal(s).every((m) => m.caps.length === 0)).toBe(true);
  });
  it('กินต่อหลายจังหวะ (multi-jump) ต้องกินจนสุดสาย', () => {
    const s = ck(['........', '........', '.....b..', '........', '...b....', '..w.....', '........', '........']);
    const ms = checkersLegal(s);
    expect(ms.length).toBe(1);
    expect(ms[0].path).toEqual([sq('c3'), sq('e5'), sq('g7')]);
    const n = checkers.apply(s, ms[0]);
    expect(n.b.filter((v: number) => v < 0).length).toBe(0);
    expect(n.turn).toBe(1);
  });
  it('เบี้ยถึงแถวสุดท้ายเป็นฮอส และหยุดกินทันที', () => {
    const s = ck(['........', '..b.b...', '...w....', '........', '........', '........', '........', '........']);
    // d6 กิน c7 ลง b8 (เป็นฮอส) — ไม่กินต่อแม้ฮอสจะกินต่อได้
    const ms = checkersLegal(s);
    for (const m of ms) expect(m.caps.length).toBe(1);
    const n = checkers.apply(s, ms[0]);
    expect(Math.abs(n.b[ms[0].path[1]])).toBe(2);
  });
  it('ฮอสเดินไกลสุดกระดาน และกินจากระยะไกล ลงติดหลังตัวที่ถูกกิน', () => {
    const s = ck(['........', '........', '........', '........', '........', '........', '........', 'W.......']);
    expect(checkersLegal(s).length).toBe(7);
    const c = ck(['........', '........', '.....b..', '........', '........', '........', '........', 'W.......']);
    const ms = checkersLegal(c);
    expect(ms.length).toBe(1);
    expect(ms[0].path).toEqual([sq('a1'), sq('g7')]);
    // ถ้าช่องหลังตัวที่ถูกกินไม่ว่าง กินไม่ได้
    const blocked = ck(['........', '......b.', '.....b..', '........', '........', '........', '........', 'W.......']);
    expect(checkersLegal(blocked).every((m) => m.caps.length === 0)).toBe(true);
  });
  it('ฮอสกินต่อเนื่องหลายตัว และห้ามกินตัวเดิมซ้ำ', () => {
    const c = ck(['........', '........', '.....b..', '........', '........', '..b.....', '........', 'W.......']);
    const ms = checkersLegal(c);
    expect(ms.length).toBe(1);
    expect(ms[0].path).toEqual([sq('a1'), sq('d4'), sq('g7')]);
    for (const m of ms) expect(new Set(m.caps).size).toBe(m.caps.length);
  });
  it('ไม่มีตาเดิน = แพ้', () => {
    const s = ck(['b.......', '.w......', '..w.....', '........', '........', '........', '........', '........'], 1);
    expect(checkers.status(s)).toMatchObject({ over: true, winner: 0 });
  });
});

// ---------------- โอเทลโล่ ----------------
describe('โอเทลโล่', () => {
  it('พลิกหมากทั้ง 8 ทิศในตาเดียว', () => {
    const b = Array(64).fill(0);
    const c = 27; // d4
    for (const d of [-9, -8, -7, -1, 1, 7, 8, 9]) {
      b[c + d] = 2;
      b[c + 2 * d] = 1;
    }
    const s: OthelloState = { b, turn: 0 };
    expect(othello.captures(s, { at: c }).length).toBe(8);
    const n = othello.apply(s, { at: c });
    expect(n.b.filter((x: number) => x === 2).length).toBe(0);
  });
  it('ไม่มีตาเดินต้องผ่านตา / ทั้งสองฝ่ายเดินไม่ได้ = จบ', () => {
    const b = Array(64).fill(1);
    b[0] = 0; b[1] = 2;
    const s: OthelloState = { b, turn: 1 }; // ขาววางที่ a1 ไม่ได้ (ไม่มีอะไรให้พลิก) แต่ดำวางได้
    expect(othello.legalMoves(s)).toEqual([{ pass: true }]);
    const end: OthelloState = { b: Array(64).fill(1), turn: 0 };
    expect(othello.status(end)).toMatchObject({ over: true, winner: 0 });
  });
});

// ---------------- หมากหนีบ ----------------
function mn(rows: string[], turn: 0 | 1 = 0): MakNeebState {
  return { b: rows.join('').split('').map((c) => (c === 'X' ? 1 : c === 'O' ? 2 : 0)), turn, quiet: 0 };
}
describe('หมากหนีบ', () => {
  it('เริ่มเกมฝ่ายละ 8 ตัว เดินแบบเรือ ข้ามหมากไม่ได้', () => {
    const s = createMakNeeb();
    expect(makneeb.legalMoves(s).length).toBe(8 * 6);
  });
  it('หนีบกินทั้ง 4 ทิศ รวมแถวยาว', () => {
    const s = mn(['........', '...X....', '...O....', '.XO.OOX.', '...O....', '........', '...X....', '...X....']);
    // เดิน d1(แถวล่าง) ... ให้ X ไปที่ d5 (index row3 col3)
    const n = makneeb.apply({ ...s, b: s.b.map((v, i) => (i === 3 * 8 + 3 ? 0 : v)) }, { from: 6 * 8 + 3, to: 3 * 8 + 3 });
    expect(n.b.filter((x: number) => x === 2).length).toBe(1); // เหลือ O แถวล่าง (d4 ไม่ถูกหนีบเพราะ d3 ว่างหลังเดิน)
  });
  it('เดินเข้าไประหว่างศัตรูเองไม่ถูกกิน', () => {
    const s = mn(['........', '........', '........', 'O.O.....', '........', '........', '........', '.X......']);
    const n = makneeb.apply(s, { from: 57, to: 25 });
    expect(n.b[25]).toBe(1);
  });
  it('ไม่มีตาเดิน = ผ่านตา', () => {
    const s = mn(['XO......', 'O.......', '........', '........', '........', '........', '.......O', '......OX'], 0);
    const ms = makneeb.legalMoves({ ...s, b: s.b.map((v, i) => (i === 56 ? 1 : v)) });
    expect(ms.some((m) => m.pass)).toBe(false);
    expect(makneeb.legalMoves(s)).toEqual([{ pass: true }]);
  });
  it('เหลือ 1 ตัว = แพ้', () => {
    const s = mn(['X.......', '........', '........', '........', '........', '........', '........', 'OO......']);
    expect(makneeb.status(s)).toMatchObject({ over: true, winner: 1 });
  });
});

// ---------------- เล่นสุ่มยาวเพื่อหาข้อผิดพลาด (fuzz) ----------------
describe('fuzz: สุ่มเล่นจนจบทุกเกม ต้องไม่ค้าง/ไม่ error และ replay ได้', () => {
  for (const id of Object.keys(GAMES) as (keyof typeof GAMES)[]) {
    it(id, () => {
      const g = GAMES[id];
      let seed = 42;
      const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
      for (let game = 0; game < 3; game++) {
        const opts = id === 'go' ? { size: 9 as const } : undefined;
        let s = g.create(opts);
        const moves: unknown[] = [];
        for (let ply = 0; ply < 400 && !g.status(s).over; ply++) {
          const ms = g.legalMoves(s);
          expect(ms.length).toBeGreaterThan(0);
          const nonPass = ms.filter((m) => g.movePath(m).length > 0);
          const pick = (nonPass.length && rnd() < 0.97 ? nonPass : ms)[Math.floor(rnd() * (nonPass.length && rnd() < 2 ? nonPass.length : ms.length))] ?? ms[0];
          moves.push(pick);
          s = g.apply(s, pick);
        }
        const states = replay(id, opts, JSON.parse(JSON.stringify(moves)));
        expect(states.length).toBe(moves.length + 1);
        expect(g.record(g.create(opts), moves).text.length).toBeGreaterThan(0);
      }
    });
  }
});
