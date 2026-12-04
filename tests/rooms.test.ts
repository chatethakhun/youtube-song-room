import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { QueueItem, Video } from '../src/lib/types';

// ---- in-memory fake of the parts of Firestore that rooms.ts uses --------------------------
const h = vi.hoisted(() => {
  type Ref = { path: string };
  const state = {
    uid: 'u1',
    docs: new Map<string, Record<string, unknown>>(),
    txWrites: [] as { op: 'set'; path: string; data: Record<string, unknown> }[],
    batches: [] as { ops: { op: string; path: string; data?: Record<string, unknown> }[]; committed: boolean }[],
    setDocs: [] as { path: string; data: Record<string, unknown> }[],
    updates: [] as { path: string; data: Record<string, unknown> }[],
    memberDocs: [] as Ref[],
    historyDocs: [] as Ref[],
  };
  const snap = (path: string) => ({
    exists: () => state.docs.has(path),
    data: () => state.docs.get(path),
  });
  return { state, snap };
});

vi.mock('../src/lib/firebase', () => ({
  db: {},
  ensureUser: vi.fn(async () => ({ uid: h.state.uid })),
}));

vi.mock('firebase/firestore', () => ({
  Timestamp: { fromMillis: (millis: number) => ({ millis }) },
  serverTimestamp: () => 'SERVER_TS',
  increment: (n: number) => ({ increment: n }),
  doc: (_db: unknown, ...seg: string[]) => ({ path: seg.join('/') }),
  collection: (_db: unknown, ...seg: string[]) => ({ path: seg.join('/') }),
  query: (c: unknown) => c,
  orderBy: (f: string, d: string) => ({ f, d }),
  limit: (n: number) => ({ limit: n }),
  onSnapshot: vi.fn(),
  getDocs: vi.fn(async (col: { path: string }) => ({
    docs: (col.path.endsWith('/history') ? h.state.historyDocs : h.state.memberDocs).map((ref) => ({ ref })),
  })),
  setDoc: vi.fn(async (ref: { path: string }, data: Record<string, unknown>) => {
    h.state.setDocs.push({ path: ref.path, data });
  }),
  updateDoc: vi.fn(async (ref: { path: string }, data: Record<string, unknown>) => {
    h.state.updates.push({ path: ref.path, data });
  }),
  runTransaction: vi.fn(async (_db: unknown, fn: (tx: unknown) => Promise<void>) => {
    const tx = {
      get: async (ref: { path: string }) => h.snap(ref.path),
      set: (ref: { path: string }, data: Record<string, unknown>) =>
        h.state.txWrites.push({ op: 'set', path: ref.path, data }),
    };
    await fn(tx);
  }),
  writeBatch: vi.fn(() => {
    const batch = { ops: [] as { op: string; path: string; data?: Record<string, unknown> }[], committed: false };
    h.state.batches.push(batch);
    return {
      update: (ref: { path: string }, data: Record<string, unknown>) => batch.ops.push({ op: 'update', path: ref.path, data }),
      set: (ref: { path: string }, data: Record<string, unknown>) => batch.ops.push({ op: 'set', path: ref.path, data }),
      delete: (ref: { path: string }) => batch.ops.push({ op: 'delete', path: ref.path }),
      commit: async () => {
        batch.committed = true;
      },
    };
  }),
}));

import { MAX_PER_PERSON, ROOM_TTL_MS } from '../src/lib/constants';
import {
  DuplicateSongError,
  LimitError,
  clearQueue,
  closeRoom,
  createRoom,
  playFromHistory,
  playNext,
  removeItem,
  requestSong,
  swapItems,
} from '../src/lib/rooms';

const video = (id = 'aaaaaaaaaaa'): Video => ({ videoId: id, title: `song ${id}`, thumbnail: `${id}.jpg`, duration: '3:00' });
const item = (id: string, uid: string | undefined, extra: Partial<QueueItem> = {}): QueueItem => ({
  id,
  videoId: id,
  title: `song ${id}`,
  thumbnail: `${id}.jpg`,
  requestedBy: 'Nick',
  requestedByUid: uid,
  requestedAt: { id } as never,
  ...extra,
});

beforeEach(() => {
  h.state.uid = 'u1';
  h.state.docs.clear();
  h.state.txWrites.length = 0;
  h.state.batches.length = 0;
  h.state.setDocs.length = 0;
  h.state.updates.length = 0;
  h.state.memberDocs.length = 0;
  h.state.historyDocs.length = 0;
  h.state.docs.set('rooms/r1', { hostUid: 'host', currentSong: null });
});

