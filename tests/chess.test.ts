import { describe, expect, it } from 'vitest';
import { chess, fromFEN, inCheck, legalMoves, san, sqIndex, status, toFEN, type ChessState } from '../src/games/chess';

function perft(s: ChessState, d: number): number {
  if (d === 0) return 1;
  const ms = legalMoves(s);
  if (d === 1) return ms.length;
  let n = 0;
  for (const m of ms) n += perft(chess.apply(s, m), d - 1);
  return n;
}
const mv = (s: ChessState, from: string, to: string, promo?: 'q' | 'r' | 'b' | 'n') => {
  const m = legalMoves(s).find((x) => x.from === sqIndex(from) && x.to === sqIndex(to) && x.promo === promo);
  if (!m) throw new Error(`illegal ${from}${to}`);
  return chess.apply(s, m);
};

describe('หมากรุกสากล: perft (นับตาเดินที่ถูกต้องเทียบค่ามาตรฐาน)', () => {
  it('ตำแหน่งเริ่มต้น depth 1-3', () => {
    const s = chess.create();
    expect(perft(s, 1)).toBe(20);
    expect(perft(s, 2)).toBe(400);
    expect(perft(s, 3)).toBe(8902);
  });
  it('Kiwipete (castling/ep/promotion ผสม) depth 1-2', () => {
    const s = fromFEN('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
    expect(perft(s, 1)).toBe(48);
    expect(perft(s, 2)).toBe(2039);
  });
  it('Position 3 (ep + pin แนวนอน) depth 1-3', () => {
    const s = fromFEN('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1');
    expect(perft(s, 1)).toBe(14);
    expect(perft(s, 2)).toBe(191);
    expect(perft(s, 3)).toBe(2812);
  });
  it('Position 4 (โปรโมต + เข้าป้อม) depth 1-2', () => {
    const s = fromFEN('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1');
    expect(perft(s, 1)).toBe(6);
    expect(perft(s, 2)).toBe(264);
  });
  it('Position 5 depth 1-2', () => {
    const s = fromFEN('rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8');
    expect(perft(s, 1)).toBe(44);
    expect(perft(s, 2)).toBe(1486);
  });
});

describe('หมากรุกสากล: กติกาพิเศษ', () => {
  it('Fool’s mate = รุกจน ดำชนะ', () => {
    let s = chess.create();
    s = mv(s, 'f2', 'f3'); s = mv(s, 'e7', 'e5'); s = mv(s, 'g2', 'g4'); s = mv(s, 'd8', 'h4');
    expect(status(s)).toMatchObject({ over: true, winner: 1 });
  });
  it('อับ (stalemate) = เสมอ', () => {
    const s = fromFEN('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    expect(inCheck(s)).toBe(false);
    expect(status(s)).toMatchObject({ over: true, winner: null });
  });
  it('ห้ามเดินหมากที่ถูกตรึง (pin) เปิดทางให้ขุนถูกกิน', () => {
    const s = fromFEN('4r2k/8/8/8/8/8/4B3/4K3 w - - 0 1');
    expect(legalMoves(s).some((m) => m.from === sqIndex('e2'))).toBe(false);
  });
  it('ถูกรุกต้องแก้รุกเท่านั้น', () => {
    const s = fromFEN('4k3/8/8/8/8/8/3PPP2/r3K3 w - - 0 1');
    const ms = legalMoves(s);
    expect(ms.every((m) => m.from === sqIndex('e1'))).toBe(true);
  });
  it('เข้าป้อมทั้งสองฝั่ง และย้ายเรือถูกต้อง', () => {
    const s = fromFEN('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    const k = mv(s, 'e1', 'g1');
    expect(k.b[sqIndex('f1')]).toBe('R');
    expect(k.b[sqIndex('h1')]).toBe(null);
    const q = mv(s, 'e1', 'c1');
    expect(q.b[sqIndex('d1')]).toBe('R');
    expect(q.castling).toBe('kq');
  });
  it('ห้ามเข้าป้อมผ่านช่องที่ถูกโจมตี หรือขณะถูกรุก', () => {
    const through = fromFEN('r3k2r/8/8/8/8/8/5r2/R3K2R w KQkq - 0 1');
    expect(legalMoves(through).some((m) => m.from === sqIndex('e1') && m.to === sqIndex('g1'))).toBe(false);
    const inChk = fromFEN('r3k2r/8/8/8/8/8/4r3/R3K2R w KQkq - 0 1');
    expect(legalMoves(inChk).some((m) => m.from === sqIndex('e1') && Math.abs(m.to - m.from) === 2)).toBe(false);
  });
  it('เรือถูกกินที่มุม เสียสิทธิ์เข้าป้อมฝั่งนั้น', () => {
    const s = fromFEN('r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1');
    const n = mv(s, 'h8', 'h1');
    expect(n.castling).toBe('Qq');
  });
  it('กินผ่าน (en passant) และลบเบี้ยถูกตัว', () => {
    let s = fromFEN('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1');
    s = mv(s, 'd7', 'd5');
    expect(toFEN(s).split(' ')[3]).toBe('d6');
    s = mv(s, 'e5', 'd6');
    expect(s.b[sqIndex('d5')]).toBe(null);
    expect(s.b[sqIndex('d6')]).toBe('P');
  });
  it('กินผ่านได้เฉพาะตาถัดไปทันที', () => {
    let s = fromFEN('4k3/3p4/8/4P3/8/8/8/K7 b - - 0 1');
    s = mv(s, 'd7', 'd5');
    s = mv(s, 'a1', 'a2');
    s = mv(s, 'e8', 'e7');
    expect(legalMoves(s).some((m) => m.from === sqIndex('e5') && m.to === sqIndex('d6'))).toBe(false);
  });
  it('โปรโมตเบี้ยได้ 4 แบบ', () => {
    const s = fromFEN('8/P6k/8/8/8/8/8/K7 w - - 0 1');
    const promos = legalMoves(s).filter((m) => m.from === sqIndex('a7'));
    expect(promos.map((m) => m.promo).sort()).toEqual(['b', 'n', 'q', 'r']);
    expect(mv(s, 'a7', 'a8', 'n').b[0]).toBe('N');
  });
  it('กติกา 50 ตา', () => {
    const s = fromFEN('4k3/8/8/8/8/8/8/R3K3 w - - 99 80');
    const n = mv(s, 'a1', 'a2');
    expect(status(n)).toMatchObject({ over: true, winner: null });
  });
  it('ตำแหน่งซ้ำ 3 ครั้ง', () => {
    let s = fromFEN('4k3/8/8/8/8/8/8/R3K3 w - - 0 1');
    for (let i = 0; i < 2; i++) {
      s = mv(s, 'a1', 'a2'); s = mv(s, 'e8', 'd8'); s = mv(s, 'a2', 'a1'); s = mv(s, 'd8', 'e8');
    }
    expect(status(s)).toMatchObject({ over: true, winner: null });
  });
  it('หมากไม่พอรุกจน (K+N vs K)', () => {
    expect(status(fromFEN('4k3/8/8/8/8/8/8/1N2K3 w - - 0 1')).over).toBe(true);
    expect(status(fromFEN('4k3/8/8/8/8/8/8/R3K3 w - - 0 1')).over).toBe(false);
  });
  it('SAN: แยกตัวที่กำกวม และใส่ #', () => {
    const s = fromFEN('k7/8/8/8/8/8/4K3/R6R w - - 0 1');
    expect(san(s, { from: sqIndex('a1'), to: sqIndex('d1') })).toBe('Rad1');
    const mate = fromFEN('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1');
    expect(san(mate, { from: sqIndex('a1'), to: sqIndex('a8') })).toBe('Ra8#');
  });
  it('FEN เข้า-ออกตรงกัน และ PGN มีผลการแข่ง', () => {
    const fen = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';
    expect(toFEN(fromFEN(fen))).toBe(fen);
    const s = chess.create();
    const moves = [legalMoves(s)[0]];
    expect(chess.record(s, moves).text).toContain('[Result "*"]');
  });
});
