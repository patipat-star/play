import { AnimatePresence, motion } from 'framer-motion';
import { BookOpen, Bot, Download, History, LogIn, Settings2, Smartphone, Users, Wifi } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { GAME_META, GAMES, metaOf } from '../games';
import type { GameId } from '../games/types';
import { RoomController, saveLocal, watchLobby, type LobbyEntry } from '../net/controller';
import { newRoomCode, uidGen, type RoomConfig, type RoomDoc } from '../net/room';
import { go as nav } from '../lib/router';
import { AVATARS, getStats, updateProfile, useProfile } from '../lib/store';
import { Board } from './Board';
import { Sheet } from './GameView';
import { RulesSheet } from './RulesSheet';
import { registerController } from './useRoom';

type Mode = 'bot' | 'online' | 'local';
interface Setup {
  game: GameId;
  mode: Mode;
  size: 9 | 13 | 19;
  level: 1 | 2 | 3;
  moveTime: number;
  waitTime: number;
  allowUndo: boolean;
  isPublic: boolean;
  side: 'random' | 0 | 1;
}
const DEFAULTS: Omit<Setup, 'game' | 'mode'> = { size: 9, level: 2, moveTime: 60, waitTime: 180, allowUndo: true, isPublic: true, side: 'random' };

export function Lobby() {
  const profile = useProfile();
  const [setup, setSetup] = useState<Setup | null>(null);
  const [rules, setRules] = useState<GameId | null>(null);
  const [editProfile, setEditProfile] = useState(false);
  const [code, setCode] = useState('');
  const [rooms, setRooms] = useState<LobbyEntry[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const install = useInstallPrompt();

  useEffect(() => watchLobby(setRooms), []);

  const start = async (s: Setup) => {
    setSetup(null);
    setError(null);
    const hostSeat = s.side === 'random' ? (Math.random() < 0.5 ? 0 : 1) : s.side;
    const config: RoomConfig = {
      code: newRoomCode(),
      game: s.game,
      opts: s.game === 'go' ? { size: s.size } : undefined,
      moveTime: s.mode === 'online' ? s.moveTime : 0,
      waitTime: s.waitTime,
      allowUndo: s.allowUndo,
      public: s.isPublic,
      mode: s.mode === 'online' ? 'online' : 'local',
      hostSeat: s.mode === 'bot' ? (s.side === 'random' ? 0 : s.side) : hostSeat,
      createdAt: Date.now(),
      pick: s.mode === 'online',
    };
    if (s.mode !== 'online') {
      const doc: RoomDoc = { config, host: profile, log: [] };
      if (s.mode === 'bot') doc.log.push({ t: 'bot', level: s.level, id: uidGen(), at: Date.now() });
      else doc.log.push({ t: 'join', uid: profile.uid + ':2', name: 'เพื่อน', avatar: '🙂', id: uidGen(), at: Date.now() });
      saveLocal(doc);
      nav(`local/${config.code}`);
      return;
    }
    setBusy('กำลังสร้างห้อง…');
    const c = new RoomController(config.code, profile);
    registerController(c);
    for (let b = 0; b < 3; b++) {
      try {
        await c.create(config, b);
        setBusy(null);
        nav(`room/${config.code}?b=${b}`);
        return;
      } catch {
        /* ลองเซิร์ฟเวอร์ถัดไป */
      }
    }
    setBusy(null);
    setError('เชื่อมต่อเซิร์ฟเวอร์ออนไลน์ไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่ (เล่นกับบอทได้ตามปกติ)');
  };

  const quick = (game: GameId, mode: Mode) => start({ game, mode, ...DEFAULTS });
  const stats = useMemo(() => getStats(), []);

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16">
      {import.meta.env.VITE_PREVIEW && (
        <div className="mt-3 rounded-xl bg-amber/10 px-3 py-2 text-sm text-amber-700 ring-1 ring-amber/30">
          หน้านี้เป็นตัวอย่างดีไซน์กระดาน 3 มิติ กด "เล่นกับบอท" หรือ "2 คนจอเดียว" ที่เกมไหนก็ได้เพื่อลอง ส่วนห้องออนไลน์ใช้ได้บนเว็บจริงเท่านั้น
        </div>
      )}
      <header className="flex items-center gap-3 py-4">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber text-xl shadow-lg shadow-amber/30">♟</div>
        <div className="min-w-0 flex-1">
          <div className="whitespace-nowrap text-lg font-bold leading-tight">บอร์ดเกมฮับ</div>
          <div className="hidden text-xs text-slate-400 sm:block">7 เกมกระดาน • เล่นได้ทันที ไม่ต้องสมัคร</div>
        </div>
        <button className="btn-ghost hidden px-3 sm:inline-flex" onClick={() => nav('history')}><History className="h-4 w-4" />ประวัติ</button>
        <button className="flex items-center gap-2 rounded-full bg-slate-900/[0.04] py-1 pl-1 pr-3 ring-1 ring-slate-900/10 hover:bg-slate-900/[0.07]" onClick={() => setEditProfile(true)}>
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-surface text-xl">{profile.avatar}</span>
          <span className="max-w-[8rem] truncate text-sm">{profile.name}</span>
        </button>
      </header>

      <section className="card mb-6 overflow-hidden p-5 sm:p-6">
        <div className="grid grid-cols-1 items-center gap-5 md:grid-cols-[1.3fr_1fr]">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold leading-snug sm:text-3xl">
              เลือกเกม แล้ว<span className="text-amber-700">เล่นได้เลย</span>
            </h1>
            <p className="mt-2 text-sm text-slate-300">สร้างห้อง ส่งลิงก์ให้เพื่อน เพื่อนกดแล้วเข้าห้องได้ทันที (ห้องละ 2 คน) แล้วค่อยเลือกเกมเล่นด้วยกัน</p>
            <button className="btn-amber mt-4 w-full py-3.5 text-base sm:w-auto sm:px-8" onClick={() => start({ game: 'checkers', mode: 'online', ...DEFAULTS })}>
              <Users className="h-5 w-5" />สร้างห้อง แล้วส่งลิงก์ให้เพื่อน
            </button>
            {install && (
              <button className="btn-ghost mt-3 text-sm" onClick={install}><Download className="h-4 w-4" />ติดตั้งเป็นแอปบนหน้าจอโฮม</button>
            )}
          </div>
          <form
            className="min-w-0 rounded-2xl bg-raised p-4 ring-1 ring-slate-900/[0.06]"
            onSubmit={(e) => {
              e.preventDefault();
              if (/^\d{6}$/.test(code)) nav(`room/${code}`);
            }}
          >
            <label className="mb-2 block text-sm font-semibold" htmlFor="code">มีรหัสห้องจากเพื่อน?</label>
            <div className="flex gap-2">
              <input
                id="code"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="รหัส 6 หลัก"
                className="min-w-0 flex-1 rounded-xl px-3 py-2.5 text-center font-mono text-lg tracking-[0.15em] placeholder:font-sans placeholder:text-base placeholder:tracking-normal sm:tracking-[0.3em] bg-white ring-1 ring-slate-900/10 focus:outline-none focus:ring-amber"
              />
              <button className="btn-amber shrink-0 px-3" disabled={code.length !== 6}><LogIn className="h-4 w-4" />เข้าห้อง</button>
            </div>
            <div className="mt-3 text-xs text-slate-400">สถิติของคุณ: ชนะ {stats.w} • แพ้ {stats.l} • เสมอ {stats.d}</div>
          </form>
        </div>
      </section>

      {error && <div className="mb-4 rounded-xl bg-coral/15 p-3 text-sm text-red-600 ring-1 ring-coral/30">{error}</div>}

      {rooms.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 flex items-center gap-2 font-semibold"><Wifi className="h-4 w-4 text-emerald-700" />ห้องที่เปิดรออยู่</h2>
          <div className="no-scrollbar flex gap-3 overflow-x-auto pb-1">
            {rooms.map((r) => (
              <button key={r.code} onClick={() => nav(`room/${r.code}?b=${r.broker}`)} className="card flex min-w-[220px] items-center gap-3 p-3 text-left hover:ring-amber/50">
                <span className="text-2xl">{r.hostAvatar}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{r.game ? `${metaOf(r.game as GameId)?.name ?? r.game}${r.opts?.size ? ` ${r.opts.size}×${r.opts.size}` : ''}` : 'ห้องว่าง • เลือกเกมในห้อง'}</span>
                  <span className="block truncate text-xs text-slate-400">{r.hostName} • ห้อง {r.code}</span>
                </span>
                <span className="rounded-lg bg-emerald px-2 py-1 text-xs font-bold text-slate-900">เข้าเล่น</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {GAME_META.map((m, idx) => (
          <motion.article
            key={m.id}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.04 }}
            className="card flex flex-col overflow-hidden"
          >
            <button className="relative bg-gradient-to-b from-raised to-surface p-4" onClick={() => setRules(m.id)} aria-label={`กติกา ${m.name}`}>
              <div className="pointer-events-none mx-auto w-[62%]">
                <Board game={m.id} state={preview(m.id)} moves={[]} compact />
              </div>
              <span className="absolute left-3 top-3 rounded-full bg-amber/90 px-2 py-0.5 text-[11px] font-bold text-slate-900">{m.tag}</span>
            </button>
            <div className="flex flex-1 flex-col p-4">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-lg font-bold">{m.name}</h3>
                <span className="text-xs text-slate-400">{m.en}</span>
              </div>
              <p className="mt-1 flex-1 text-sm text-slate-300">{m.blurb}</p>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <button className="btn-amber flex-col gap-1 px-1 py-2 text-xs" onClick={() => quick(m.id, 'bot')}><Bot className="h-5 w-5" />เล่นกับบอท</button>
                <button className="btn-emerald flex-col gap-1 px-1 py-2 text-xs" onClick={() => quick(m.id, 'online')}><Users className="h-5 w-5" />ชวนเพื่อน</button>
                <button className="btn-ghost flex-col gap-1 px-1 py-2 text-xs" onClick={() => quick(m.id, 'local')}><Smartphone className="h-5 w-5" />2 คนจอเดียว</button>
              </div>
              <div className="mt-2 flex gap-2">
                <button className="btn-ghost flex-1 py-2 text-xs" onClick={() => setRules(m.id)}><BookOpen className="h-4 w-4" />กติกาและวิธีเล่น</button>
                <button className="btn-ghost flex-1 py-2 text-xs" onClick={() => setSetup({ game: m.id, mode: 'online', ...DEFAULTS })}><Settings2 className="h-4 w-4" />ตั้งค่าก่อนเล่น</button>
              </div>
            </div>
          </motion.article>
        ))}
      </section>

      <div className="mt-6 text-center sm:hidden">
        <button className="btn-ghost" onClick={() => nav('history')}><History className="h-4 w-4" />ประวัติการแข่งขัน</button>
      </div>

      <AnimatePresence>
        {setup && <SetupSheet key="setup" s={setup} onChange={setSetup} onStart={() => start(setup)} onClose={() => setSetup(null)} />}
        {rules && <RulesSheet key="rules" game={rules} onClose={() => setRules(null)} />}
        {editProfile && <ProfileSheet key="profile" onClose={() => setEditProfile(false)} />}
        {busy && (
          <motion.div key="busy" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40">
            <div className="card flex items-center gap-3 px-5 py-4"><span className="h-5 w-5 animate-spin rounded-full border-2 border-amber border-t-transparent" />{busy}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const previews = new Map<GameId, unknown>();
function preview(id: GameId) {
  if (!previews.has(id)) previews.set(id, GAMES[id].create(id === 'go' ? { size: 9 } : undefined));
  return previews.get(id);
}

function Seg<T extends string | number>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1 rounded-xl bg-slate-900/[0.05] p-1">
      {options.map(([v, l]) => (
        <button key={String(v)} type="button" onClick={() => onChange(v)} className={`flex-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-sm transition ${value === v ? 'bg-amber font-semibold text-slate-900' : 'text-slate-300 hover:bg-slate-900/[0.07]'}`}>
          {l}
        </button>
      ))}
    </div>
  );
}

function SetupSheet({ s, onChange, onStart, onClose }: { s: Setup; onChange: (s: Setup) => void; onStart: () => void; onClose: () => void }) {
  const set = (p: Partial<Setup>) => onChange({ ...s, ...p });
  const row = (label: string, node: React.ReactNode) => (
    <div className="mb-3">
      <div className="mb-1 text-sm text-slate-300">{label}</div>
      {node}
    </div>
  );
  return (
    <Sheet title={`ตั้งค่า ${metaOf(s.game).name}`} onClose={onClose}>
      {row('โหมดการเล่น', <Seg value={s.mode} onChange={(mode) => set({ mode })} options={[['online', 'ออนไลน์'], ['bot', 'บอท'], ['local', 'จอเดียว']]} />)}
      {s.game === 'go' && row('ขนาดกระดาน', <Seg value={s.size} onChange={(size) => set({ size })} options={[[9, '9×9'], [13, '13×13'], [19, '19×19']]} />)}
      {s.mode === 'bot' && row('ความยากของบอท', <Seg value={s.level} onChange={(level) => set({ level })} options={[[1, 'ง่าย'], [2, 'กลาง'], [3, 'ยาก']]} />)}
      {s.mode !== 'local' && row('ฝ่ายของคุณ', <Seg value={s.side} onChange={(side) => set({ side })} options={s.mode === 'bot' ? [[0, `${metaOf(s.game).sides[0]} (เดินก่อน)`], [1, metaOf(s.game).sides[1]]] : [['random', 'สุ่ม'], [0, 'เดินก่อน'], [1, 'เดินทีหลัง']]} />)}
      {s.mode === 'online' && (
        <>
          {row('เวลาเดินต่อตา', <Seg value={s.moveTime} onChange={(moveTime) => set({ moveTime })} options={[[30, '30 วิ'], [60, '1 นาที'], [180, '3 นาที'], [0, 'ไม่จำกัด']]} />)}
          {row('เวลารอเพื่อนเข้าห้อง (หมดเวลาเชิญบอทแทนได้)', <Seg value={s.waitTime} onChange={(waitTime) => set({ waitTime })} options={[[60, '1 นาที'], [180, '3 นาที'], [300, '5 นาที']]} />)}
          {row('ขอเดินย้อนหลัง', <Seg value={s.allowUndo ? 1 : 0} onChange={(v) => set({ allowUndo: v === 1 })} options={[[1, 'อนุญาต'], [0, 'ไม่อนุญาต']]} />)}
          {row('แสดงห้องในหน้าหลัก', <Seg value={s.isPublic ? 1 : 0} onChange={(v) => set({ isPublic: v === 1 })} options={[[1, 'สาธารณะ'], [0, 'เฉพาะคนมีลิงก์']]} />)}
        </>
      )}
      <button className="btn-amber mt-2 w-full py-3 text-base" onClick={onStart}>เริ่มเลย</button>
    </Sheet>
  );
}

function ProfileSheet({ onClose }: { onClose: () => void }) {
  const p = useProfile();
  const [name, setName] = useState(p.name);
  return (
    <Sheet title="โปรไฟล์ของคุณ" onClose={onClose}>
      <label className="mb-1 block text-sm text-slate-300" htmlFor="nick">ชื่อเล่น</label>
      <input id="nick" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && updateProfile({ name: name.trim() })} className="mb-3 w-full rounded-xl bg-slate-900/[0.05] px-3 py-2 text-base ring-1 ring-slate-900/10 focus:outline-none focus:ring-amber" />
      <div className="mb-1 text-sm text-slate-300">รูปประจำตัว</div>
      <div className="mb-3 grid grid-cols-8 gap-1">
        {AVATARS.map((a) => (
          <button key={a} className={`rounded-lg p-1 text-2xl ${p.avatar === a ? 'bg-amber/30 ring-2 ring-amber' : 'hover:bg-slate-900/[0.07]'}`} onClick={() => updateProfile({ avatar: a })}>{a}</button>
        ))}
      </div>
      <div className="mb-3 grid grid-cols-2 gap-2">
        <button className={p.sound ? 'btn-emerald' : 'btn-ghost'} onClick={() => updateProfile({ sound: !p.sound })}>เสียง: {p.sound ? 'เปิด' : 'ปิด'}</button>
        <button className={p.vibrate ? 'btn-emerald' : 'btn-ghost'} onClick={() => updateProfile({ vibrate: !p.vibrate })}>สั่น: {p.vibrate ? 'เปิด' : 'ปิด'}</button>
      </div>
      <p className="text-xs text-slate-400">ข้อมูลเก็บในเครื่องนี้เท่านั้น ไม่ต้องสมัครสมาชิก</p>
      <button className="btn-amber mt-3 w-full" onClick={() => { if (name.trim()) updateProfile({ name: name.trim() }); onClose(); }}>บันทึก</button>
    </Sheet>
  );
}

interface BIPEvent extends Event {
  prompt: () => Promise<void>;
}
function useInstallPrompt() {
  const [ev, setEv] = useState<BIPEvent | null>(null);
  useEffect(() => {
    const f = (e: Event) => {
      e.preventDefault();
      setEv(e as BIPEvent);
    };
    window.addEventListener('beforeinstallprompt', f);
    return () => window.removeEventListener('beforeinstallprompt', f);
  }, []);
  return ev ? () => void ev.prompt().then(() => setEv(null)) : null;
}
