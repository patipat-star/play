import { getProfile } from './store';

/**
 * เสียงสังเคราะห์ด้วย Web Audio (ไม่ต้องโหลดไฟล์เสียง)
 * - place: เสียงหมากกระทบกระดานไม้ (สัญญาณรบกวนสั้น ๆ ผ่าน band-pass)
 * - capture: เสียงกระทบสองจังหวะ
 * - check / warn: เสียงเตือน
 */
let ctx: AudioContext | null = null;
function ac() {
  if (!ctx) {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function knock(t0: number, freq: number, gain: number) {
  const a = ac();
  if (!a) return;
  const len = 0.09;
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * len), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = 2.2;
  const g = a.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(a.destination);
  src.start(a.currentTime + t0);
}

function tone(freq: number, dur: number, gain = 0.08, t0 = 0) {
  const a = ac();
  if (!a) return;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = 'sine';
  o.frequency.value = freq;
  g.gain.setValueAtTime(gain, a.currentTime + t0);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + t0 + dur);
  o.connect(g).connect(a.destination);
  o.start(a.currentTime + t0);
  o.stop(a.currentTime + t0 + dur + 0.02);
}

export type Sfx = 'place' | 'capture' | 'check' | 'warn' | 'win' | 'lose' | 'chat';

export function play(s: Sfx) {
  const p = getProfile();
  try {
    if (p.sound) {
      if (s === 'place') knock(0, 900, 1.4);
      if (s === 'capture') {
        knock(0, 700, 1.6);
        knock(0.07, 1100, 1.0);
      }
      if (s === 'check') {
        tone(880, 0.18, 0.07);
        tone(660, 0.25, 0.06, 0.12);
      }
      if (s === 'warn') tone(1200, 0.08, 0.05);
      if (s === 'win') [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.25, 0.06, i * 0.11));
      if (s === 'lose') [392, 330, 262].forEach((f, i) => tone(f, 0.3, 0.06, i * 0.14));
      if (s === 'chat') tone(1320, 0.07, 0.04);
    }
    if (p.vibrate && 'vibrate' in navigator) {
      const pat: Record<Sfx, number | number[]> = { place: 12, capture: [15, 30, 15], check: [40, 40, 40], warn: 25, win: [30, 50, 30, 50, 60], lose: 120, chat: 8 };
      navigator.vibrate(pat[s]);
    }
  } catch {
    /* บางเบราว์เซอร์ไม่รองรับ */
  }
}
