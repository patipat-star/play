import { LogIn } from 'lucide-react';
import { useState } from 'react';
import { go as nav } from '../lib/router';

/**
 * พิมพ์เลขห้อง 6 หลักเพื่อเข้าห้องเพื่อน (ใช้แทนการกดลิงก์ได้)
 * ไม่ระบุ broker ในลิงก์ → ระบบลองหาห้องจากทุกเซิร์ฟเวอร์ให้เอง
 */
export function JoinByCode({ current, onLeave, className = '' }: { current?: string; onLeave?: () => void; className?: string }) {
  const [code, setCode] = useState('');
  const ok = /^\d{6}$/.test(code) && code !== current;
  return (
    <form
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        if (!ok) return;
        onLeave?.();
        nav(`room/${code}`);
      }}
    >
      <label className="mb-1.5 block text-sm font-semibold" htmlFor="join-code">มีเลขห้องจากเพื่อน? พิมพ์เพื่อเข้าห้อง</label>
      <div className="flex gap-2">
        <input
          id="join-code"
          inputMode="numeric"
          autoComplete="off"
          pattern="\d{6}"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder="เลขห้อง 6 หลัก"
          aria-label="เลขห้อง 6 หลัก"
          className="min-w-0 flex-1 rounded-xl bg-white px-3 py-2.5 text-center font-mono text-lg tracking-[0.2em] ring-1 ring-slate-900/10 placeholder:font-sans placeholder:text-base placeholder:tracking-normal focus:outline-none focus:ring-amber"
        />
        <button className="btn-amber shrink-0 px-3" disabled={!ok}>
          <LogIn className="h-4 w-4" />เข้าห้อง
        </button>
      </div>
      {code.length === 6 && code === current && <div className="mt-1 text-xs text-slate-400">นี่คือเลขห้องของคุณเอง ส่งเลขนี้ให้เพื่อนพิมพ์แทน</div>}
    </form>
  );
}
