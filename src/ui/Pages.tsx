import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { GAMES, metaOf, replay } from '../games';
import { RoomController, loadLocal, olderRoom, pickAutoRoom, watchLobby, type LobbyEntry } from '../net/controller';
import { go as nav } from '../lib/router';
import { getArchive, getProfile } from '../lib/store';
import { Board } from './Board';
import { GameView, Sheet } from './GameView';
import { clearSkips, skipRoom, skipped } from './AutoMatch';
import { RoomFull, RoomLobby } from './RoomLobby';
import { dropController, getController, registerController, rememberRoom, useController } from './useRoom';

function Center({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 p-6 text-center">{children}</div>;
}
const Spinner = () => <span className="h-8 w-8 animate-spin rounded-full border-4 border-amber border-t-transparent" />;

// ------------------------- ห้องออนไลน์ -------------------------
export function RoomPage({ code, broker, auto }: { code: string; broker?: number; auto?: boolean }) {
  const [c] = useState(() => {
    const existing = getController(code);
    if (existing) return existing;
    const nc = new RoomController(code, getProfile());
    registerController(nc);
    void nc.join(broker);
    return nc;
  });
  const { view } = useController(c);
  const seated = !!view?.seats.some((s) => s?.uid === c.me.uid);
  const notFound = !/^\d{6}$/.test(code) || c.conn === 'notfound';
  // จับคู่อัตโนมัติ: เข้าห้องไม่ได้ (ห้องปิด/เต็ม) → ข้ามห้องนี้แล้วหาห้องใหม่ให้เอง
  // host ของห้องปิดแท็บไปแล้ว (ไม่มีใครรับเราเข้าห้อง) → รอ 8 วินาทีแล้วหาห้องใหม่
  const stuck = !!auto && !c.isHost && !seated && (!view || view.status === 'waiting');
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => {
    if (!stuck) return;
    const t = setTimeout(() => setGaveUp(true), 8000);
    return () => clearTimeout(t);
  }, [stuck]);
  const rematch = !!auto && (notFound || (stuck && gaveUp) || (!!view && view.status !== 'waiting' && !seated));
  useEffect(() => {
    if (!rematch) return;
    skipRoom(code);
    dropController(code);
    nav('');
  }, [rematch, code]);
  useEffect(() => {
    if (seated && view?.status !== 'waiting') clearSkips();
  }, [seated, view?.status]);
  // จำห้องนี้ไว้: ปิดแท็บ/เน็ตหลุดแล้วเปิดลิงก์หลักอีกครั้ง จะกลับมาเกมเดิม
  const logLen = c.doc?.log.length ?? 0;
  useEffect(() => {
    if (seated) rememberRoom(code, c.broker);
  }, [seated, code, c.broker, logLen]);
  // กันสองคนเปิดลิงก์พร้อมกันแล้วต่างคนต่างสร้างห้อง: ห้องที่ใหม่กว่ายอมย้ายไปห้องที่เก่ากว่า
  const yieldable = !!view && c.isHost && !!view.config.auto && view.status === 'waiting' && view.seats.filter(Boolean).length === 1;
  useEffect(() => {
    if (!yieldable || !view) return;
    const mine = { code, createdAt: view.config.createdAt } as LobbyEntry;
    let done = false;
    const stop = watchLobby((rooms) => {
      if (done) return;
      const other = pickAutoRoom(rooms.filter((r) => r.code !== code), c.me.uid, skipped());
      if (other && olderRoom(other, mine) < 0) {
        done = true;
        dropController(code);
        nav(`room/${other.code}?b=${c.broker}&auto=1`);
      }
    }, c.broker);
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yieldable, code, c]);

  if (rematch) return <Center><Spinner /><div>กำลังหาห้องใหม่…</div></Center>;
  if (notFound) return <NotFound code={code} />;
  if (!view)
    return (
      <Center>
        <Spinner />
        <div>กำลังเข้าห้อง {code}…</div>
        <button className="btn-ghost" onClick={() => nav('menu')}>ยกเลิก</button>
      </Center>
    );
  if (view.status === 'waiting') {
    if (c.isHost || seated) return <RoomLobby c={c} />;
    return (
      <Center>
        <Spinner />
        <div>กำลังเข้าห้องของ {view.seats.find(Boolean)?.name ?? ''}…</div>
        <button className="btn-ghost" onClick={() => nav('menu')}>ยกเลิก</button>
      </Center>
    );
  }
  // ห้องรับได้ 2 คน: คนที่ไม่มีที่นั่งเห็น "ห้องเต็ม"
  if (!seated) return <RoomFull code={code} />;
  if (view.status === 'choosing') return <RoomLobby c={c} />;
  return <GameView c={c} view={view} />;
}

function NotFound({ code }: { code: string }) {
  return (
    <Center>
      <div className="text-5xl">🔍</div>
      <div className="text-lg font-semibold">ไม่พบห้อง {code}</div>
      <p className="max-w-sm text-sm text-slate-400">ห้องอาจถูกปิดไปแล้ว รหัสไม่ถูกต้อง หรืออินเทอร์เน็ตมีปัญหา ลองตรวจรหัสอีกครั้ง</p>
      <button className="btn-amber" onClick={() => { dropController(code); nav('menu'); }}>กลับหน้าหลัก</button>
    </Center>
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
      <button className="btn-ghost mb-3 px-3" onClick={() => nav('menu')}><ArrowLeft className="h-4 w-4" />หน้าหลัก</button>
      <h1 className="mb-3 text-xl font-bold">ประวัติการแข่งขัน</h1>
      {!list.length && <div className="card p-6 text-center text-slate-400">ยังไม่มีเกมที่เล่นจบ ลองเล่นสักเกมก่อนนะ</div>}
      <div className="space-y-2">
        {list.map((m) => {
          const res = m.result.winner === null ? 'เสมอ' : m.mySeat === null ? `${m.players[m.result.winner].name} ชนะ` : m.result.winner === m.mySeat ? 'ชนะ' : 'แพ้';
          const color = res === 'ชนะ' ? 'text-emerald-700' : res === 'แพ้' ? 'text-red-600' : 'text-amber-700';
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
            <textarea readOnly value={text} className="h-56 w-full rounded-lg bg-slate-900/[0.05] p-2 font-mono text-xs" />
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
