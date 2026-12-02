import {
  collection,
  deleteDoc,
  doc,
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
import type { QueueItem, Room, Video } from './types';

export class DuplicateSongError extends Error {
  constructor() {
    super('เพลงนี้อยู่ในคิวหรือกำลังเล่นอยู่แล้ว');
  }
}

const roomRef = (roomId: string) => doc(db, 'rooms', roomId);
const queueCol = (roomId: string) => collection(db, 'rooms', roomId, 'queue');
const queueRef = (roomId: string, id: string) => doc(db, 'rooms', roomId, 'queue', id);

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

/** Queue doc id == videoId, so the transaction doubles as the duplicate check. */
export async function requestSong(roomId: string, video: Video, nickname: string) {
  await ensureUser();
  const room = roomRef(roomId);
  const item = queueRef(roomId, video.videoId);
  await runTransaction(db, async (tx) => {
    const [roomSnap, itemSnap] = await Promise.all([tx.get(room), tx.get(item)]);
    if (itemSnap.exists() || roomSnap.data()?.currentSong?.videoId === video.videoId) {
      throw new DuplicateSongError();
    }
    tx.set(item, {
      videoId: video.videoId,
      title: video.title,
      thumbnail: video.thumbnail,
      requestedBy: nickname,
      requestedAt: serverTimestamp(),
    });
  });
  // Best effort: lets the 24h auto-close know the room is still active.
  updateDoc(room, { lastActivityAt: serverTimestamp() }).catch(() => {});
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
          startedAt: serverTimestamp(),
        }
      : null,
    lastActivityAt: serverTimestamp(),
  });
  if (next) batch.delete(queueRef(roomId, next.id));
  await batch.commit();
}

export async function removeItem(roomId: string, id: string) {
  await deleteDoc(queueRef(roomId, id));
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
  for (const item of items) batch.delete(queueRef(roomId, item.id));
  await batch.commit();
}

/** Deletes the queue and then the room itself (queue first: rules look up the room). */
export async function closeRoom(roomId: string, items: QueueItem[]) {
  const batch = writeBatch(db);
  for (const item of items) batch.delete(queueRef(roomId, item.id));
  batch.delete(roomRef(roomId));
  await batch.commit();
}
