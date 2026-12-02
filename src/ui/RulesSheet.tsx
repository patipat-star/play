import { RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { GAMES, metaOf } from '../games';
import type { GameId } from '../games/types';
import { play } from '../lib/sound';
import { Board } from './Board';
import { Sheet } from './GameView';
import { RULES } from './rules';

/** กติกา + กระดานทดลองเดิน (เดินได้ทั้งสองฝ่าย) */
export function RulesSheet({ game, onClose }: { game: GameId; onClose: () => void }) {
  const g = GAMES[game];
  const meta = metaOf(game);
  const r = RULES[game];
  const [hist, setHist] = useState<{ s: unknown; m: unknown | null }[]>(() => [{ s: g.create(game === 'go' ? { size: 9 } : undefined), m: null }]);
  const cur = hist[hist.length - 1];
  const st = g.status(cur.s);
  const legal = st.over ? [] : g.legalMoves(cur.s);
  const pass = legal.find((m) => g.movePath(m).length === 0);
  const move = (m: unknown) => {
    const cap = g.captures(cur.s, m).length > 0;
    play(cap ? 'capture' : 'place');
    setHist([...hist, { s: g.apply(cur.s, m), m }]);
  };
  return (
    <Sheet title={`กติกา ${meta.name}`} onClose={onClose}>
      <p className="mb-3 rounded-xl bg-amber/10 p-3 text-sm text-amber-700 ring-1 ring-amber/30">🎯 เป้าหมาย: {r.goal}</p>
      <div className="mb-4">
        <div className="mb-1 flex items-center justify-between text-sm">
          <span className="font-semibold">กระดานทดลอง — ลองแตะเดินได้ทั้งสองฝ่าย</span>
          <span className="flex gap-1">
            <button className="btn-ghost px-2 py-1 text-xs" disabled={hist.length < 2} onClick={() => setHist(hist.slice(0, -1))}><RotateCcw className="h-3 w-3" />ย้อน</button>
            <button className="btn-ghost px-2 py-1 text-xs" onClick={() => setHist(hist.slice(0, 1))}>เริ่มใหม่</button>
          </span>
        </div>
        <div className="mx-auto max-w-[340px]">
          <Board game={game} state={cur.s} moves={legal} onMove={move} lastMove={cur.m} moveNo={hist.length} compact />
        </div>
        <div className="mt-1 text-center text-xs text-slate-400">
          {st.over ? `จบเกม: ${st.reason}` : `ตาของ${meta.sides[g.turn(cur.s)]}`} {g.info?.(cur.s) ? `• ${g.info(cur.s)}` : ''}
        </div>
        {pass && <button className="btn-ghost mx-auto mt-1 block px-3 py-1 text-xs" onClick={() => move(pass)}>ผ่านตา</button>}
      </div>
      {r.sections.map((sec) => (
        <div key={sec.h} className="mb-3">
          <h3 className="mb-1 font-semibold text-amber-700">{sec.h}</h3>
          <ul className="space-y-1 text-sm text-slate-200">
            {sec.items.map((it) => (
              <li key={it}>{it}</li>
            ))}
          </ul>
        </div>
      ))}
      <p className="mt-2 text-xs text-slate-400">💡 ระหว่างเล่น จุดสีเขียว = ช่องที่เดินได้, วงแหวนแดง = หมากที่จะถูกกิน, ช่องสีอำพัน = การเดินล่าสุด</p>
    </Sheet>
  );
}
