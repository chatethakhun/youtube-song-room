import type { Timestamp } from 'firebase/firestore';

export interface Song {
  videoId: string;
  title: string;
  thumbnail: string;
  requestedBy: string;
  /** Anonymous Auth uid of the requester; used for the per-person limit */
  requestedByUid?: string;
}

export interface CurrentSong extends Song {
  startedAt: Timestamp | null;
}

export interface Room {
  roomName: string;
  hostUid: string;
  currentSong: CurrentSong | null;
  createdAt: Timestamp | null;
  lastActivityAt: Timestamp | null;
}

export interface QueueItem extends Song {
  /** Firestore doc id (== videoId) */
  id: string;
  requestedAt: Timestamp | null;
}

export interface Video {
  videoId: string;
  title: string;
  thumbnail: string;
  duration: string;
}

/** A song that has been played in the room (doc id == videoId) */
export interface HistoryItem {
  videoId: string;
  title: string;
  thumbnail: string;
  requestedBy: string;
  playedAt: Timestamp | null;
}
