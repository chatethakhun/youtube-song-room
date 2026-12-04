import {
  Timestamp,
  collection,
  doc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, ensureUser } from './firebase';
import { MAX_PER_PERSON, ROOM_TTL_MS } from './constants';
import type { HistoryItem, QueueItem, Room, Video } from './types';

export class DuplicateSongError extends Error {
  constructor() {
    super('เพลงนี้อยู่ในคิวหรือกำลังเล่นอยู่แล้ว');
  }
}

export class LimitError extends Error {
  constructor() {
    super(`ขอเพลงค้างในคิวได้ไม่เกิน ${MAX_PER_PERSON} เพลงต่อคน รอให้เพลงของคุณถูกเล่นก่อน`);
  }
}

const roomRef = (roomId: string) => doc(db, 'rooms', roomId);
const queueCol = (roomId: string) => collection(db, 'rooms', roomId, 'queue');
const queueRef = (roomId: string, id: string) => doc(db, 'rooms', roomId, 'queue', id);
const membersCol = (roomId: string) => collection(db, 'rooms', roomId, 'members');
const memberRef = (roomId: string, uid: string) => doc(db, 'rooms', roomId, 'members', uid);
const historyCol = (roomId: string) => collection(db, 'rooms', roomId, 'history');
const historyRef = (roomId: string, videoId: string) => doc(db, 'rooms', roomId, 'history', videoId);

/**
 * Every doc carries `expiresAt` so a Firestore TTL policy (collection groups: rooms, queue,
 * members) can delete abandoned data. The rules only accept values within 72h of now.
 */
const expiresIn = (ms: number) => Timestamp.fromMillis(Date.now() + ms);
const ROOM_EXPIRY = () => expiresIn(ROOM_TTL_MS);
const CHILD_EXPIRY = () => expiresIn(ROOM_TTL_MS * 2);

function randomRoomId(length = 8): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

export async function createRoom(roomName: string): Promise<string> {
  const user = await ensureUser();
  const roomId = randomRoomId();
  await setDoc(roomRef(roomId), {
    roomName: roomName.trim(),
    hostUid: user.uid,
    currentSong: null,
    createdAt: serverTimestamp(),
    lastActivityAt: serverTimestamp(),
    expiresAt: ROOM_EXPIRY(),
  });
  return roomId;
}

/** `null` is passed to the callback when the room does not exist. */
export function subscribeRoom(roomId: string, cb: (room: Room | null) => void, onError?: (e: Error) => void) {
  return onSnapshot(
    roomRef(roomId),
    (snap) => cb(snap.exists() ? (snap.data() as Room) : null),
    onError,
  );
}

export function subscribeQueue(roomId: string, cb: (items: QueueItem[]) => void, onError?: (e: Error) => void) {
  return onSnapshot(
    query(queueCol(roomId), orderBy('requestedAt', 'asc')),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<QueueItem, 'id'>) }))),
    onError,
  );
}

/**
 * Queue doc id == videoId, so the transaction doubles as the duplicate check.
 * `members/{uid}.count` tracks how many songs a person has waiting; the rules enforce the limit.
 */
export async function requestSong(roomId: string, video: Video, nickname: string) {
  const user = await ensureUser();
  const room = roomRef(roomId);
  const item = queueRef(roomId, video.videoId);
  const member = memberRef(roomId, user.uid);
  await runTransaction(db, async (tx) => {
    const [roomSnap, itemSnap, memberSnap] = await Promise.all([tx.get(room), tx.get(item), tx.get(member)]);
    const roomData = roomSnap.data();
    if (itemSnap.exists() || roomData?.currentSong?.videoId === video.videoId) {
      throw new DuplicateSongError();
    }
    const count: number = memberSnap.data()?.count ?? 0;
    if (count >= MAX_PER_PERSON && roomData?.hostUid !== user.uid) throw new LimitError();

    tx.set(member, { count: count + 1, expiresAt: CHILD_EXPIRY() });
    tx.set(item, {
      videoId: video.videoId,
      title: video.title,
      thumbnail: video.thumbnail,
      requestedBy: nickname,
      requestedByUid: user.uid,
      requestedAt: serverTimestamp(),
      expiresAt: CHILD_EXPIRY(),
    });
  });
  // Best effort: keeps the room alive for the 24h auto-close / TTL.
  updateDoc(room, { lastActivityAt: serverTimestamp(), expiresAt: ROOM_EXPIRY() }).catch(() => {});
}

