import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Bot, Copy, Share2 } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useMemo, useState } from 'react';
import { GAMES, metaOf, replay } from '../games';
import { RoomController, loadLocal } from '../net/controller';
import { go as nav, roomLink } from '../lib/router';
import { getArchive, getProfile } from '../lib/store';
import { Board } from './Board';
import { GameView, Sheet, fmt } from './GameView';
import { dropController, getController, registerController, useController, useNow } from './useRoom';

function Center({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 p-6 text-center">{children}</div>;
}
const Spinner = () => <span className="h-8 w-8 animate-spin rounded-full border-4 border-amber border-t-transparent" />;

// ------------------------- ห้องออนไลน์ -------------------------
export function RoomPage({ code, broker }: { code: string; broker?: number }) {
  const [c] = useState(() => {
    const existing = getController(code);
    if (existing) return existing;
    const nc = new RoomController(code, getProfile());
    registerController(nc);
    void nc.join(broker);
    return nc;
  });
  const { view } = useController(c);

  if (!/^\d{6}$/.test(code)) return <NotFound code={code} />;
  if (c.conn === 'notfound') return <NotFound code={code} />;
  if (!view)
    return (
      <Center>
        <Spinner />
        <div>กำลังเข้าห้อง {code}…</div>
        <button className="btn-ghost" onClick={() => nav('')}>ยกเลิก</button>
      </Center>
    );
  if (view.status === 'waiting') {
    if (c.isHost) return <WaitingRoom c={c} />;
    const seated = view.seats.some((s) => s?.uid === c.me.uid);
    return (
      <Center>
        <Spinner />
        <div>{seated ? 'กำลังเริ่มเกม…' : `กำลังเข้าร่วมห้องของ ${view.seats.find(Boolean)?.name ?? ''}…`}</div>
        <button className="btn-ghost" onClick={() => nav('')}>ยกเลิก</button>
      </Center>
    );
  }
  return <GameView c={c} view={view} />;
}

function NotFound({ code }: { code: string }) {
  return (
    <Center>
      <div className="text-5xl">🔍</div>
      <div className="text-lg font-semibold">ไม่พบห้อง {code}</div>
      <p className="max-w-sm text-sm text-slate-400">ห้องอาจถูกปิดไปแล้ว รหัสไม่ถูกต้อง หรืออินเทอร์เน็ตมีปัญหา ลองตรวจรหัสอีกครั้ง</p>
      <button className="btn-amber" onClick={() => { dropController(code); nav(''); }}>กลับหน้าหลัก</button>
    </Center>
  );
}

function WaitingRoom({ c }: { c: RoomController }) {
  const view = c.view!;
  const meta = metaOf(view.config.game);
  const link = roomLink(view.config.code, c.broker);
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState(false);
  const [extra, setExtra] = useState(0);
  const now = useNow(500);
  useEffect(() => {
    QRCode.toDataURL(link, { margin: 1, width: 220, color: { dark: '#0F172A', light: '#FFFFFF' } }).then(setQr, () => setQr(''));
  }, [link]);
  const leftSec = Math.max(0, Math.ceil((view.config.createdAt + (view.config.waitTime + extra) * 1000 - now) / 1000));
  const share = async () => {
    const text = `มาเล่น${meta.name}กัน! กดลิงก์เข้าห้องได้เลย (รหัส ${view.config.code})`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'บอร์ดเกมฮับ', text, url: link });
        return;
      } catch {
        /* ผู้ใช้ยกเลิก */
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
  return (
    <div className="mx-auto max-w-md px-4 py-4">
      <button className="btn-ghost mb-3 px-3" onClick={() => { dropController(view.config.code); nav(''); }}><ArrowLeft className="h-4 w-4" />ปิดห้อง</button>
      <div className="card p-5 text-center">
        <div className="text-sm text-slate-400">{meta.name} • ห้องออนไลน์</div>
        <div className="mt-1 text-lg font-semibold">ส่งลิงก์ให้เพื่อนกดเข้าห้อง</div>
        <div className="my-3 font-mono text-4xl font-bold tracking-[0.25em] text-amber">{view.config.code}</div>
        {qr && <img src={qr} alt="QR Code เข้าห้อง" className="mx-auto h-44 w-44 rounded-xl bg-white p-2" />}
        <div className="mt-3 break-all rounded-lg bg-black/30 px-2 py-1.5 font-mono text-[11px] text-slate-300">{link}</div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button className="btn-emerald" onClick={share}><Share2 className="h-4 w-4" />แชร์ลิงก์</button>
          <button className="btn-ghost" onClick={copy}><Copy className="h-4 w-4" />{copied ? 'คัดลอกแล้ว ✓' : 'คัดลอก'}</button>
        </div>
        <div className="mt-4 flex items-center justify-center gap-2 text-sm text-slate-300">
          <span className="h-2 w-2 animate-pulse rounded-full bg-emerald" />รอเพื่อนเข้าห้อง… <span className="font-mono text-amber">{fmt(leftSec)}</span>
        </div>
        <div className="mt-2 text-xs text-slate-500">
          ฝ่ายของคุณ: {meta.sides[view.config.hostSeat]} • เวลาต่อตา {view.config.moveTime ? fmt(view.config.moveTime) : 'ไม่จำกัด'} • ขอย้อน{view.config.allowUndo ? 'ได้' : 'ไม่ได้'}
        </div>
        <button className="btn-ghost mt-4 w-full text-sm" onClick={() => c.send({ t: 'bot', level: 2 })}><Bot className="h-4 w-4" />ไม่รอแล้ว เล่นกับบอทแทน</button>
      </div>
      <AnimatePresence>
        {leftSec === 0 && (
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

// ------------------------- เกมในเครื่อง -------------------------
export function LocalPage({ code }: { code: string }) {
  const [c] = useState(() => {
    const doc = loadLocal(code);
    if (!doc) return null;
    const existing = getController(code);
    if (existing) existing.close();
    const nc = new RoomController(code, getProfile());
    registerController(nc);
    nc.startLocal(doc);
    return nc;
  });
  const { view } = useController(c ?? undefined);
  if (!c || !view) return <NotFound code={code} />;
  return <GameView c={c} view={view} />;
}

// ------------------------- ประวัติ / รีเพลย์ -------------------------
export function HistoryPage() {
  const list = useMemo(() => getArchive(), []);
  return (
    <div className="mx-auto max-w-2xl px-4 py-4">
      <button className="btn-ghost mb-3 px-3" onClick={() => nav('')}><ArrowLeft className="h-4 w-4" />หน้าหลัก</button>
      <h1 className="mb-3 text-xl font-bold">ประวัติการแข่งขัน</h1>
      {!list.length && <div className="card p-6 text-center text-slate-400">ยังไม่มีเกมที่เล่นจบ ลองเล่นสักเกมก่อนนะ</div>}
      <div className="space-y-2">
        {list.map((m) => {
          const res = m.result.winner === null ? 'เสมอ' : m.mySeat === null ? `${m.players[m.result.winner].name} ชนะ` : m.result.winner === m.mySeat ? 'ชนะ' : 'แพ้';
          const color = res === 'ชนะ' ? 'text-emerald' : res === 'แพ้' ? 'text-coral' : 'text-amber';
          return (
            <button key={m.id} className="card flex w-full items-center gap-3 p-3 text-left hover:ring-amber/40" onClick={() => nav(`replay/${encodeURIComponent(m.id)}`)}>
              <span className="text-2xl">{m.players[0].avatar}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{metaOf(m.game).name} • {m.players[0].name} vs {m.players[1].name}</span>
                <span className="block text-xs text-slate-400">{new Date(m.date).toLocaleString('th-TH')} • {m.moves.length} ตา • {m.mode === 'online' ? 'ออนไลน์' : m.mode === 'bot' ? 'บอท' : 'จอเดียว'}</span>
              </span>
              <span className={`font-bold ${color}`}>{res}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ReplayPage({ id }: { id: string }) {
  const rec = useMemo(() => getArchive().find((m) => m.id === id), [id]);
  const states = useMemo(() => {
    if (!rec) return null;
    try {
      return replay(rec.game, rec.opts, rec.moves);
    } catch {
      return null;
    }
  }, [rec]);
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(false);
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    if (!auto || !states) return;
    const t = setInterval(() => setI((x) => (x + 1 >= states.length ? (setAuto(false), x) : x + 1)), 800);
    return () => clearInterval(t);
  }, [auto, states]);
  if (!rec || !states) return <NotFound code="รีเพลย์" />;
  const g = GAMES[rec.game];
  return (
    <div className="mx-auto max-w-xl px-3 py-4">
      <button className="btn-ghost mb-3 px-3" onClick={() => nav('history')}><ArrowLeft className="h-4 w-4" />ประวัติ</button>
      <div className="mb-2 text-center">
        <div className="font-semibold">{metaOf(rec.game).name}: {rec.players[0].name} vs {rec.players[1].name}</div>
        <div className="text-xs text-slate-400">{rec.result.reason}</div>
      </div>
      <Board game={rec.game} state={states[i]} moves={[]} lastMove={i ? rec.moves[i - 1] : null} moveNo={i} flipped={rec.mySeat === 1} />
      <div className="mt-2 text-center font-mono text-sm">ตาที่ {i}/{rec.moves.length} {i ? `• ${g.notation(states[i - 1], rec.moves[i - 1])}` : ''}</div>
      <input type="range" min={0} max={rec.moves.length} value={i} onChange={(e) => setI(Number(e.target.value))} className="mt-2 w-full accent-amber" aria-label="เลื่อนตาเดิน" />
      <div className="mt-2 grid grid-cols-5 gap-2">
        <button className="btn-ghost" onClick={() => setI(0)}>⏮</button>
        <button className="btn-ghost" onClick={() => setI(Math.max(0, i - 1))}>◀</button>
        <button className="btn-amber" onClick={() => setAuto(!auto)}>{auto ? '⏸' : '▶︎'}</button>
        <button className="btn-ghost" onClick={() => setI(Math.min(rec.moves.length, i + 1))}>▶</button>
        <button className="btn-ghost" onClick={() => setI(rec.moves.length)}>⏭</button>
      </div>
      <button className="btn-ghost mt-3 w-full" onClick={() => setText(g.record(states[0], rec.moves, rec.opts).text)}>ส่งออกบันทึกเกม ({g.record(states[0], [], rec.opts).format})</button>
      <AnimatePresence>
        {text && (
          <Sheet key="rec" title="บันทึกเกม" onClose={() => setText(null)}>
            <textarea readOnly value={text} className="h-56 w-full rounded-lg bg-black/40 p-2 font-mono text-xs" />
            <button className="btn-amber mt-2 w-full" onClick={() => navigator.clipboard?.writeText(text)}>คัดลอก</button>
          </Sheet>
        )}
      </AnimatePresence>
    </div>
  );
}

export function Fade({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <motion.div key={k} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}>
      {children}
    </motion.div>
  );
}
