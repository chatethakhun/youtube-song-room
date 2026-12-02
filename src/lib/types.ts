import type { Timestamp } from 'firebase/firestore';

export interface Song {
  videoId: string;
  title: string;
  thumbnail: string;
  requestedBy: string;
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
