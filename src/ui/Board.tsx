import { AnimatePresence, motion } from 'framer-motion';
import { Box, Square } from 'lucide-react';
import { useMemo, useState } from 'react';
import { getLS, setLS } from '../lib/store';
import { GAMES } from '../games';
import type { GameId } from '../games/types';
import { Piece, PIECE_NAMES } from './Pieces';

interface Props {
  game: GameId;
  state: unknown;
  flipped?: boolean;
  /** ตาเดินที่ผู้ใช้เลือกได้ (ว่าง = ดูอย่างเดียว) */
  moves: unknown[];
  onMove?: (m: unknown) => void;
  lastMove?: unknown | null;
  /** สถานะก่อนตาล่าสุด (ใช้คำนวณช่องที่ถูกกิน) */
  prevState?: unknown | null;
  moveNo?: number;
  territory?: number[] | null;
  compact?: boolean;
}

const LETTERS: Record<string, string> = { go: 'ABCDEFGHJKLMNOPQRST', xiangqi: 'abcdefghi' };

export function Board({ game, state, flipped = false, moves, onMove, lastMove, moveNo = 0, territory, compact }: Props) {
  const g = GAMES[game];
  const [view3d, setView3d] = useState(() => getLS<boolean>('bh.view3d', true));
  const tilt = view3d && !compact;
  const { width: W, height: H, mode } = g.layout(state);
  // การเลือกผูกกับสถานะกระดาน: เมื่อกระดานเปลี่ยน การเลือกเดิมถูกล้างอัตโนมัติ
  const [sel, setSel] = useState<{ s: unknown; prefix: number[]; promo: unknown[] | null }>({ s: state, prefix: [], promo: null });
  const prefix = sel.s === state ? sel.prefix : [];
  const promo = sel.s === state ? sel.promo : null;
  const setPrefix = (p: number[]) => setSel({ s: state, prefix: p, promo: null });
  const setPromo = (m: unknown[] | null) => setSel({ s: state, prefix: [], promo: m });

  const paths = useMemo(() => moves.map((m) => ({ m, p: g.movePath(m) })).filter((x) => x.p.length > 0), [moves, g]);
  const matching = paths.filter((x) => prefix.every((v, i) => x.p[i] === v));
  const targets = new Set<number>();
  const starts = new Set<number>();
  for (const x of paths) starts.add(x.p[0]);
  if (prefix.length) for (const x of matching) if (x.p.length > prefix.length) targets.add(x.p[prefix.length]);
  // วงแหวนรอบหมากที่จะถูกกิน
  const captureRing = new Set<number>();
  if (prefix.length) for (const x of matching) for (const c of g.captures(state, x.m)) captureRing.add(c);

  const lastPath = lastMove ? g.movePath(lastMove) : [];
  const lastFrom = lastPath.length > 1 ? lastPath[0] : -1;
  const lastTo = lastPath.length ? lastPath[lastPath.length - 1] : -1;
  const check = g.checkSquare?.(state) ?? null;

  const click = (i: number) => {
    if (!onMove || promo) return;
    const isPlacement = paths.length > 0 && paths.every((x) => x.p.length === 1);
    const next = [...prefix, i];
    let cands = paths.filter((x) => next.every((v, k) => x.p[k] === v));
    if (!prefix.length || !targets.has(i)) {
      // เริ่มเลือกใหม่ (หรือเปลี่ยนตัวที่เลือก)
      if (!starts.has(i)) {
        setPrefix([]);
        return;
      }
      if (!isPlacement) {
        cands = paths.filter((x) => x.p[0] === i);
        setPrefix([i]);
        if (cands.length && cands.every((x) => x.p.length === 1)) finish(cands.map((x) => x.m));
        return;
      }
      cands = paths.filter((x) => x.p[0] === i);
    }
    if (!cands.length) return setPrefix([]);
    const exact = cands.filter((x) => x.p.length === next.length);
    if (cands.length === 1 || (exact.length === cands.length && exact.length >= 1)) return finish(cands.map((x) => x.m));
    setPrefix(next);
  };
  const finish = (ms: unknown[]) => {
    if (ms.length > 1) setPromo(ms);
    else {
      setPrefix([]);
      onMove?.(ms[0]);
    }
  };

  const pos = (i: number) => {
    let r = Math.floor(i / W), c = i % W;
    if (flipped) {
      r = H - 1 - r;
      c = W - 1 - c;
    }
    return { r, c };
  };
  // พื้นที่วางหมาก: points มีขอบครึ่งช่องรอบกระดาน
  const cellW = 100 / W, cellH = 100 / H;
  const style = (i: number) => {
    const { r, c } = pos(i);
    return { left: `${c * cellW}%`, top: `${r * cellH}%`, width: `${cellW}%`, height: `${cellH}%` };
  };

  const pieceSize = game === 'go' ? 0.96 : game === 'chess' ? 0.86 : mode === 'points' ? 0.9 : 0.84;
  const boardClass =
    game === 'othello' ? 'felt' : game === 'chess' || game === 'checkers' ? 'wood-dark' : 'wood';
  const pieceIndices: number[] = [];
  const total = W * H;
  for (let i = 0; i < total; i++) if (g.pieceAt(state, i)) pieceIndices.push(i);

  const animDelta = (() => {
    if (lastFrom < 0 || lastTo < 0) return null;
    const a = pos(lastFrom), b = pos(lastTo);
    return { x: `${(a.c - b.c) * 100}%`, y: `${(a.r - b.r) * 100}%` };
  })();

  const coords = !compact;
  const files = LETTERS[game] ?? 'abcdefgh';

  const selected = prefix.length ? prefix[0] : -1;
  const standing = game === 'chess';
  return (
    <div className={`table-stage relative w-full ${tilt ? 'is-3d' : ''}`}>
    <div className="slab relative w-full select-none" style={{ aspectRatio: `${W} / ${H}` }}>
      <div className={`p3d slab-body absolute inset-0 rounded-xl ${compact ? 'compact' : ''} ${game === 'othello' ? 'felt-edge' : ''} ${boardClass}`}>
        {/* ช่องกระดานแบบ cells */}
        {mode === 'cells' && (
          <div className="absolute inset-[2.5%] overflow-hidden rounded-md ring-2 ring-black/30">
            <div className="relative h-full w-full">
              {Array.from({ length: total }, (_, i) => {
                const { r, c } = pos(i);
                const dark = (r + c) % 2 === 1;
                let bg = '';
                if (game === 'chess') bg = dark ? 'bg-[#B9814E]' : 'bg-[#FBEBCF]';
                else if (game === 'checkers') bg = dark ? 'bg-[#8A5A33]' : 'bg-[#FBEBCF]';
                const lines = game === 'makruk' || game === 'makneeb' || game === 'othello';
                return (
                  <div
                    key={i}
                    className={`absolute ${bg} ${lines ? (game === 'othello' ? 'border border-[#0b4a2e]/70' : 'border border-[#5a3410]/70') : ''}`}
                    style={style(i)}
                  />
                );
              })}
            </div>
          </div>
        )}
        {/* เส้นกระดานแบบ points */}
        {mode === 'points' && (
          <svg className="absolute inset-0 h-full w-full" viewBox={`0 0 ${W * 10} ${H * 10}`} preserveAspectRatio="none">
            <g stroke="#4a2a0e" strokeWidth={game === 'go' ? 0.7 : 0.8} opacity={0.95}>
              {Array.from({ length: H }, (_, r) => (
                <line key={'h' + r} x1={5} x2={W * 10 - 5} y1={r * 10 + 5} y2={r * 10 + 5} />
              ))}
              {Array.from({ length: W }, (_, c) =>
                game === 'xiangqi' && c > 0 && c < W - 1 ? (
                  <g key={'v' + c}>
                    <line x1={c * 10 + 5} x2={c * 10 + 5} y1={5} y2={45} />
                    <line x1={c * 10 + 5} x2={c * 10 + 5} y1={55} y2={95} />
                  </g>
                ) : (
                  <line key={'v' + c} x1={c * 10 + 5} x2={c * 10 + 5} y1={5} y2={H * 10 - 5} />
                ),
              )}
              {game === 'xiangqi' && (
                <>
                  <line x1={35} y1={5} x2={55} y2={25} />
                  <line x1={55} y1={5} x2={35} y2={25} />
                  <line x1={35} y1={75} x2={55} y2={95} />
                  <line x1={55} y1={75} x2={35} y2={95} />
                </>
              )}
            </g>
            {game === 'go' &&
              starPoints(W).map((i) => {
                const { r, c } = pos(i);
                return <circle key={i} cx={c * 10 + 5} cy={r * 10 + 5} r={W > 13 ? 0.9 : 1.1} fill="#3b2410" />;
              })}
            {game === 'xiangqi' && (
              <text x={W * 5} y={51.6} textAnchor="middle" fontSize={4} fill="#3b2410" opacity={0.7} style={{ fontFamily: 'IBM Plex Sans Thai' }}>
                〰 แม่น้ำ 〰
              </text>
            )}
          </svg>
        )}

        {/* เลเยอร์ไฮไลต์และหมาก */}
        <div className="lamp-sheen absolute inset-0 rounded-xl" />
        <div className={`p3d absolute ${mode === 'cells' ? 'inset-[2.5%]' : 'inset-0'}`}>
          {lastFrom >= 0 && <div className="absolute bg-[#FFE45C]/45" style={style(lastFrom)} />}
          {lastTo >= 0 && <div className={`absolute ${mode === 'points' ? 'rounded-full' : ''} bg-[#FFE45C]/60 ring-2 ring-inset ring-[#FFD21F]`} style={style(lastTo)} />}
          {prefix.map((i, k) => (
            <div key={'s' + k} className={`absolute ${mode === 'points' ? 'rounded-full' : ''} bg-[#4ADE80]/45 ring-[3px] ring-inset ring-[#16A34A]`} style={style(i)} />
          ))}
          {check !== null && (
            <div className="absolute" style={style(check)}>
              <div className="h-full w-full rounded-full bg-[radial-gradient(circle,rgba(239,68,68,.95)_0%,rgba(239,68,68,.35)_45%,transparent_70%)]" />
            </div>
          )}
          {territory?.map((o, i) =>
            o ? (
              <div key={'t' + i} className="absolute flex items-center justify-center" style={style(i)}>
                <div className={`h-1/3 w-1/3 ${o === 1 ? 'bg-black/70' : 'bg-white/80'}`} />
              </div>
            ) : null,
          )}
          {pieceIndices.map((i) => {
            const p = g.pieceAt(state, i)!;
            const animate = i === lastTo && animDelta;
            return (
              <motion.div
                key={`${i}-${p.owner}-${p.kind}-${animate ? moveNo : 0}`}
                className="p3d pointer-events-none absolute flex items-center justify-center"
                style={style(i)}
                initial={animate ? { x: animDelta.x, y: animDelta.y, scale: 1.08 } : game === 'go' || game === 'othello' ? { scale: 0.6, opacity: 0 } : false}
                animate={{ x: 0, y: 0, scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              >
                {standing && tilt && <div className="ground-shadow absolute bottom-[4%] h-[30%] w-[70%]" />}
                <div
                  className={`${standing && tilt ? 'stand' : ''} ${i === selected && onMove ? 'lift' : ''}`}
                  style={{ width: `${pieceSize * 100}%`, height: `${pieceSize * 100}%` }}
                >
                  <Piece game={game} kind={p.kind} owner={p.owner} lifted={i === selected && !!onMove} />
                </div>
              </motion.div>
            );
          })}
          {[...captureRing].map((i) => (
            <div key={'c' + i} className="pointer-events-none absolute flex items-center justify-center" style={style(i)}>
              <div className="h-[92%] w-[92%] rounded-full ring-4 ring-coral/90 shadow-[0_0_12px_rgba(239,68,68,.8)]" />
            </div>
          ))}
          {[...targets].map((i) => (
            <div key={'d' + i} className="pointer-events-none absolute flex items-center justify-center" style={style(i)}>
              {captureRing.has(i) || g.pieceAt(state, i) ? (
                <div className="h-[92%] w-[92%] rounded-full ring-[5px] ring-[#FF3B47] shadow-[0_0_10px_rgba(255,59,71,.7)]" />
              ) : (
                <div className="h-[36%] w-[36%] rounded-full bg-[#22C55E] ring-[3px] ring-white/90 shadow-[0_2px_6px_rgba(0,60,20,.45)]" />
              )}
            </div>
          ))}
          {/* จุดที่วางได้ (โกะ/โอเทลโล่) */}
          {!prefix.length && onMove && paths.length > 0 && paths.every((x) => x.p.length === 1) && game === 'othello' &&
            paths.map((x) => (
              <div key={'o' + x.p[0]} className="pointer-events-none absolute flex items-center justify-center" style={style(x.p[0])}>
                <div className="h-[30%] w-[30%] rounded-full bg-white/70 ring-2 ring-[#0d5c3a]/60" />
              </div>
            ))}
          {/* ปุ่มคลิก */}
          {onMove &&
            Array.from({ length: total }, (_, i) => (
              <button
                key={'b' + i}
                aria-label={`ช่อง ${i}`}
                className={`absolute ${starts.has(i) || targets.has(i) ? 'cursor-pointer' : 'cursor-default'} focus:outline-none`}
                style={style(i)}
                onClick={() => click(i)}
              />
            ))}
        </div>
        {coords && mode === 'cells' && (
          <>
            {Array.from({ length: W }, (_, c) => (
              <span key={'fx' + c} className="absolute bottom-0 font-mono text-[10px] font-bold text-[#5a3410]/80" style={{ left: `${2.5 + (c + 0.5) * 0.95 * cellW}%` }}>
                {files[flipped ? W - 1 - c : c]}
              </span>
            ))}
            {Array.from({ length: H }, (_, r) => (
              <span key={'fy' + r} className="absolute left-0.5 font-mono text-[10px] font-bold text-[#5a3410]/80" style={{ top: `${2.5 + (r + 0.35) * 0.95 * cellH}%` }}>
                {flipped ? r + 1 : H - r}
              </span>
            ))}
          </>
        )}
      </div>
      <AnimatePresence>
        {promo && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 z-20 flex items-center justify-center rounded-xl bg-black/60">
            <div className="card p-4 text-center">
              <div className="mb-3 font-semibold">เลือกหมากที่จะโปรโมต</div>
              <div className="flex gap-2">
                {promo.map((m) => {
                  const lbl = (g.variantLabel?.(m) ?? '').toUpperCase();
                  return (
                    <button key={g.moveKey(m)} className="h-16 w-16 rounded-xl bg-white/10 p-1 hover:bg-white/20" onClick={() => { setPromo(null); onMove?.(m); }} aria-label={PIECE_NAMES.chess?.[lbl] ?? lbl}>
                      <Piece game="chess" kind={lbl} owner={g.turn(state) as 0 | 1} />
                    </button>
                  );
                })}
              </div>
              <button className="btn-ghost mt-3 w-full" onClick={() => setPromo(null)}>ยกเลิก</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
      {!compact && (
        <div className="relative z-10 flex justify-end pt-6">
        <button
          type="button"
          className="flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-slate-300 shadow-sm ring-1 ring-slate-900/10 hover:bg-raised"
          onClick={() => {
            setView3d(!view3d);
            setLS('bh.view3d', !view3d);
          }}
          aria-label={view3d ? 'เปลี่ยนเป็นมุมมองจากด้านบน' : 'เปลี่ยนเป็นมุมมอง 3 มิติ'}
        >
          {view3d ? <Square className="h-3 w-3" /> : <Box className="h-3 w-3" />}
          {view3d ? 'มุมบน' : '3 มิติ'}
        </button>
        </div>
      )}
    </div>
  );
}

function starPoints(n: number): number[] {
  const pts = n === 9 ? [2, 6] : n === 13 ? [3, 9] : [3, 9, 15];
  const out: number[] = [];
  for (const r of pts) for (const c of pts) out.push(r * n + c);
  out.push(Math.floor(n / 2) * n + Math.floor(n / 2));
  return out;
}
