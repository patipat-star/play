import { describe, expect, it } from 'vitest';
import { GAMES } from '../src/games';
import { reduceRoom, remainingMs, type Action, type LoggedAction, type RoomDoc } from '../src/net/room';

const host = { uid: 'A', name: 'อาร์ม', avatar: '🦊' };
function doc(extra: Partial<RoomDoc['config']> = {}): RoomDoc {
  return {
    config: { code: '123456', game: 'chess', moveTime: 30, waitTime: 60, allowUndo: true, public: true, mode: 'online', hostSeat: 0, createdAt: 1000, ...extra },
    host,
    log: [],
  };
}
let n = 0;
const push = (d: RoomDoc, a: Action, at = 2000 + n * 1000) => {
  d.log.push({ ...a, id: `x${n++}`, at } as LoggedAction);
  return reduceRoom(d);
};
const key = (d: RoomDoc, i = 0) => {
  const v = reduceRoom(d);
  return GAMES.chess.moveKey(GAMES.chess.legalMoves(v.state)[i]);
};

describe('ระบบห้อง (reducer)', () => {
  it('เข้าห้อง → เริ่มเกม และผู้เข้าคนที่ 3 เป็นผู้ชม', () => {
    const d = doc();
    expect(reduceRoom(d).status).toBe('waiting');
    let v = push(d, { t: 'join', uid: 'B', name: 'บี', avatar: '🐼' });
    expect(v.status).toBe('playing');
    v = push(d, { t: 'join', uid: 'C', name: 'ซี', avatar: '🐯' });
    expect(v.seats.map((s) => s?.uid)).toEqual(['A', 'B']);
  });
  it('รีเฟรช/เข้าซ้ำ (reconnect) ไม่เปลี่ยนที่นั่ง', () => {
    const d = doc();
    push(d, { t: 'join', uid: 'B', name: 'บี', avatar: '🐼' });
    const v = push(d, { t: 'join', uid: 'B', name: 'บี', avatar: '🐼' });
    expect(v.seats[1]?.uid).toBe('B');
  });
  it('race: สองคนกดเดินพร้อมกัน — รับเฉพาะคนที่ถึงตา', () => {
    const d = doc();
    push(d, { t: 'join', uid: 'B', name: 'บี', avatar: '🐼' });
    const k = key(d);
    push(d, { t: 'move', uid: 'B', key: k }); // ผิดตา
    const v = push(d, { t: 'move', uid: 'A', key: k });
    expect(v.moves.length).toBe(1);
    // ขาวส่งซ้ำ (double-click) ถูกเพิกเฉยเพราะไม่ใช่ตาแล้ว
    const v2 = push(d, { t: 'move', uid: 'A', key: k });
    expect(v2.moves.length).toBe(1);
  });
  it('action id ซ้ำ (ส่งซ้ำตอนเน็ตหลุด) ถูกนับครั้งเดียว', () => {
    const d = doc();
    push(d, { t: 'join', uid: 'B', name: 'บี', avatar: '🐼' });
    const k = key(d);
    d.log.push({ t: 'move', uid: 'A', key: k, id: 'dup', at: 5000 });
    d.log.push({ t: 'chat', uid: 'A', text: 'hi', id: 'dup', at: 5001 } as LoggedAction);
    const v = reduceRoom(d);
    expect(v.moves.length).toBe(1);
    expect(v.chat.length).toBe(0);
  });
  it('ขอเดินย้อน: ต้องให้คู่แข่งยืนยัน', () => {
    const d = doc();
    push(d, { t: 'join', uid: 'B', name: 'บี', avatar: '🐼' });
    push(d, { t: 'move', uid: 'A', key: key(d) });
    push(d, { t: 'move', uid: 'B', key: key(d) });
    let v = push(d, { t: 'undo-req', uid: 'A' });
    expect(v.pendingUndo).toBe(0);
    expect(v.moves.length).toBe(2);
    v = push(d, { t: 'undo-ok', uid: 'A' }); // ยืนยันเองไม่ได้
    expect(v.moves.length).toBe(2);
    v = push(d, { t: 'undo-ok', uid: 'B' });
    expect(v.moves.length).toBe(0); // ย้อน 2 ตา กลับมาถึงตาของ A
  });
  it('ปิดการขอย้อน → ขอไม่ได้', () => {
    const d = doc({ allowUndo: false });
    push(d, { t: 'join', uid: 'B', name: 'บี', avatar: '🐼' });
    push(d, { t: 'move', uid: 'A', key: key(d) });
    expect(push(d, { t: 'undo-req', uid: 'A' }).pendingUndo).toBe(null);
  });
  it('หมดเวลา: ยอมรับเฉพาะเมื่อเวลาหมดจริงตาม timestamp', () => {
    const d = doc({ moveTime: 30 });
    const v0 = push(d, { t: 'join', uid: 'B', name: 'บี', avatar: '🐼' }, 10_000);
    expect(remainingMs(v0, 20_000)).toBe(20_000);
    let v = push(d, { t: 'timeout', seat: 0 }, 20_000);
    expect(v.status).toBe('playing');
    v = push(d, { t: 'timeout', seat: 0 }, 40_500);
    expect(v.result).toMatchObject({ winner: 1 });
  });
  it('ยอมแพ้ / ขอเสมอ / แมตช์ใหม่สลับฝ่าย', () => {
    const d = doc();
    push(d, { t: 'join', uid: 'B', name: 'บี', avatar: '🐼' });
    let v = push(d, { t: 'draw-offer', uid: 'A' });
    v = push(d, { t: 'draw-no', uid: 'B' });
    expect(v.status).toBe('playing');
    v = push(d, { t: 'resign', uid: 'B' });
    expect(v.result).toMatchObject({ winner: 0 });
    expect(v.finishedRounds.length).toBe(1);
    push(d, { t: 'rematch', uid: 'A' });
    v = push(d, { t: 'rematch', uid: 'B' });
    expect(v.status).toBe('playing');
    expect(v.seats[0]?.uid).toBe('B');
  });
  it('เชิญบอทเมื่อไม่มีคนเข้า และบอทยอมให้ย้อนทันที', () => {
    const d = doc();
    let v = push(d, { t: 'bot', level: 2 });
    expect(v.status).toBe('playing');
    push(d, { t: 'move', uid: 'A', key: key(d) });
    push(d, { t: 'move', uid: 'bot', key: key(d) });
    v = push(d, { t: 'undo-req', uid: 'A' });
    expect(v.moves.length).toBe(0);
  });
  it('โหมดเครื่องเดียว: ย้อนได้ทันที และผู้เล่นเดียวกันคุมทั้งสองฝ่าย', () => {
    const d = doc({ mode: 'local', moveTime: 0 });
    d.log.push({ t: 'join', uid: 'A', name: 'อาร์ม', avatar: '🦊', id: 'j', at: 1500 } as LoggedAction);
    // join ด้วย uid เดียวกันไม่เพิ่มที่นั่ง จึงใช้ uid ที่สองแทน "เพื่อนบนจอเดียว"
    push(d, { t: 'join', uid: 'A2', name: 'เพื่อน', avatar: '🐼' });
    push(d, { t: 'move', uid: 'A', key: key(d) });
    push(d, { t: 'move', uid: 'A2', key: key(d) });
    const v = push(d, { t: 'undo-now', uid: 'A' });
    expect(v.moves.length).toBe(1);
  });
});