/** Host only: promote `next` (or nothing) to currentSong and remove it from the queue. */
export async function playNext(roomId: string, next: QueueItem | null) {
  const batch = writeBatch(db);
  batch.update(roomRef(roomId), {
    currentSong: next
      ? {
          videoId: next.videoId,
          title: next.title,
          thumbnail: next.thumbnail,
          requestedBy: next.requestedBy,
          requestedByUid: next.requestedByUid ?? null,
          startedAt: serverTimestamp(),
        }
      : null,
    lastActivityAt: serverTimestamp(),
    expiresAt: ROOM_EXPIRY(),
  });
  if (next) {
    batch.delete(queueRef(roomId, next.id));
    if (next.requestedByUid) batch.update(memberRef(roomId, next.requestedByUid), { count: increment(-1) });
    // doc id == videoId: replaying a song refreshes its entry instead of growing the history
    batch.set(historyRef(roomId, next.videoId), {
      videoId: next.videoId,
      title: next.title,
      thumbnail: next.thumbnail,
      requestedBy: next.requestedBy,
      playedAt: serverTimestamp(),
      expiresAt: CHILD_EXPIRY(),
    });
  }
  await batch.commit();
}

export const AUTOPLAY_LABEL = '🔀 เล่นต่ออัตโนมัติ';

/** Host only: play a song from the history (queue is empty) and move it to the top of the history. */
export async function playFromHistory(roomId: string, song: HistoryItem) {
  const batch = writeBatch(db);
  batch.update(roomRef(roomId), {
    currentSong: {
      videoId: song.videoId,
      title: song.title,
      thumbnail: song.thumbnail,
      requestedBy: AUTOPLAY_LABEL,
      requestedByUid: null,
      startedAt: serverTimestamp(),
    },
    lastActivityAt: serverTimestamp(),
    expiresAt: ROOM_EXPIRY(),
  });
  batch.update(historyRef(roomId, song.videoId), { playedAt: serverTimestamp(), expiresAt: CHILD_EXPIRY() });
  await batch.commit();
}

/** Newest first, at most `HISTORY_LIMIT` songs. */
export const HISTORY_LIMIT = 30;
export function subscribeHistory(roomId: string, cb: (items: HistoryItem[]) => void, onError?: (e: Error) => void) {
  return onSnapshot(
    query(historyCol(roomId), orderBy('playedAt', 'desc'), limit(HISTORY_LIMIT)),
    (snap) => cb(snap.docs.map((d) => d.data() as HistoryItem)),
    onError,
  );
}

/**
 * Host: removes any song. Guest: only their own (the rules reject anything else). `removedItemId`
 * lets the rules tie the counter decrement to this exact queue doc being deleted in the same batch.
 */
export async function removeItem(roomId: string, item: QueueItem) {
  const batch = writeBatch(db);
  batch.delete(queueRef(roomId, item.id));
  if (item.requestedByUid) {
    batch.update(memberRef(roomId, item.requestedByUid), { count: increment(-1), removedItemId: item.id });
  }
  await batch.commit();
}

/** Swap queue positions of two items by swapping their requestedAt. */
export async function swapItems(roomId: string, a: QueueItem, b: QueueItem) {
  if (!a.requestedAt || !b.requestedAt) return;
  const batch = writeBatch(db);
  batch.update(queueRef(roomId, a.id), { requestedAt: b.requestedAt });
  batch.update(queueRef(roomId, b.id), { requestedAt: a.requestedAt });
  await batch.commit();
}

export async function clearQueue(roomId: string, items: QueueItem[]) {
  const batch = writeBatch(db);
  const perPerson = new Map<string, number>();
  for (const item of items) {
    batch.delete(queueRef(roomId, item.id));
    if (item.requestedByUid) perPerson.set(item.requestedByUid, (perPerson.get(item.requestedByUid) ?? 0) + 1);
  }
  for (const [uid, n] of perPerson) batch.update(memberRef(roomId, uid), { count: increment(-n) });
  await batch.commit();
}

/** Deletes members, history, queue and then the room itself (children first: rules look up the room). */
export async function closeRoom(roomId: string, items: QueueItem[]) {
  const [members, history] = await Promise.all([getDocs(membersCol(roomId)), getDocs(historyCol(roomId))]);
  const batch = writeBatch(db);
  for (const item of items) batch.delete(queueRef(roomId, item.id));
  for (const m of members.docs) batch.delete(m.ref);
  for (const h of history.docs) batch.delete(h.ref);
  batch.delete(roomRef(roomId));
  await batch.commit();
}
