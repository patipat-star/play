import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Download, Flag, Handshake, MessageCircle, RotateCcw, Send, Settings2, SkipForward, Volume2, VolumeX, Wifi, WifiOff } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { GAMES, metaOf } from '../games';
import { score } from '../games/go';
import type { GoState } from '../games/go';
import type { Player } from '../games/types';
import type { RoomController } from '../net/controller';
import { remainingMs, seatOf, type PlayerInfo, type RoomView } from '../net/room';
import { go as nav } from '../lib/router';
import { play } from '../lib/sound';
import { saveMatch, updateProfile, useProfile } from '../lib/store';
import { Board } from './Board';
import { useAuthority, useNow } from './useRoom';

const EMOTES = ['👋 สวัสดี', '👍 เยี่ยม', '😮 ว้าว', '😅 พลาดไป', '🔥 สุดยอด', '⏰ เร็วหน่อย', '🤝 ขอบคุณ', '🎉 GG'];

export function GameView({ c, view }: { c: RoomController; view: RoomView }) {
  const profile = useProfile();
  const g = GAMES[view.config.game];
  const meta = metaOf(view.config.game);
  const local = view.config.mode === 'local';
  const vsBot = view.seats.some((s) => s?.bot);
  const hotseat = local && !vsBot;
  const mySeat = local ? (vsBot ? (view.seats[0]?.bot ? 1 : 0) : null) : seatOf(view, c.me.uid);
  const turn = g.turn(view.state) as Player;
  const myTurn = view.status === 'playing' && (hotseat || mySeat === turn);
  const flipped = mySeat === 1;
  const now = useNow(200);
  const [showChat, setShowChat] = useState(false);
  const [confirm, setConfirm] = useState<null | 'resign' | 'draw'>(null);
  const [replayAt, setReplayAt] = useState<number | null>(null);
  const [record, setRecord] = useState<string | null>(null);
  useAuthority(c, view);

  const legal = useMemo(() => (myTurn && replayAt === null ? g.legalMoves(view.state) : []), [myTurn, view.state, g, replayAt]);
  const actorUid = hotseat ? view.seats[turn]!.uid : c.me.uid;

  // ---------- เสียงและการสั่น ----------
  const prevCount = useRef(view.moves.length);
  const prevStatus = useRef(view.status);
  const prevChat = useRef(view.chat.length);
  useEffect(() => {
    if (view.moves.length > prevCount.current) {
      const before = view.states[view.states.length - 2];
      const m = view.moves[view.moves.length - 1];
      const cap = before ? g.captures(before, m).length > 0 : false;
      if (g.checkSquare?.(view.state) != null) play('check');
      else play(cap ? 'capture' : 'place');
    }
    prevCount.current = view.moves.length;
    if (prevStatus.current !== 'over' && view.status === 'over' && view.result) {
      const won = mySeat !== null && view.result.winner === mySeat;
      play(view.result.winner === null || hotseat ? 'win' : won ? 'win' : 'lose');
    }
    prevStatus.current = view.status;
    if (view.chat.length > prevChat.current && view.chat[view.chat.length - 1].uid !== c.me.uid) play('chat');
    prevChat.current = view.chat.length;
  }, [view, g, mySeat, hotseat, c.me.uid]);

  // ---------- บันทึกประวัติเมื่อจบเกม ----------
  useEffect(() => {
    for (const r of view.finishedRounds) {
      saveMatch({
        id: `${view.config.code}-${view.config.createdAt}-${r.round}`,
        game: r.game,
        opts: r.opts,
        date: Date.now(),
        mode: local ? (vsBot ? 'bot' : 'local') : 'online',
        players: r.seats,
        mySeat: local ? (vsBot ? (r.seats[0].bot ? 1 : 0) : null) : r.seats[0].uid === c.me.uid ? 0 : r.seats[1].uid === c.me.uid ? 1 : null,
        moves: r.moves,
        result: r.result,
      });
    }
  }, [view.finishedRounds.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- เตือนใกล้หมดเวลา ----------
  const left = remainingMs(view, c.now());
  const warned = useRef('');
  useEffect(() => {
    if (left !== null && left < 10_000 && myTurn) {
      const tag = `${view.moves.length}:${Math.ceil(left / 1000)}`;
      if (warned.current !== tag && Math.ceil(left / 1000) <= 5) {
        warned.current = tag;
        play('warn');
      }
    }
  }, [now, left, myTurn, view.moves.length]);

  const send = (a: Parameters<RoomController['send']>[0]) => c.send(a);
  const onMove = (m: unknown) => send({ t: 'move', uid: actorUid, key: g.moveKey(m) });
  const passMove = legal.find((m) => g.movePath(m).length === 0);

  const shownIdx = replayAt ?? view.states.length - 1;
  const shownState = view.states[shownIdx];
  const shownLast = shownIdx > 0 ? view.moves[shownIdx - 1] : null;
  const goTerritory = view.config.game === 'go' && view.status === 'over' && replayAt === null ? score(view.state as GoState).terr.owner : null;
  const info = g.info?.(shownState) ?? null;

  const notation = useMemo(() => view.moves.map((m, i) => g.notation(view.states[i], m)), [view.moves, view.states, g]);
  const opp = (s: Player) => (s === 0 ? 1 : 0) as Player;
  const top: Player = flipped ? 0 : 1;
  const bottom: Player = opp(top);
  const offline = (p: PlayerInfo | null) => !local && p && !p.bot && p.uid !== c.me.uid && c.peerOnline[p.uid] === false;

  const canUndo = view.status !== 'waiting' && view.moves.length > 0 && (local || (view.config.allowUndo && view.pendingUndo === null && mySeat !== null));

  const PlayerBar = ({ seat }: { seat: Player }) => {
    const p = view.seats[seat];
    const active = view.status === 'playing' && turn === seat;
    const gt = view.config.gameTime;
    // เวลาเกมต่อคน: ฝ่ายที่ถึงตานับถอยหลัง อีกฝ่ายแสดงเวลาที่เหลือค้างไว้
    const secs = active && left !== null ? Math.ceil(left / 1000) : gt && view.status === 'playing' ? Math.ceil(view.bank[seat] / 1000) : null;
    const clock = gt ? fmt(secs ?? gt) : view.config.moveTime ? (secs !== null ? fmt(secs) : fmt(view.config.moveTime)) : active ? 'ตาเดิน' : '∞';
    return (
      <div className={`flex items-center gap-3 rounded-xl px-3 py-2 transition ${active ? 'bg-amber/15 ring-1 ring-amber/60' : 'bg-slate-900/[0.04]'}`}>
        <div className="relative text-2xl leading-none">
          {p?.avatar ?? '⌛'}
          {offline(p) && <span className="absolute -bottom-1 -right-1 h-3 w-3 rounded-full bg-coral ring-2 ring-white" title="ออฟไลน์" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">
            {p?.name ?? 'รอผู้เล่น…'} {mySeat === seat && !hotseat && <span className="text-xs font-normal text-amber-700">(คุณ)</span>}
          </div>
          <div className="text-xs text-slate-400">
            {meta.sides[seat]}
            {offline(p) && <span className="text-red-600"> • หลุดการเชื่อมต่อ</span>}
          </div>
        </div>
        <div className={`rounded-lg px-2 py-1 font-mono text-sm tabular-nums ${active && secs !== null && secs <= 10 ? 'bg-coral text-white' : active ? 'bg-amber text-slate-900' : 'bg-slate-900/[0.05] text-slate-400'}`}>
          {clock}
        </div>
      </div>
    );
  };

  const statusText = (() => {
    if (view.status === 'waiting') return 'รอผู้เล่นอีกฝ่าย…';
    if (view.status === 'over' && view.result) {
      const w = view.result.winner;
      return `${w === null ? 'เสมอ' : `${view.seats[w]?.name} ชนะ`} — ${view.result.reason ?? ''}`;
    }
    const oppP = mySeat !== null ? view.seats[opp(mySeat)] : null;
    if (oppP && offline(oppP)) return `${oppP.name} หลุดการเชื่อมต่อ กำลังรอกลับมาเล่นต่อ (เก็บที่นั่งไว้ให้)`;
    if (hotseat) return `ตาของ${meta.sides[turn]}`;
    return myTurn ? 'ตาของคุณ' : `รอ ${view.seats[turn]?.name ?? ''} เดิน…`;
  })();

  const exportRecord = () => setRecord(g.record(view.initial, view.moves, view.config.opts).text);

  const MoveList = (
    <div className="card flex min-h-0 flex-col p-3">
      <div className="mb-2 flex items-center justify-between text-sm font-semibold">
        <span>ประวัติการเดิน</span>
        <button className="text-xs text-amber-700 hover:underline" onClick={exportRecord}>
          <Download className="mr-1 inline h-3 w-3" />บันทึกเกม
        </button>
      </div>
      <div className="no-scrollbar max-h-40 flex-1 overflow-y-auto font-mono text-xs lg:max-h-none">
        <div className="grid grid-cols-[2.2rem_1fr_1fr] gap-x-2 gap-y-0.5">
          {notation.map((n, i) =>
            i % 2 === 0 ? (
              <div key={i} className="contents">
                <span className="text-slate-500">{i / 2 + 1}.</span>
                <button className={`truncate rounded px-1 text-left hover:bg-slate-900/[0.07] ${shownIdx === i + 1 ? 'bg-amber/30' : ''}`} onClick={() => setReplayAt(i + 1 === view.states.length - 1 ? null : i + 1)}>{n}</button>
                {notation[i + 1] ? (
                  <button className={`truncate rounded px-1 text-left hover:bg-slate-900/[0.07] ${shownIdx === i + 2 ? 'bg-amber/30' : ''}`} onClick={() => setReplayAt(i + 2 === view.states.length - 1 ? null : i + 2)}>{notation[i + 1]}</button>
                ) : <span />}
              </div>
            ) : null,
          )}
        </div>
        {!notation.length && <div className="text-slate-500">ยังไม่มีการเดิน</div>}
      </div>
      {view.moves.length > 0 && (
        <div className="mt-2 flex items-center gap-1">
          <button className="btn-ghost flex-1 px-2 py-1 text-xs" onClick={() => setReplayAt(0)}>⏮</button>
          <button className="btn-ghost flex-1 px-2 py-1 text-xs" onClick={() => setReplayAt(Math.max(0, shownIdx - 1))}>◀</button>
          <button className="btn-ghost flex-1 px-2 py-1 text-xs" onClick={() => setReplayAt(shownIdx + 1 >= view.states.length - 1 ? null : shownIdx + 1)}>▶</button>
          <button className="btn-ghost flex-1 px-2 py-1 text-xs" onClick={() => setReplayAt(null)}>⏭</button>
        </div>
      )}
    </div>
  );

  const Chat = (
    <div className="card flex min-h-0 flex-col p-3">
      <div className="mb-2 text-sm font-semibold">แชท</div>
      <ChatBox view={view} me={c.me.uid} onSend={(text) => send({ t: 'chat', uid: c.me.uid, text })} disabled={local} />
    </div>
  );

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-[1400px] flex-col px-0 pb-24 sm:px-4 lg:pb-6">
      {/* แถบบน */}
      <header className="flex items-center gap-2 px-3 py-2 sm:px-0">
        <button className="btn-ghost px-3 py-2" onClick={() => nav('menu')} aria-label="กลับหน้าหลัก">
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{meta.name}{view.config.game === 'go' ? ` ${view.config.opts?.size}×${view.config.opts?.size}` : ''}</div>
          <div className="text-xs text-slate-400">
            {local ? (vsBot ? 'เล่นกับบอท' : 'เล่น 2 คนจอเดียว') : `ห้อง ${view.config.code}`}
            {view.round > 1 && ` • เกมที่ ${view.round}`}
          </div>
        </div>
        {!local && (
          <span className={`flex items-center gap-1 rounded-full px-2 py-1 text-xs ${c.conn === 'online' ? 'bg-emerald/15 text-emerald-700' : 'bg-coral/15 text-red-600'}`}>
            {c.conn === 'online' ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            {c.conn === 'online' ? 'ออนไลน์' : 'กำลังเชื่อมต่อใหม่…'}
          </span>
        )}
        <button className="btn-ghost px-3 py-2" onClick={() => updateProfile({ sound: !profile.sound, vibrate: !profile.sound })} aria-label={profile.sound ? 'ปิดเสียง' : 'เปิดเสียง'}>
          {profile.sound ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
        </button>
      </header>

      <div className="grid flex-1 gap-4 lg:grid-cols-[20%_minmax(0,55%)_25%]">
        {/* ซ้าย: ข้อมูลห้อง (desktop) */}
        <aside className="hidden flex-col gap-3 lg:flex">
          <div className="card space-y-2 p-3">
            {PlayerBar({ seat: top })}
            {PlayerBar({ seat: bottom })}
          </div>
          <div className="card space-y-1 p-3 text-sm text-slate-300">
            <div className="mb-1 flex items-center gap-2 font-semibold text-slate-100"><Settings2 className="h-4 w-4" />การตั้งค่า</div>
            {view.config.gameTime ? <div>เวลาเกม: {view.config.gameTime / 60} นาที ต่อคน</div> : <div>เวลาต่อตา: {view.config.moveTime ? fmt(view.config.moveTime) : 'ไม่จำกัด'}</div>}
            <div>ขอเดินย้อน: {local ? 'ได้ทันที (ฝึกซ้อม)' : view.config.allowUndo ? 'อนุญาต' : 'ไม่อนุญาต'}</div>
            {info && <div className="text-amber-700">{info}</div>}
          </div>
          {Actions()}
        </aside>

        {/* กลาง: กระดาน */}
        <main className="flex flex-col gap-2">
          <div className="px-2 lg:hidden">{PlayerBar({ seat: top })}</div>
          <div className={`rounded-lg px-3 py-1.5 text-center text-sm font-medium ${view.status === 'over' ? 'bg-amber font-bold text-slate-900' : myTurn ? 'bg-emerald font-bold text-[#06301b]' : 'bg-slate-900/[0.07] text-white'}`}>
            {replayAt !== null ? `กำลังดูย้อนหลัง ตาที่ ${replayAt}/${view.moves.length} — แตะ ⏭ เพื่อกลับ` : statusText}
          </div>
          <div
            className="mx-auto w-full max-w-[min(100vw,calc((100dvh-250px)*var(--ar)),760px)] lg:max-w-[min(100%,calc((100dvh-170px)*var(--ar)))]"
            style={{ '--ar': (() => { const l = g.layout(view.state); return l.width / l.height; })() } as React.CSSProperties}
          >
            <Board
              game={view.config.game}
              state={shownState}
              flipped={flipped}
              moves={legal}
              onMove={onMove}
              lastMove={shownLast}
              moveNo={shownIdx}
              territory={goTerritory}
            />
          </div>
          {info && <div className="text-center text-xs text-amber-700 lg:hidden">{info}</div>}
          <div className="px-2 lg:hidden">{PlayerBar({ seat: bottom })}</div>
          {passMove && (
            <button className="btn-amber mx-auto" onClick={() => onMove(passMove)}>
              <SkipForward className="h-4 w-4" />ผ่านตา
            </button>
          )}
          {PendingPrompts()}
        </main>

        {/* ขวา: ประวัติ + แชท (desktop) */}
        <aside className="hidden min-h-0 flex-col gap-3 lg:flex">
          {MoveList}
          {!local && Chat}
        </aside>
        <div className="space-y-3 px-2 lg:hidden">{MoveList}</div>
      </div>

      {/* แถบปุ่มล่าง (มือถือ) */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-900/10 bg-ink/95 px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-2 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-lg justify-around">
          <BarBtn icon={<RotateCcw className="h-5 w-5" />} label={local ? 'ย้อน' : 'ขอย้อน'} disabled={!canUndo || view.status === 'over' && !local} onClick={undo} />
          <BarBtn icon={<Handshake className="h-5 w-5" />} label="ขอเสมอ" disabled={view.status !== 'playing' || (local && !vsBot && false)} onClick={() => setConfirm('draw')} />
          <BarBtn icon={<Flag className="h-5 w-5" />} label="ยอมแพ้" disabled={view.status !== 'playing'} onClick={() => setConfirm('resign')} />
          {!local && <BarBtn icon={<MessageCircle className="h-5 w-5" />} label="แชท" badge={view.chat.length} onClick={() => setShowChat(true)} />}
        </div>
      </nav>

      {/* หน้าต่างย่อย */}
      <AnimatePresence>
        {showChat && (
          <Sheet onClose={() => setShowChat(false)} title="แชทและสติกเกอร์">
            <ChatBox view={view} me={c.me.uid} onSend={(text) => send({ t: 'chat', uid: c.me.uid, text })} />
          </Sheet>
        )}
        {confirm && (
          <Sheet onClose={() => setConfirm(null)} title={confirm === 'resign' ? 'ยืนยันยอมแพ้?' : 'ขอเสมอ?'}>
            <p className="mb-4 text-sm text-slate-300">
              {confirm === 'resign' ? 'เกมจะจบทันทีและนับว่าคุณแพ้' : local || vsBot ? 'เกมจะจบด้วยผลเสมอ' : 'ระบบจะส่งคำขอให้คู่แข่งตัดสินใจ'}
            </p>
            <div className="flex gap-2">
              <button className="btn-ghost flex-1" onClick={() => setConfirm(null)}>ยกเลิก</button>
              <button
                className={confirm === 'resign' ? 'btn flex-1 bg-coral text-white' : 'btn-amber flex-1'}
                onClick={() => {
                  send({ t: confirm === 'resign' ? 'resign' : 'draw-offer', uid: actorUid });
                  setConfirm(null);
                }}
              >
                ยืนยัน
              </button>
            </div>
          </Sheet>
        )}
        {record && (
          <Sheet onClose={() => setRecord(null)} title="บันทึกเกม (คัดลอกได้)">
            <textarea readOnly className="h-56 w-full rounded-lg bg-slate-900/[0.05] p-2 font-mono text-xs" value={record} />
            <button className="btn-amber mt-2 w-full" onClick={() => navigator.clipboard?.writeText(record)}>คัดลอก</button>
          </Sheet>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {view.status === 'over' && view.result && replayAt === null && GameOverCard()}
      </AnimatePresence>
    </div>
  );

  function undo() {
    if (local) send({ t: 'undo-now', uid: actorUid });
    else send({ t: 'undo-req', uid: c.me.uid });
  }

  function Actions() {
    return (
      <div className="card grid grid-cols-2 gap-2 p-3">
        <button className="btn-ghost text-sm" disabled={!canUndo || (view.status === 'over' && !local)} onClick={undo}><RotateCcw className="h-4 w-4" />{local ? 'ย้อน' : 'ขอย้อน'}</button>
        <button className="btn-ghost text-sm" disabled={view.status !== 'playing'} onClick={() => setConfirm('draw')}><Handshake className="h-4 w-4" />ขอเสมอ</button>
        <button className="btn-ghost col-span-2 text-sm text-red-600" disabled={view.status !== 'playing'} onClick={() => setConfirm('resign')}><Flag className="h-4 w-4" />ยอมแพ้</button>
      </div>
    );
  }

  function PendingPrompts() {
    const ask = (text: string, yes: () => void, no: () => void) => (
      <motion.div initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="card mx-2 flex flex-wrap items-center gap-2 p-3 ring-1 ring-amber/50">
        <span className="flex-1 text-sm">{text}</span>
        <button className="btn-ghost px-3 py-1.5 text-sm" onClick={no}>ไม่</button>
        <button className="btn-amber px-3 py-1.5 text-sm" onClick={yes}>ตกลง</button>
      </motion.div>
    );
    const items: React.ReactNode[] = [];
    if (!local && view.pendingUndo !== null) {
      if (view.pendingUndo === mySeat) items.push(<div key="u" className="text-center text-sm text-slate-400">ส่งคำขอเดินย้อนแล้ว รอคู่แข่งตอบ…</div>);
      else if (mySeat !== null) items.push(<div key="u">{ask(`${view.seats[view.pendingUndo]?.name} ขอเดินย้อน`, () => send({ t: 'undo-ok', uid: c.me.uid }), () => send({ t: 'undo-no', uid: c.me.uid }))}</div>);
    }
    if (!local && view.pendingDraw !== null) {
      if (view.pendingDraw === mySeat) items.push(<div key="d" className="text-center text-sm text-slate-400">ส่งคำขอเสมอแล้ว รอคู่แข่งตอบ…</div>);
      else if (mySeat !== null) items.push(<div key="d">{ask(`${view.seats[view.pendingDraw]?.name} ขอเสมอ`, () => send({ t: 'draw-ok', uid: c.me.uid }), () => send({ t: 'draw-no', uid: c.me.uid }))}</div>);
    }
    if (view.notice && now - view.notice.at - c.offset < 6000) items.push(<div key="n" className="text-center text-sm text-red-600">{view.notice.text}</div>);
    return <>{items}</>;
  }

  function GameOverCard() {
    const r = view.result!;
    const won = mySeat !== null && r.winner === mySeat;
    const title = r.winner === null ? 'เสมอ 🤝' : hotseat ? `${meta.sides[r.winner]} ชนะ! 🏆` : won ? 'คุณชนะ! 🏆' : 'คุณแพ้ 😢';
    const iAsked = mySeat !== null && view.rematch.includes(mySeat);
    return (
      <motion.div key="over" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-x-0 bottom-20 z-40 flex justify-center px-3 lg:bottom-8">
        <motion.div initial={{ y: 40, scale: 0.95 }} animate={{ y: 0, scale: 1 }} className="card w-full max-w-sm p-5 text-center ring-1 ring-amber/40">
          <div className="text-2xl font-bold">{title}</div>
          <div className="mt-1 text-sm text-slate-300">{r.reason}</div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button className="btn-ghost" onClick={() => setReplayAt(0)}>ดูรีเพลย์</button>
            <button className="btn-amber" disabled={iAsked && !local} onClick={() => send({ t: 'rematch', uid: hotseat ? view.seats[0]!.uid : c.me.uid })}>
              {iAsked && !local ? 'รอคู่แข่ง…' : 'เล่นอีกรอบ'}
            </button>
            {local && <button className="btn-ghost col-span-2" onClick={undo}>ย้อนตาสุดท้าย</button>}
            {!local && mySeat !== null && <button className="btn-emerald col-span-2" onClick={() => send({ t: 'menu', uid: c.me.uid })}>เปลี่ยนเกม (กลับไปเลือกเกมในห้อง)</button>}
            <button className="btn-ghost col-span-2" onClick={() => nav('menu')}>กลับหน้าหลัก</button>
          </div>
        </motion.div>
      </motion.div>
    );
  }
}

export function ChatBox({ view, me, onSend, disabled }: { view: RoomView; me: string; onSend: (t: string) => void; disabled?: boolean }) {
  const [text, setText] = useState('');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.scrollTo({ top: 1e6 });
  }, [view.chat.length]);
  if (disabled) return null;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={box} className="no-scrollbar mb-2 max-h-56 min-h-[6rem] flex-1 space-y-1 overflow-y-auto text-sm">
        {view.chat.map((m, i) => (
          <div key={i} className={`flex ${m.uid === me ? 'justify-end' : ''}`}>
            <span className={`max-w-[85%] break-words rounded-xl px-2.5 py-1 ${m.uid === me ? 'bg-amber/25' : 'bg-slate-900/[0.07]'}`}>
              {m.uid !== me && <b className="mr-1 text-xs text-slate-400">{m.name}</b>}
              {m.text}
            </span>
          </div>
        ))}
        {!view.chat.length && <div className="text-slate-500">ส่งสติกเกอร์ทักทายคู่แข่งได้เลย</div>}
      </div>
      <div className="mb-2 flex flex-wrap gap-1">
        {EMOTES.map((e) => (
          <button key={e} className="rounded-full bg-slate-900/[0.07] px-2 py-1 text-xs hover:bg-slate-900/[0.11]" onClick={() => onSend(e)}>{e}</button>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const t = text.trim();
          if (t) onSend(t.slice(0, 140));
          setText('');
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={140} placeholder="พิมพ์ข้อความ…" className="min-w-0 flex-1 rounded-xl bg-slate-900/[0.05] px-3 py-2 text-base ring-1 ring-slate-900/10 focus:outline-none focus:ring-amber sm:text-sm" />
        <button className="btn-amber px-3" aria-label="ส่ง"><Send className="h-4 w-4" /></button>
      </form>
    </div>
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div
        className="card max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-b-none p-4 sm:rounded-2xl"
        initial={{ y: 60 }}
        animate={{ y: 0 }}
        exit={{ y: 60 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button className="rounded-lg px-2 py-1 text-slate-400 hover:bg-slate-900/[0.07]" onClick={onClose} aria-label="ปิด">✕</button>
        </div>
        {children}
      </motion.div>
    </motion.div>
  );
}

function BarBtn({ icon, label, onClick, disabled, badge }: { icon: React.ReactNode; label: string; onClick: () => void; disabled?: boolean; badge?: number }) {
  return (
    <button className="relative flex min-w-[64px] flex-col items-center gap-0.5 rounded-xl px-2 py-1.5 text-xs text-slate-300 active:bg-slate-900/[0.07] disabled:opacity-35" disabled={disabled} onClick={onClick}>
      {icon}
      {label}
      {!!badge && <span className="absolute right-2 top-0 rounded-full bg-amber px-1 text-[10px] font-bold text-slate-900">{badge}</span>}
    </button>
  );
}

export const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
