import type { GameId, Player } from '../games/types';

/** ตัวหมากทั้งหมดวาดด้วย SVG ออกแบบเอง (ไม่ใช้ภาพของเว็บอื่น) */

const CHESS: Record<string, string> = {
  P: 'M50 18a12 12 0 1 1 0 24a12 12 0 1 1 0-24ZM37 44h26v6H37ZM40 50c-2 10-6 20-8 28h36c-2-8-6-18-8-28Z',
  R: 'M28 18h10v8h6v-8h12v8h6v-8h10v20H28ZM34 38h32v40H34Z',
  B: 'M50 6a6 6 0 1 1 0 12a6 6 0 1 1 0-12ZM50 18c16 12 18 30 9 40H41c-9-10-7-28 9-40ZM41 58h18l7 20H34Z',
  N: 'M32 78c0-16 10-24 6-34c-10 2-16-4-12-12l18-16c6-4 12-6 18-2c12 8 14 30 10 64Z',
  Q: 'M24 26l10 34h32l10-34l-13 16l-13-24l-13 24ZM34 60h32l6 18H28Z',
  K: 'M46 4h8v8h8v8h-8v8h-8v-8h-8v-8h8ZM30 36q20-14 40 0l-7 24H37ZM35 60h30l6 18H29Z',
};
const BASE = 'M24 80h52a4 4 0 0 1 4 4v6H20v-6a4 4 0 0 1 4-4Z';

/** ไอคอนบนเหรียญ (หมากรุกไทย/หมากรุกจีน) */
const GLYPH: Record<string, string> = {
  // หมากรุกไทย
  'makruk:K': 'M50 14l8 14h-4l6 12h-5l7 14H38l7-14h-5l6-12h-4ZM36 58h28v8H36Z',
  'makruk:M': 'M50 20l18 22l-18 22l-18-22Z',
  'makruk:S': 'M50 18c14 12 18 26 12 38c-4 6-8 8-12 8s-8-2-12-8c-6-12-2-26 12-38ZM42 66h16v6H42Z',
  'makruk:N': 'M36 72c0-12 8-18 5-26c-8 2-13-3-10-9l14-13c5-3 10-5 15-2c10 6 11 24 8 50Z',
  'makruk:R': 'M18 52h64l-10 14H28ZM48 22h4v30h-4ZM52 24l18 22H52Z',
  'makruk:P': 'M50 30a16 14 0 1 1 0 28a16 14 0 1 1 0-28ZM50 34v20',
  'makruk:F': 'M50 30a16 14 0 1 1 0 28a16 14 0 1 1 0-28ZM42 44h16',
  // หมากรุกจีน (ไอคอนสากลแทนอักษรจีน)
  'xiangqi:K': 'M24 36l12 10l14-18l14 18l12-10l-6 30H30ZM30 70h40v6H30Z',
  'xiangqi:A': 'M50 18l22 8v16c0 16-10 26-22 32c-12-6-22-16-22-32V26Z',
  'xiangqi:E': 'M24 42a17 19 0 1 0 34 0a17 19 0 1 0-34 0ZM46 40a17 17 0 1 0 34 0a17 17 0 1 0-34 0ZM66 50h9v20c0 5 3 7 7 7v7c-10 0-16-5-16-14ZM34 58h8v18h-8ZM50 58h8v18h-8Z',
  'xiangqi:H': 'M34 76c0-14 9-20 6-30c-9 2-15-3-11-10l16-14c5-4 11-5 16-2c11 7 13 28 9 56Z',
  'xiangqi:R': 'M50 22a28 28 0 1 1 0 56a28 28 0 1 1 0-56Zm0 8a20 20 0 1 0 0 40a20 20 0 1 0 0-40Zm-2 4h4v32h-4Zm-14 14h32v4H34Z',
  'xiangqi:C': 'M20 44l48-14l6 12l-48 14ZM30 56a10 10 0 1 1 0 20a10 10 0 1 1 0-20ZM52 52a10 10 0 1 1 0 20a10 10 0 1 1 0-20Z',
  'xiangqi:P': 'M40 26a10 10 0 1 0 20 0a10 10 0 1 0-20 0ZM36 40h28l6 36H30ZM74 18h5v62h-5ZM76.5 4l7 14h-14Z',
};