describe('constants', () => {
  it('allows 10 requests per person', () => {
    expect(MAX_PER_PERSON).toBe(10);
  });
});

describe('createRoom', () => {
  it('creates a room owned by the current user with a trimmed name and expiry', async () => {
    const before = Date.now();
    const id = await createRoom('  Friday night  ');

    expect(id).toMatch(/^[a-hj-km-np-z2-9]{8}$/); // no look-alike characters (i, l, o, 0, 1)
    const [{ path, data }] = h.state.setDocs;
    expect(path).toBe(`rooms/${id}`);
    expect(data).toMatchObject({ roomName: 'Friday night', hostUid: 'u1', currentSong: null });
    const exp = (data.expiresAt as { millis: number }).millis;
    expect(exp).toBeGreaterThanOrEqual(before + ROOM_TTL_MS);
    expect(exp).toBeLessThanOrEqual(Date.now() + ROOM_TTL_MS);
  });

  it('generates different ids', async () => {
    const ids = new Set<string>();
    for (let i = 0; i < 20; i++) ids.add(await createRoom('x'));
    expect(ids.size).toBe(20);
  });
});

describe('requestSong', () => {
  it('queues the song and starts the requester counter at 1', async () => {
    await requestSong('r1', video(), 'Nick');

    const byPath = Object.fromEntries(h.state.txWrites.map((w) => [w.path, w.data]));
    expect(byPath['rooms/r1/members/u1']).toMatchObject({ count: 1 });
    expect(byPath['rooms/r1/queue/aaaaaaaaaaa']).toMatchObject({
      videoId: 'aaaaaaaaaaa',
      title: 'song aaaaaaaaaaa',
      thumbnail: 'aaaaaaaaaaa.jpg',
      requestedBy: 'Nick',
      requestedByUid: 'u1',
      requestedAt: 'SERVER_TS',
    });
    // both new docs get an expiry for the TTL policy, and it stays inside the 72h the rules allow
    for (const w of h.state.txWrites) {
      const exp = (w.data.expiresAt as { millis: number }).millis;
      expect(exp).toBeGreaterThan(Date.now());
      expect(exp - Date.now()).toBeLessThan(72 * 60 * 60 * 1000);
    }
  });

  it('refreshes the room expiry after a request', async () => {
    await requestSong('r1', video(), 'Nick');
    await Promise.resolve();
    expect(h.state.updates[0]).toMatchObject({ path: 'rooms/r1', data: { lastActivityAt: 'SERVER_TS' } });
  });

  it('does not fail the request if refreshing the room expiry fails', async () => {
    const { updateDoc } = await import('firebase/firestore');
    vi.mocked(updateDoc).mockRejectedValueOnce(new Error('denied'));
    await expect(requestSong('r1', video(), 'Nick')).resolves.toBeUndefined();
  });

  it('rejects a song that is already in the queue', async () => {
    h.state.docs.set('rooms/r1/queue/aaaaaaaaaaa', {});
    await expect(requestSong('r1', video(), 'Nick')).rejects.toBeInstanceOf(DuplicateSongError);
    expect(h.state.txWrites).toHaveLength(0);
  });

  it('rejects the song that is playing right now', async () => {
    h.state.docs.set('rooms/r1', { hostUid: 'host', currentSong: { videoId: 'aaaaaaaaaaa' } });
    await expect(requestSong('r1', video(), 'Nick')).rejects.toBeInstanceOf(DuplicateSongError);
    expect(h.state.txWrites).toHaveLength(0);
  });

  it('allows a different song while another is playing', async () => {
    h.state.docs.set('rooms/r1', { hostUid: 'host', currentSong: { videoId: 'zzzzzzzzzzz' } });
    await expect(requestSong('r1', video(), 'Nick')).resolves.toBeUndefined();
  });

  it('increments an existing counter', async () => {
    h.state.docs.set('rooms/r1/members/u1', { count: 4 });
    await requestSong('r1', video(), 'Nick');
    expect(h.state.txWrites.find((w) => w.path === 'rooms/r1/members/u1')!.data.count).toBe(5);
  });

  it('allows the last slot (count = limit - 1)', async () => {
    h.state.docs.set('rooms/r1/members/u1', { count: MAX_PER_PERSON - 1 });
    await requestSong('r1', video(), 'Nick');
    expect(h.state.txWrites.find((w) => w.path === 'rooms/r1/members/u1')!.data.count).toBe(MAX_PER_PERSON);
  });

  it('rejects a guest who reached the limit and writes nothing', async () => {
    h.state.docs.set('rooms/r1/members/u1', { count: MAX_PER_PERSON });
    await expect(requestSong('r1', video(), 'Nick')).rejects.toBeInstanceOf(LimitError);
    expect(h.state.txWrites).toHaveLength(0);
  });

  it('applies the limit per person, not per room', async () => {
    h.state.docs.set('rooms/r1/members/u1', { count: MAX_PER_PERSON });
    h.state.uid = 'u2';
    await expect(requestSong('r1', video(), 'Other')).resolves.toBeUndefined();
    expect(h.state.txWrites.find((w) => w.path === 'rooms/r1/members/u2')!.data.count).toBe(1);
  });

  it('does not limit the host', async () => {
    h.state.uid = 'host';
    h.state.docs.set('rooms/r1/members/host', { count: MAX_PER_PERSON + 5 });
    await expect(requestSong('r1', video(), 'Host')).resolves.toBeUndefined();
  });

  it('checks for duplicates before the limit', async () => {
    h.state.docs.set('rooms/r1/members/u1', { count: MAX_PER_PERSON });
    h.state.docs.set('rooms/r1/queue/aaaaaaaaaaa', {});
    await expect(requestSong('r1', video(), 'Nick')).rejects.toBeInstanceOf(DuplicateSongError);
  });

  it('LimitError mentions the configured limit', () => {
    expect(new LimitError().message).toContain(String(MAX_PER_PERSON));
  });
});