describe('ห้องแบบ "เข้าห้องก่อน แล้วค่อยเลือกเกม"', () => {
  it('ครบ 2 คน → เลือกเกม → เริ่ม, คนที่ 3 ไม่ได้ที่นั่ง, จบแล้วเปลี่ยนเกมได้', () => {
    const d = doc({ pick: true });
    let v = push(d, { t: 'join', uid: 'B', name: 'บี', avatar: '🐼' });
    expect(v.status).toBe('choosing');
    v = push(d, { t: 'join', uid: 'C', name: 'ซี', avatar: '🐯' });
    expect(v.seats.map((s) => s?.uid)).toEqual(['A', 'B']); // ห้องเต็มที่ 2 คน
    // คนนอกห้องสั่งเริ่มไม่ได้
    v = push(d, { t: 'start', uid: 'C', game: 'go', opts: { size: 13 }, moveTime: 60, allowUndo: true });
    expect(v.status).toBe('choosing');
    // ค่าที่ไม่ถูกต้องถูกปฏิเสธ
    v = push(d, { t: 'start', uid: 'B', game: 'go', opts: { size: 7 as 9 }, moveTime: 60, allowUndo: true });
    expect(v.status).toBe('choosing');
    v = push(d, { t: 'start', uid: 'B', game: 'go', opts: { size: 13 }, moveTime: 30, allowUndo: false });
    expect(v.status).toBe('playing');
    expect(v.config).toMatchObject({ game: 'go', opts: { size: 13 }, moveTime: 30, allowUndo: false });
    // กดเริ่มซ้ำพร้อมกันระหว่างเล่น ถูกเพิกเฉย
    v = push(d, { t: 'start', uid: 'A', game: 'chess', moveTime: 60, allowUndo: true });
    expect(v.config.game).toBe('go');
    v = push(d, { t: 'resign', uid: 'A' });
    expect(v.finishedRounds[0]).toMatchObject({ game: 'go', result: { winner: 1 } });
    v = push(d, { t: 'menu', uid: 'B' });
    expect(v.status).toBe('choosing');
    v = push(d, { t: 'start', uid: 'A', game: 'othello', moveTime: 0, allowUndo: true });
    expect(v.status).toBe('playing');
    expect(v.config.game).toBe('othello');
    expect(v.seats[0]?.uid).toBe('B'); // เกมใหม่สลับฝ่าย
    expect(v.round).toBe(2);
  });
  it('ห้องที่ยังไม่มีคนที่ 2 เริ่มเกมไม่ได้', () => {
    const d = doc({ pick: true });
    const v = push(d, { t: 'start', uid: 'A', game: 'chess', moveTime: 60, allowUndo: true });
    expect(v.status).toBe('waiting');
  });
});

