import { describe, expect, it } from 'vitest';
import { makruk, makrukFromFEN, makrukInCheck, makrukLegal, makrukStatus, pieceHonourLimit, type MakrukState } from '../src/games/makruk';

const idx = (n: string) => (8 - Number(n[1])) * 8 + (n.charCodeAt(0) - 97);
const mv = (s: MakrukState, f: string, t: string) => {
  const m = makrukLegal(s).find((x) => x.from === idx(f) && x.to === idx(t));
  if (!m) throw new Error(`illegal ${f}${t}`);
  return makruk.apply(s, m);
};
const has = (s: MakrukState, f: string, t: string) => makrukLegal(s).some((x) => x.from === idx(f) && x.to === idx(t));

describe('หมากรุกไทย', () => {
  it('ตำแหน่งเริ่มต้นมีตาเดิน 23 ตา', () => {
    // เบี้ย 8 + ม้า 2 + โคน 6 + เม็ด 2 + ขุน 3 + เรือ 2 = 23
    expect(makrukLegal(makruk.create()).length).toBe(23);
  });
  it('เบี้ยเดินได้ทีละ 1 ช่อง (ไม่มีเดิน 2 ช่อง)', () => {
    const s = makruk.create();
    expect(has(s, 'a3', 'a4')).toBe(true);
    expect(has(s, 'a3', 'a5')).toBe(false);
  });
  it('โคนเดินทแยง 4 ทิศ + ตรงไปข้างหน้า 1 (ถอยตรงไม่ได้)', () => {
    const s = makrukFromFEN('4k3/8/8/8/3S4/8/8/4K3 w');
    const dests = makrukLegal(s).filter((m) => m.from === idx('d4')).map((m) => m.to).sort((a, b) => a - b);
    expect(dests).toEqual(['c5', 'd5', 'e5', 'c3', 'e3'].map(idx).sort((a, b) => a - b));
  });
  it('เม็ดเดินทแยง 1 ช่อง', () => {
    const s = makrukFromFEN('4k3/8/8/8/3M4/8/8/4K3 w');
    expect(makrukLegal(s).filter((m) => m.from === idx('d4')).length).toBe(4);
  });
  it('หงายเบี้ยเมื่อถึงแถวที่ 6 (ขาว) / แถวที่ 3 (ดำ)', () => {
    const w = mv(makrukFromFEN('k7/8/8/3P4/8/8/8/7K w'), 'd5', 'd6');
    expect(w.b[idx('d6')]).toBe('F');
    const b = mv(makrukFromFEN('k7/8/8/4p3/8/8/8/7K b'), 'e5', 'e4');
    expect(b.b[idx('e4')]).toBe('p'); // ยังไม่ถึงแถว 3 จึงยังไม่หงาย
    const b2 = mv(makrukFromFEN('k7/8/8/8/3p4/8/8/7K b'), 'd4', 'd3');
    expect(b2.b[idx('d3')]).toBe('f');
  });
  it('เบี้ยหงายเดินเหมือนเม็ด', () => {
    const s = makrukFromFEN('k7/8/3F4/8/8/8/8/7K w');
    expect(makrukLegal(s).filter((m) => m.from === idx('d6')).length).toBe(4);
  });
  it('รุก และห้ามเดินเปิดให้ขุนถูกกิน', () => {
    const s = makrukFromFEN('3rk3/8/8/8/8/8/3N4/3K4 w');
    expect(makrukLegal(s).some((m) => m.from === idx('d2'))).toBe(false);
    const c = makrukFromFEN('4k3/8/8/8/8/8/8/r2K4 w');
    expect(makrukInCheck(c)).toBe(true);
  });
  it('รุกจน', () => {
    const s = makrukFromFEN('k7/8/8/8/8/8/R7/1R5K b');
    expect(makrukStatus(s)).toMatchObject({ over: true, winner: 0 });
  });
  it('อับ = เสมอ', () => {
    const s = makrukFromFEN('k7/8/K7/8/8/8/8/1R6 b');
    expect(makrukStatus(s)).toMatchObject({ over: true, winner: null });
  });
  it('ขีดจำกัดนับศักดิ์หมาก ตามหมากที่เหลือ', () => {
    const lim = (fen: string) => pieceHonourLimit(makrukFromFEN(fen).b, 0);
    expect(lim('k7/8/8/8/8/8/8/RR5K w')).toBe(8);
    expect(lim('k7/8/8/8/8/8/8/R6K w')).toBe(16);
    expect(lim('k7/8/8/8/8/8/8/SS5K w')).toBe(22);
    expect(lim('k7/8/8/8/8/8/8/S6K w')).toBe(44);
    expect(lim('k7/8/8/8/8/8/8/NN5K w')).toBe(32);
    expect(lim('k7/8/8/8/8/8/8/N6K w')).toBe(64);
  });
  it('นับศักดิ์หมาก: เริ่มนับที่ จำนวนหมาก+1 และเสมอเมื่อครบ', () => {
    // ขาว ขุน+เรือ 2 vs ขุนดำเดี่ยว: หมาก 4 ตัว เริ่มนับ 5 ขีดจำกัด 8
    let s = makrukFromFEN('7k/8/8/8/8/8/8/R2K3R b');
    expect(s.count).toMatchObject({ type: 'piece', side: 1, limit: 8 });
    s = mv(s, 'h8', 'g8');
    expect(s.count!.n).toBe(5);
    s = mv(s, 'a1', 'a2'); s = mv(s, 'g8', 'f8'); // 6
    s = mv(s, 'a2', 'a3'); s = mv(s, 'f8', 'g8'); // 7
    expect(makrukStatus(s).over).toBe(false);
    s = mv(s, 'a3', 'a4'); s = mv(s, 'g8', 'f8'); // 8
    expect(makrukStatus(s)).toMatchObject({ over: true, winner: null });
  });
  it('นับศักดิ์กระดานเริ่มเมื่อไม่มีเบี้ยคว่ำเหลือ (ฝ่ายเสียเปรียบนับ ถึง 64)', () => {
    const s = makrukFromFEN('k3m3/8/8/8/8/8/8/R2K4 b');
    expect(s.count).toMatchObject({ type: 'board', side: 1, limit: 64 });
  });
});