describe('playNext', () => {
  it('moves the song to currentSong, removes it from the queue and frees one slot', async () => {
    await playNext('r1', item('aaaaaaaaaaa', 'u9'));

    const [batch] = h.state.batches;
    expect(batch.committed).toBe(true);
    expect(batch.ops).toEqual([
      {
        op: 'update',
        path: 'rooms/r1',
        data: expect.objectContaining({
          currentSong: expect.objectContaining({
            videoId: 'aaaaaaaaaaa',
            requestedBy: 'Nick',
            requestedByUid: 'u9',
            startedAt: 'SERVER_TS',
          }),
        }),
      },
      { op: 'delete', path: 'rooms/r1/queue/aaaaaaaaaaa' },
      { op: 'update', path: 'rooms/r1/members/u9', data: { count: { increment: -1 } } },
      {
        op: 'set',
        path: 'rooms/r1/history/aaaaaaaaaaa',
        data: expect.objectContaining({
          videoId: 'aaaaaaaaaaa',
          title: 'song aaaaaaaaaaa',
          requestedBy: 'Nick',
          playedAt: 'SERVER_TS',
          expiresAt: expect.anything(),
        }),
      },
    ]);
  });

  it('clears currentSong when the queue is empty', async () => {
    await playNext('r1', null);
    const [batch] = h.state.batches;
    expect(batch.ops).toHaveLength(1);
    expect(batch.ops[0].data).toMatchObject({ currentSong: null });
  });

  it('skips the counter update for legacy items without a requester uid', async () => {
    await playNext('r1', item('aaaaaaaaaaa', undefined));
    const paths = h.state.batches[0].ops.map((o) => o.path);
    expect(paths.some((p) => p.includes('members'))).toBe(false);
    expect(paths).toEqual(['rooms/r1', 'rooms/r1/queue/aaaaaaaaaaa', 'rooms/r1/history/aaaaaaaaaaa']);
  });

  it('stores null (not undefined) when the uid is unknown', async () => {
    await playNext('r1', item('aaaaaaaaaaa', undefined));
    const song = (h.state.batches[0].ops[0].data as { currentSong: Record<string, unknown> }).currentSong;
    expect(song.requestedByUid).toBeNull();
  });
});

