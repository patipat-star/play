import { describe, expect, it } from 'vitest';
import { chooseMove } from '../src/bot/ai';
import { GAMES } from '../src/games';
import { fromFEN, sqIndex } from '../src/games/chess';
import type { GameId } from '../src/games/types';

describe('บอท', () => {
  it('หมากรุกสากล: เห็นรุกจนใน 1 ตา', () => {
    const s = fromFEN('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1');
    const m = chooseMove('chess', s, 2) as { from: number; to: number };
    expect([m.from, m.to]).toEqual([sqIndex('a1'), sqIndex('a8')]);
  });
  it('หมากรุกสากล: กินควีนที่แขวนอยู่', () => {
    const s = fromFEN('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1');
    const m = chooseMove('chess', s, 2) as { from: number; to: number };
    expect(m.to).toBe(sqIndex('d5'));
  });
  for (const id of Object.keys(GAMES) as GameId[]) {
    it(`${id}: บอทเลือกตาเดินที่ถูกกติกาเสมอ (บอท vs บอท 30 ตา)`, () => {
      const g = GAMES[id];
      let s = g.create(id === 'go' ? { size: 9 } : undefined);
      for (let i = 0; i < 30 && !g.status(s).over; i++) {
        const m = chooseMove(id, s, (1 + (i % 2)) as 1 | 2);
        const legal = g.legalMoves(s).map(g.moveKey);
        expect(legal).toContain(g.moveKey(m));
        s = g.apply(s, m);
      }
    });
  }
});
