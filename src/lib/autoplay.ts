import type { HistoryItem } from './types';

/**
 * Picks a random song from the history to play when the queue is empty, never the one that just
 * played. Returns null when there is nothing else to pick.
 */
export function pickAutoplay(
  history: HistoryItem[],
  excludeVideoId: string | null | undefined,
  random: () => number = Math.random,
): HistoryItem | null {
  const candidates = history.filter((h) => h.videoId !== excludeVideoId);
  if (candidates.length === 0) return null;
  return candidates[Math.min(candidates.length - 1, Math.floor(random() * candidates.length))];
}
