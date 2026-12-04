import { loadFavorites, saveFavorites, toggleIn } from './favorites';
import type { Video } from './types';

let list = $state<Video[]>(loadFavorites());

export const favorites = {
  get list() {
    return list;
  },
};

export const isFavorite = (videoId: string) => list.some((v) => v.videoId === videoId);

export function toggleFavorite(video: Video) {
  list = toggleIn(list, video);
  saveFavorites(list);
}