describe('removeItem', () => {
  it('deletes the item and frees one slot for its owner', async () => {
    await removeItem('r1', item('aaaaaaaaaaa', 'u3'));
    expect(h.state.batches[0].ops).toEqual([
      { op: 'delete', path: 'rooms/r1/queue/aaaaaaaaaaa' },
      {
        op: 'update',
        path: 'rooms/r1/members/u3',
        // removedItemId lets the security rules tie the decrement to this exact deletion
        data: { count: { increment: -1 }, removedItemId: 'aaaaaaaaaaa' },
      },
    ]);
    expect(h.state.batches[0].committed).toBe(true);
  });

  it('skips the counter update for legacy items without a requester uid', async () => {
    await removeItem('r1', item('aaaaaaaaaaa', undefined));
    expect(h.state.batches[0].ops).toEqual([{ op: 'delete', path: 'rooms/r1/queue/aaaaaaaaaaa' }]);
  });
});

describe('swapItems', () => {
  it('swaps the two requestedAt values', async () => {
    const a = item('aaaaaaaaaaa', 'u1', { requestedAt: 'A' as never });
    const b = item('bbbbbbbbbbb', 'u2', { requestedAt: 'B' as never });
    await swapItems('r1', a, b);
    expect(h.state.batches[0].ops).toEqual([
      { op: 'update', path: 'rooms/r1/queue/aaaaaaaaaaa', data: { requestedAt: 'B' } },
      { op: 'update', path: 'rooms/r1/queue/bbbbbbbbbbb', data: { requestedAt: 'A' } },
    ]);
  });

  it('does nothing while a timestamp is still pending (null)', async () => {
    await swapItems('r1', item('a', 'u1', { requestedAt: null }), item('b', 'u2'));
    expect(h.state.batches).toHaveLength(0);
  });
});

describe('clearQueue', () => {
  it('deletes every item and decrements each person once by how many they had', async () => {
    await clearQueue('r1', [
      item('aaaaaaaaaaa', 'u1'),
      item('bbbbbbbbbbb', 'u2'),
      item('ccccccccccc', 'u1'),
      item('ddddddddddd', 'u1'),
      item('eeeeeeeeeee', undefined),
    ]);
    const ops = h.state.batches[0].ops;
    expect(ops.filter((o) => o.op === 'delete')).toHaveLength(5);
    const updates = ops.filter((o) => o.op === 'update');
    expect(updates).toEqual([
      { op: 'update', path: 'rooms/r1/members/u1', data: { count: { increment: -3 } } },
      { op: 'update', path: 'rooms/r1/members/u2', data: { count: { increment: -1 } } },
    ]);
    expect(h.state.batches[0].committed).toBe(true);
  });

  it('handles an empty queue', async () => {
    await clearQueue('r1', []);
    expect(h.state.batches[0].ops).toEqual([]);
  });
});

describe('closeRoom', () => {
  it('deletes queue items, member docs, history and the room itself in one batch, room last', async () => {
    h.state.memberDocs.push({ path: 'rooms/r1/members/u1' }, { path: 'rooms/r1/members/u2' });
    h.state.historyDocs.push({ path: 'rooms/r1/history/hhhhhhhhhhh' });
    await closeRoom('r1', [item('aaaaaaaaaaa', 'u1')]);
    const ops = h.state.batches[0].ops;
    expect(ops.map((o) => o.path)).toEqual([
      'rooms/r1/queue/aaaaaaaaaaa',
      'rooms/r1/members/u1',
      'rooms/r1/members/u2',
      'rooms/r1/history/hhhhhhhhhhh',
      'rooms/r1',
    ]);
    expect(ops.every((o) => o.op === 'delete')).toBe(true);
    expect(h.state.batches[0].committed).toBe(true);
  });
});

describe('playFromHistory (autoplay)', () => {
  const song = { videoId: 'hhhhhhhhhhh', title: 'old song', thumbnail: 'h.jpg', requestedBy: 'Nick', playedAt: null };

  it('sets it as the current song without touching the queue or counters, and bumps its history entry', async () => {
    await playFromHistory('r1', song);
    expect(h.state.batches[0].ops).toEqual([
      {
        op: 'update',
        path: 'rooms/r1',
        data: expect.objectContaining({
          currentSong: expect.objectContaining({
            videoId: 'hhhhhhhhhhh',
            requestedBy: '🔀 เล่นต่ออัตโนมัติ',
            requestedByUid: null,
            startedAt: 'SERVER_TS',
          }),
        }),
      },
      { op: 'update', path: 'rooms/r1/history/hhhhhhhhhhh', data: expect.objectContaining({ playedAt: 'SERVER_TS' }) },
    ]);
    expect(h.state.batches[0].committed).toBe(true);
  });
});
