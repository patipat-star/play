import { describe, expect, it } from 'vitest';
import { isLiveAutoRoom, olderRoom, pickAutoRoom, type LobbyEntry } from '../src/net/controller';

const now = 1_000_000;
const e = (code: string, createdAt: number, extra: Partial<LobbyEntry> = {}): LobbyEntry => ({
  code, game: '', hostName: 'x', hostAvatar: 'y', createdAt, broker: 0, auto: true, hostUid: 'h' + code, ts: now - 1000, ...extra,
});

describe('auto matchmaking', () => {
  it('only live auto rooms count', () => {
    expect(isLiveAutoRoom(e('111111', 1), now)).toBe(true);
    expect(isLiveAutoRoom(e('111111', 1, { auto: false }), now)).toBe(false);
    expect(isLiveAutoRoom(e('111111', 1, { game: 'chess' }), now)).toBe(false);
    expect(isLiveAutoRoom(e('111111', 1, { ts: now - 60_000 }), now)).toBe(false);
  });
  it('older room wins, ties broken by code (same on every device)', () => {
    expect(olderRoom(e('222222', 5), e('111111', 9))).toBeLessThan(0);
    expect(olderRoom(e('111111', 5), e('222222', 5))).toBeLessThan(0);
    expect(olderRoom(e('222222', 5), e('111111', 5))).toBeGreaterThan(0);
  });
  it('picks the oldest live room that is not mine and not skipped', () => {
    const rooms = [e('333333', 30), e('111111', 10, { hostUid: 'me' }), e('222222', 20), e('444444', 5, { ts: now - 90_000 })];
    expect(pickAutoRoom(rooms, 'me', new Set(), now)?.code).toBe('222222');
    expect(pickAutoRoom(rooms, 'me', new Set(['222222']), now)?.code).toBe('333333');
    expect(pickAutoRoom([], 'me', new Set(), now)).toBeNull();
  });
});