export function Piece({ game, kind, owner }: { game: GameId; kind: string; owner: Player }) {
  if (game === 'chess') {
    const fill = owner === 0 ? '#F8F1E4' : '#1F2733';
    const stroke = owner === 0 ? '#5B4636' : '#C9B79C';
    return (
      <svg viewBox="0 0 100 100" className="h-full w-full drop-shadow-[0_4px_3px_rgba(0,0,0,.45)]">
        <g fill={fill} stroke={stroke} strokeWidth={3} strokeLinejoin="round">
          <path d={CHESS[kind]} />
          <path d={BASE} />
        </g>
        {kind === 'N' && <circle cx={54} cy={30} r={3} fill={stroke} />}
      </svg>
    );
  }
  if (game === 'go' || game === 'othello') {
    const black = owner === 0;
    const id = `${game}-${black ? 'b' : 'w'}`;
    return (
      <svg viewBox="0 0 100 100" className="h-full w-full">
        <defs>
          <radialGradient id={id} cx="35%" cy="30%" r="75%">
            <stop offset="0%" stopColor={black ? '#5B6574' : '#FFFFFF'} />
            <stop offset="55%" stopColor={black ? '#151A21' : '#E7E5E0'} />
            <stop offset="100%" stopColor={black ? '#05070A' : '#B9B4AA'} />
          </radialGradient>
        </defs>
        <ellipse cx={52} cy={56} rx={44} ry={42} fill="rgba(0,0,0,.35)" />
        <circle cx={50} cy={50} r={44} fill={`url(#${id})`} />
      </svg>
    );
  }
  if (game === 'checkers' || game === 'makneeb') {
    const pal = game === 'checkers'
      ? owner === 0 ? ['#F87171', '#B91C1C', '#7F1D1D'] : ['#CBD5E1', '#475569', '#1E293B']
      : owner === 0 ? ['#FCD34D', '#D97706', '#78350F'] : ['#E2E8F0', '#94A3B8', '#334155'];
    return (
      <svg viewBox="0 0 100 100" className="h-full w-full">
        <ellipse cx={50} cy={58} rx={42} ry={38} fill="rgba(0,0,0,.4)" />
        <circle cx={50} cy={52} r={42} fill={pal[2]} />
        <circle cx={50} cy={48} r={42} fill={pal[1]} />
        <circle cx={50} cy={48} r={32} fill="none" stroke={pal[0]} strokeWidth={4} opacity={0.8} />
        <circle cx={50} cy={48} r={22} fill="none" stroke={pal[2]} strokeWidth={2} opacity={0.6} />
        {kind === 'king' && (
          <path d="M30 56l4-20l10 9l6-13l6 13l10-9l4 20Z" fill="#FDE68A" stroke="#92400E" strokeWidth={2} strokeLinejoin="round" />
        )}
      </svg>
    );
  }
  // เหรียญไม้ + ไอคอน (หมากรุกไทย / หมากรุกจีน)
  const ink = game === 'xiangqi' ? (owner === 0 ? '#C0262D' : '#111827') : owner === 0 ? '#3B2A1A' : '#F8EBD3';
  const face = game === 'xiangqi' ? '#F3DDB3' : owner === 0 ? '#F3E3C3' : '#2A2F38';
  const rim = game === 'xiangqi' ? (owner === 0 ? '#C0262D' : '#1F2937') : owner === 0 ? '#B08A5A' : '#0B0F15';
  const d = GLYPH[`${game}:${kind}`];
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full">
      <ellipse cx={50} cy={58} rx={44} ry={40} fill="rgba(0,0,0,.4)" />
      <circle cx={50} cy={53} r={44} fill={rim} />
      <circle cx={50} cy={49} r={44} fill={face} />
      <circle cx={50} cy={49} r={37} fill="none" stroke={rim} strokeWidth={3} />
      <g transform="translate(50 49) scale(.72) translate(-50 -48)">
        <path d={d} fill={ink} fillRule={game === 'xiangqi' && kind !== 'R' ? 'nonzero' : 'evenodd'} stroke={ink} strokeWidth={kind === 'P' && game === 'makruk' ? 3 : 1} strokeLinejoin="round" />
      </g>
    </svg>
  );
}

export const PIECE_NAMES: Partial<Record<GameId, Record<string, string>>> = {
  chess: { K: 'คิง', Q: 'ควีน', R: 'เรือ', B: 'บิชอป', N: 'ม้า', P: 'เบี้ย' },
  makruk: { K: 'ขุน', M: 'เม็ด', S: 'โคน', N: 'ม้า', R: 'เรือ', P: 'เบี้ย', F: 'เบี้ยหงาย' },
  xiangqi: { K: 'แม่ทัพ (มงกุฎ)', A: 'ที่ปรึกษา (โล่)', E: 'ช้าง', H: 'ม้า', R: 'รถศึก (ล้อ)', C: 'ปืนใหญ่', P: 'ทหาร' },
};
