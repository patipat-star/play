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

export function Piece({ game, kind, owner, lifted }: { game: GameId; kind: string; owner: Player; lifted?: boolean }) {
  // เงาตกกระทบ: ยกหมากขึ้น = เงาไกลและฟุ้งขึ้น
  const sh = lifted ? { dx: 6, dy: 16, rx: 40, op: 0.2 } : { dx: 2, dy: 7, rx: 44, op: 0.32 };
  if (game === 'chess') {
    const stroke = owner === 0 ? '#5B4030' : '#E7D3A8';
    const gid = `ch-${owner}`;
    return (
      <svg viewBox="0 0 100 100" className="h-full w-full drop-shadow-[0_5px_3px_rgba(40,20,0,.35)]">
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={owner === 0 ? '#FFFDF7' : '#4A5566'} />
            <stop offset="45%" stopColor={owner === 0 ? '#F3E6CF' : '#232B37'} />
            <stop offset="100%" stopColor={owner === 0 ? '#C9B08A' : '#0B0F15'} />
          </linearGradient>
        </defs>
        <g fill={`url(#${gid})`} stroke={stroke} strokeWidth={3} strokeLinejoin="round">
          <path d={CHESS[kind]} />
          <path d={BASE} />
        </g>
        {kind === 'N' && <circle cx={54} cy={30} r={3} fill={stroke} />}
      </svg>
    );
  }
  if (game === 'go') {
    const black = owner === 0;
    const id = `go-${black ? 'b' : 'w'}`;
    return (
      <svg viewBox="0 0 100 100" className="h-full w-full overflow-visible">
        <defs>
          <radialGradient id={id} cx="36%" cy="30%" r="78%">
            <stop offset="0%" stopColor={black ? '#6B7585' : '#FFFFFF'} />
            <stop offset="50%" stopColor={black ? '#151A21' : '#ECEAE4'} />
            <stop offset="100%" stopColor={black ? '#020305' : '#A8A296'} />
          </radialGradient>
        </defs>
        <ellipse cx={50 + sh.dx} cy={50 + sh.dy} rx={sh.rx} ry={sh.rx * 0.9} fill={`rgba(60,30,0,${sh.op})`} />
        <circle cx={50} cy={50} r={45} fill={`url(#${id})`} />
        <ellipse cx={36} cy={30} rx={13} ry={8} fill="#fff" opacity={black ? 0.22 : 0.7} transform="rotate(-30 36 30)" />
      </svg>
    );
  }
  if (game === 'othello') {
    // แผ่นโอเทลโล่มีสองหน้า: ขอบด้านข้างเห็นสีของอีกหน้า
    const black = owner === 0;
    const top = black ? '#1A1F27' : '#F4F2EC';
    const hi = black ? '#4B5563' : '#FFFFFF';
    const under = black ? '#E9E6DE' : '#12161C';
    return (
      <svg viewBox="0 0 100 100" className="h-full w-full overflow-visible">
        <ellipse cx={50 + sh.dx} cy={52 + sh.dy} rx={sh.rx} ry={sh.rx * 0.9} fill={`rgba(60,30,0,${sh.op})`} />
        <circle cx={50} cy={55} r={43} fill={under} />
        <circle cx={50} cy={51} r={43} fill={black ? '#0A0D11' : '#C9C5BB'} />
        <circle cx={50} cy={48} r={43} fill={top} />
        <circle cx={50} cy={48} r={43} fill={`url(#oth-sheen)`} />
        <defs>
          <radialGradient id="oth-sheen" cx="35%" cy="28%" r="70%">
            <stop offset="0%" stopColor={hi} stopOpacity={0.55} />
            <stop offset="60%" stopColor={hi} stopOpacity={0} />
          </radialGradient>
        </defs>
      </svg>
    );
  }
  if (game === 'checkers' || game === 'makneeb') {
    const pal = game === 'checkers'
      ? owner === 0 ? ['#FFB4B4', '#EF2B2B', '#9B1111'] : ['#F1F5F9', '#1F2A44', '#0B1222']
      : owner === 0 ? ['#FFE58A', '#FFB300', '#A86400'] : ['#DBEAFE', '#2563EB', '#1E3A8A'];
    return (
      <svg viewBox="0 0 100 100" className="h-full w-full">
        <ellipse cx={50 + sh.dx} cy={52 + sh.dy} rx={sh.rx - 2} ry={sh.rx * 0.88} fill={`rgba(60,30,0,${sh.op})`} />
        <circle cx={50} cy={56} r={42} fill={pal[2]} />
        <circle cx={50} cy={53} r={42} fill={pal[2]} />
        <path d="M8 48a42 42 0 0 0 84 0v5a42 42 0 0 1-84 0Z" fill="#000" opacity={0.18} />
        <circle cx={50} cy={48} r={42} fill={pal[1]} />
        <ellipse cx={38} cy={32} rx={16} ry={9} fill="#fff" opacity={0.18} transform="rotate(-25 38 32)" />
        <circle cx={50} cy={48} r={32} fill="none" stroke={pal[0]} strokeWidth={4} opacity={0.8} />
        <circle cx={50} cy={48} r={22} fill="none" stroke={pal[2]} strokeWidth={2} opacity={0.6} />
        {kind === 'king' && (
          <path d="M30 56l4-20l10 9l6-13l6 13l10-9l4 20Z" fill="#FDE68A" stroke="#92400E" strokeWidth={2} strokeLinejoin="round" />
        )}
      </svg>
    );
  }
  // เหรียญไม้ + ไอคอน (หมากรุกไทย / หมากรุกจีน)
  // สีสด ตัดกันชัด: หมากรุกไทย ขาว (หน้าครีม หมึกดำ) ปะทะ ดำ (หน้าน้ำเงินเข้ม หมึกทอง)
  const ink = game === 'xiangqi' ? (owner === 0 ? '#D7191F' : '#0F172A') : owner === 0 ? '#1B1209' : '#FFD54A';
  const face = game === 'xiangqi' ? '#FFF4DC' : owner === 0 ? '#FFFBF0' : '#1E3A8A';
  const rim = game === 'xiangqi' ? (owner === 0 ? '#D7191F' : '#1E293B') : owner === 0 ? '#C8A26A' : '#0F1E4D';
  const d = GLYPH[`${game}:${kind}`];
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full">
      <ellipse cx={50 + sh.dx} cy={50 + sh.dy} rx={sh.rx} ry={sh.rx * 0.9} fill={`rgba(60,30,0,${sh.op})`} />
      <circle cx={50} cy={57} r={44} fill={rim} />
      <circle cx={50} cy={55} r={44} fill={rim} />
      <circle cx={50} cy={57} r={44} fill="#000" opacity={0.22} />
      <circle cx={50} cy={49} r={44} fill={face} />
      <circle cx={50} cy={49} r={44} fill="url(#coin-sheen)" />
      <defs>
        <radialGradient id="coin-sheen" cx="34%" cy="26%" r="80%">
          <stop offset="0%" stopColor="#fff" stopOpacity={0.4} />
          <stop offset="55%" stopColor="#fff" stopOpacity={0} />
          <stop offset="100%" stopColor="#000" stopOpacity={0.18} />
        </radialGradient>
      </defs>
      <circle cx={50} cy={49} r={40} fill="none" stroke={rim} strokeWidth={2.5} opacity={0.7} />
      <g transform="translate(50 49) scale(.86) translate(-50 -48)">
        <path d={d} fill={ink} fillRule={game === 'xiangqi' && kind !== 'R' ? 'nonzero' : 'evenodd'} stroke={ink} strokeWidth={kind === 'P' && game === 'makruk' ? 4 : 1.5} strokeLinejoin="round" />
      </g>
    </svg>
  );
}

export const PIECE_NAMES: Partial<Record<GameId, Record<string, string>>> = {
  chess: { K: 'คิง', Q: 'ควีน', R: 'เรือ', B: 'บิชอป', N: 'ม้า', P: 'เบี้ย' },
  makruk: { K: 'ขุน', M: 'เม็ด', S: 'โคน', N: 'ม้า', R: 'เรือ', P: 'เบี้ย', F: 'เบี้ยหงาย' },
  xiangqi: { K: 'แม่ทัพ (มงกุฎ)', A: 'ที่ปรึกษา (โล่)', E: 'ช้าง', H: 'ม้า', R: 'รถศึก (ล้อ)', C: 'ปืนใหญ่', P: 'ทหาร' },
};
