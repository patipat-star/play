import { AnimatePresence } from 'framer-motion';
import { ArrowLeft, Bot, Copy, LayoutGrid, Minus, Play, Plus, Share2 } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useMemo, useState } from 'react';
import { GAME_META, GAMES, metaOf } from '../games';
import type { GameId } from '../games/types';
import type { RoomController } from '../net/controller';
import type { PlayerInfo } from '../net/room';
import { go as nav, roomLink } from '../lib/router';
import { Board } from './Board';
import { ChatBox, Sheet, fmt } from './GameView';
import { getLS, setLS } from '../lib/store';
import { skipRoom } from './AutoMatch';
import { JoinByCode } from './JoinByCode';
import { dropController, useNow } from './useRoom';

/**
 * หน้าห้อง (ก่อนเริ่มเกม)
 * 1) เจ้าของห้องส่งลิงก์ → 2) เพื่อนกดลิงก์เข้าห้องทันที (ห้องรับ 2 คน) → 3) เลือกเกมด้วยกันแล้วกดเริ่ม
 */
export function RoomLobby({ c }: { c: RoomController }) {
  const view = c.view!;
  const waiting = view.status === 'waiting';
  const link = roomLink(view.config.code, c.broker);
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState(false);
  const [extra, setExtra] = useState(0);
  const [game, setGame] = useState<GameId>(view.config.game);
  const [size, setSize] = useState<9 | 13 | 19>(view.config.opts?.size ?? 9);
  const [gameTime, setGameTime] = useState(() => view.config.gameTime ?? getLS<{ gameTime?: number }>('bh.prefs', {}).gameTime ?? 900);
  const [allowUndo, setAllowUndo] = useState(view.config.allowUndo);
  const now = useNow(500);

  useEffect(() => {
    QRCode.toDataURL(link, { margin: 1, width: 220, color: { dark: '#0F172A', light: '#FFFFFF' } }).then(setQr, () => setQr(''));
  }, [link]);

  const leftSec = Math.max(0, Math.ceil((view.config.createdAt + (view.config.waitTime + extra) * 1000 - now) / 1000));
  const share = async () => {
    const text = `มาเล่นบอร์ดเกมกัน! กดลิงก์เข้าห้องได้เลย ถ้ากดไม่ได้ให้เปิด ${location.host}${location.pathname} แล้วพิมพ์เลขห้อง ${view.config.code}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'บอร์ดเกมฮับ', text, url: link });
        return;
      } catch {
        /* ยกเลิก */
      }
    }
    copy();
  };
  const copy = () => {
    void navigator.clipboard?.writeText(link).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };
  const start = () => {
    setLS('bh.prefs', { ...getLS<object>('bh.prefs', {}), gameTime });
    c.send({ t: 'start', uid: c.me.uid, game, opts: game === 'go' ? { size } : undefined, moveTime: 0, gameTime, allowUndo });
  };
  const previews = useMemo(() => Object.fromEntries(GAME_META.map((m) => [m.id, GAMES[m.id].create(m.id === 'go' ? { size: 9 } : undefined)])), []);
  const leave = () => {
    dropController(view.config.code);
    nav('menu');
  };

  const Slot = ({ p }: { p: PlayerInfo | null }) => (
    <div className={`flex flex-1 items-center gap-2 rounded-xl p-2.5 ${p ? 'bg-slate-900/[0.04]' : 'border-2 border-dashed border-slate-900/15'}`}>
      <span className="relative text-3xl">
        {p?.avatar ?? '⌛'}
        {p && !p.bot && p.uid !== c.me.uid && c.peerOnline[p.uid] !== undefined && (
          <span className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-white ${c.peerOnline[p.uid] ? 'bg-emerald' : 'bg-coral'}`} />
        )}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold">{p ? p.name : 'รอเพื่อน…'}</span>
        <span className="block text-xs text-slate-400">{p ? (p.uid === c.me.uid ? 'คุณ' : p.bot ? 'บอท' : 'เพื่อน') : 'ส่งลิงก์ด้านล่าง'}</span>
      </span>
    </div>
  );

  return (
    <div className="mx-auto max-w-3xl px-4 pb-10">
      <header className="flex items-center gap-2 py-3">
        <button className="btn-ghost px-3" onClick={leave}><ArrowLeft className="h-4 w-4" />ออกจากห้อง</button>
        <div className="flex-1" />
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${waiting ? 'bg-amber/15 text-amber-700' : 'bg-emerald/15 text-emerald-700'}`}>
          ห้อง {view.config.code} • {waiting ? '1/2 คน' : '2/2 เต็มแล้ว'}
        </span>
      </header>

      <div className="card mb-4 p-4">
        <div className="flex gap-2">
          {Slot({ p: view.seats[0] ?? view.seats[1] })}
          <div className="self-center text-sm font-bold text-slate-500">VS</div>
          {Slot({ p: view.seats[0] && view.seats[1] ? view.seats[1] : null })}
        </div>
      </div>

      {waiting && (
        <div className="card mb-4 p-5 text-center">
          <div className="text-lg font-semibold">ส่งลิงก์นี้ให้เพื่อน กดแล้วเข้าห้องได้ทันที</div>
          <div className="my-2 font-mono text-4xl font-bold tracking-[0.2em] text-amber-700">{view.config.code}</div>
          <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
            {qr && <img src={qr} alt="QR Code เข้าห้อง" className="h-40 w-40 rounded-xl bg-white p-2" />}
            <div className="w-full max-w-xs space-y-2">
              <div className="break-all rounded-lg bg-slate-900/[0.05] px-2 py-1.5 font-mono text-[11px] text-slate-300" data-testid="room-link">{link}</div>
              <button className="btn-emerald w-full" onClick={share}><Share2 className="h-4 w-4" />แชร์ลิงก์ (LINE / แชท)</button>
              <button className="btn-ghost w-full" onClick={copy}><Copy className="h-4 w-4" />{copied ? 'คัดลอกแล้ว ✓' : 'คัดลอกลิงก์'}</button>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-center gap-2 text-sm text-slate-300">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald" />รอเพื่อนเข้าห้อง… <span className="font-mono text-amber-700">{fmt(leftSec)}</span>
          </div>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {c.isHost && <button className="btn-ghost text-sm" onClick={() => c.send({ t: 'bot', level: 2 })}><Bot className="h-4 w-4" />ไม่รอแล้ว เล่นกับบอทแทน</button>}
            <button className="btn-ghost text-sm" onClick={leave}><LayoutGrid className="h-4 w-4" />เมนูเกมทั้งหมด</button>
          </div>
          <JoinByCode
            className="mt-4 border-t border-slate-900/10 pt-4 text-left"
            current={view.config.code}
            onLeave={() => {
              skipRoom(view.config.code);
              dropController(view.config.code);
            }}
          />
        </div>
      )}

      <div className="card mb-4 p-4">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-lg font-bold">เลือกเกมที่จะเล่น</h2>
          <span className="text-xs text-slate-400">{waiting ? 'เลือกไว้ก่อนได้ เริ่มได้เมื่อเพื่อนเข้าห้อง' : 'ใครกดเริ่มก่อนก็ได้'}</span>
        </div>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {GAME_META.map((m) => (
            <button
              key={m.id}
              onClick={() => setGame(m.id)}
              aria-pressed={game === m.id}
              className={`rounded-xl p-2 text-center transition ${game === m.id ? 'bg-amber/20 ring-2 ring-amber' : 'bg-slate-900/[0.04] hover:bg-slate-900/[0.07]'}`}
            >
              <div className="pointer-events-none mx-auto w-full max-w-[96px]">
                <Board game={m.id} state={previews[m.id]} moves={[]} compact />
              </div>
              <div className="mt-1 text-xs font-semibold">{m.name}</div>
            </button>
          ))}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {game === 'go' && (
            <Opt label="ขนาดกระดาน" value={size} onChange={setSize} options={[[9, '9×9'], [13, '13×13'], [19, '19×19']]} />
          )}
          <GameClock value={gameTime} onChange={setGameTime} />
          <Opt label="ขอเดินย้อน" value={allowUndo ? 1 : 0} onChange={(v) => setAllowUndo(v === 1)} options={[[1, 'อนุญาต'], [0, 'ไม่อนุญาต']]} />
        </div>
        <button className="btn-amber mt-4 w-full py-3 text-base" disabled={waiting} onClick={start}>
          <Play className="h-5 w-5" />{waiting ? 'รอเพื่อนเข้าห้องก่อน' : `เริ่มเล่น${metaOf(game).name}`}
        </button>
      </div>

      <div className="card p-4">
        <div className="mb-2 text-sm font-semibold">แชทในห้อง</div>
        <ChatBox view={view} me={c.me.uid} onSend={(text) => c.send({ t: 'chat', uid: c.me.uid, text })} />
      </div>

      <AnimatePresence>
        {waiting && c.isHost && leftSec === 0 && (
          <Sheet key="timeout" title="ยังไม่มีใครเข้าห้อง" onClose={() => setExtra(extra + 120)}>
            <p className="mb-3 text-sm text-slate-300">หมดเวลารอแล้ว จะเชิญบอทมาเล่นแทน หรือรอเพื่อนต่ออีก 2 นาที?</p>
            <div className="grid grid-cols-3 gap-2">
              {([1, 2, 3] as const).map((l) => (
                <button key={l} className="btn-amber flex-col text-xs" onClick={() => c.send({ t: 'bot', level: l })}>
                  <Bot className="h-5 w-5" />บอท{['', 'ง่าย', 'กลาง', 'ยาก'][l]}
                </button>
              ))}
            </div>
            <button className="btn-ghost mt-2 w-full" onClick={() => setExtra(extra + 120)}>รอต่ออีก 2 นาที</button>
          </Sheet>
        )}
      </AnimatePresence>
    </div>
  );
}

function Opt<T extends number>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <div>
      <div className="mb-1 text-sm text-slate-300">{label}</div>
      <div className="flex gap-1 rounded-xl bg-slate-900/[0.05] p-1">
        {options.map(([v, l]) => (
          <button key={v} type="button" onClick={() => onChange(v)} className={`flex-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-sm ${value === v ? 'bg-amber font-semibold text-slate-900' : 'text-slate-300 hover:bg-slate-900/[0.07]'}`}>
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}

/** เวลาเกมต่อคน: เริ่ม 15 นาที กด −/+ ทีละ 5 นาที (5–120 นาที) หรือไม่จำกัด */
function GameClock({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const unlimited = value === 0;
  const min = unlimited ? 15 : value / 60;
  return (
    <div>
      <div className="mb-1 text-sm text-slate-300">เวลาเกม (ต่อคน)</div>
      <div className="flex items-center gap-1 rounded-xl bg-slate-900/[0.05] p-1">
        <button type="button" aria-label="ลดเวลา 5 นาที" disabled={unlimited || value <= 300} onClick={() => onChange(value - 300)} className="rounded-lg px-3 py-1.5 text-slate-300 hover:bg-slate-900/[0.07] disabled:opacity-30">
          <Minus className="h-4 w-4" />
        </button>
        <button type="button" onClick={() => unlimited && onChange(900)} className={`flex-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-sm tabular-nums ${!unlimited ? 'bg-amber font-semibold text-slate-900' : 'text-slate-300 hover:bg-slate-900/[0.07]'}`} data-testid="game-time">
          {min} นาที
        </button>
        <button type="button" aria-label="เพิ่มเวลา 5 นาที" disabled={value >= 7200} onClick={() => onChange(unlimited ? 900 : value + 300)} className="rounded-lg px-3 py-1.5 text-slate-300 hover:bg-slate-900/[0.07] disabled:opacity-30">
          <Plus className="h-4 w-4" />
        </button>
        <button type="button" onClick={() => onChange(0)} className={`whitespace-nowrap rounded-lg px-2 py-1.5 text-sm ${unlimited ? 'bg-amber font-semibold text-slate-900' : 'text-slate-300 hover:bg-slate-900/[0.07]'}`}>
          ไม่จำกัด
        </button>
      </div>
    </div>
  );
}

/** คนที่ 3 ที่กดลิงก์เข้ามา */
export function RoomFull({ code }: { code: string }) {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 p-6 text-center">
      <div className="text-5xl">🚪</div>
      <div className="text-xl font-bold">ห้อง {code} เต็มแล้ว</div>
      <p className="max-w-sm text-sm text-slate-400">ห้องนี้มีผู้เล่นครบ 2 คนแล้ว สร้างห้องใหม่แล้วชวนเพื่อนได้เลย</p>
      <button className="btn-amber" onClick={() => { dropController(code); nav('menu'); }}>สร้างห้องของฉัน</button>
    </div>
  );
}
