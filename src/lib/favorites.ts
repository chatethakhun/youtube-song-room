import type { Video } from './types';

const KEY = 'songroom:favorites';
export const MAX_FAVORITES = 50;

const isVideo = (v: unknown): v is Video =>
  !!v &&
  typeof (v as Video).videoId === 'string' &&
  typeof (v as Video).title === 'string' &&
  typeof (v as Video).thumbnail === 'string';

/** Favorites live only on this device (localStorage): no Firestore reads or writes. */
export function loadFavorites(): Video[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(raw)
      ? raw.filter(isVideo).map((v) => ({ videoId: v.videoId, title: v.title, thumbnail: v.thumbnail, duration: v.duration ?? '' })).slice(0, MAX_FAVORITES)
      : [];
  } catch {
    return [];
  }
}

export function saveFavorites(list: Video[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage unavailable: favorites last for this page view only */
  }
}

/** Removes the song if it is already a favorite, otherwise adds it at the top (oldest dropped past the cap). */
export function toggleIn(list: Video[], video: Video): Video[] {
  if (list.some((v) => v.videoId === video.videoId)) return list.filter((v) => v.videoId !== video.videoId);
  const { videoId, title, thumbnail, duration } = video;
  return [{ videoId, title, thumbnail, duration }, ...list].slice(0, MAX_FAVORITES);
}