describe('เวลาเกมต่อคน (นาฬิกาหมากรุก)', () => {
  const ready = () => {
    const d = doc({ pick: true, moveTime: 0 });
    push(d, { t: 'join', uid: 'B', name: 'บี', avatar: '🐼' }, 1500);
    return d;
  };
  it('รับเฉพาะ 0 หรือ 5–120 นาทีทีละ 5 นาที', () => {
    for (const bad of [60, 400, 0.5, 7500, -300]) {
      const d = ready();
      expect(push(d, { t: 'start', uid: 'A', game: 'chess', moveTime: 0, gameTime: bad, allowUndo: true }, 2000).status).toBe('choosing');
    }
    const d = ready();
    const v = push(d, { t: 'start', uid: 'A', game: 'chess', moveTime: 0, gameTime: 900, allowUndo: true }, 2000);
    expect(v.status).toBe('playing');
    expect(v.bank).toEqual([900_000, 900_000]);
  });
  it('หักเวลาเฉพาะฝ่ายที่เดิน และหมดเวลาเมื่อเวลาเกมหมด', () => {
    const d = ready();
    push(d, { t: 'start', uid: 'A', game: 'chess', moveTime: 0, gameTime: 300, allowUndo: true }, 10_000);
    const k0 = key(d);
    let v = push(d, { t: 'move', uid: 'A', key: k0 }, 70_000); // ขาวใช้ 60 วิ
    expect(v.bank).toEqual([240_000, 300_000]);
    expect(remainingMs(v, 100_000)).toBe(270_000); // ดำคิดไป 30 วิ
    v = push(d, { t: 'move', uid: 'B', key: key(d) }, 170_000); // ดำใช้ 100 วิ
    expect(v.bank).toEqual([240_000, 200_000]);
    // ขาวเหลือ 240 วิ: ส่งหมดเวลาก่อนกำหนดถูกเพิกเฉย
    v = push(d, { t: 'timeout', seat: 0 }, 170_000 + 200_000);
    expect(v.status).toBe('playing');
    v = push(d, { t: 'timeout', seat: 0 }, 170_000 + 240_000);
    expect(v.status).toBe('over');
    expect(v.result?.winner).toBe(1);
  });
  it('ไม่จำกัดเวลา: ไม่มีนาฬิกาและไม่หมดเวลา', () => {
    const d = ready();
    let v = push(d, { t: 'start', uid: 'A', game: 'chess', moveTime: 0, gameTime: 0, allowUndo: true }, 2000);
    expect(remainingMs(v, 10_000_000)).toBeNull();
    v = push(d, { t: 'timeout', seat: 0 }, 10_000_000);
    expect(v.status).toBe('playing');
  });
});
