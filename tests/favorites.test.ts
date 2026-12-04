import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_FAVORITES, loadFavorites, saveFavorites, toggleIn } from '../src/lib/favorites';
import { loadAutoplay, saveAutoplay } from '../src/lib/prefs';
import type { Video } from '../src/lib/types';

const v = (id: string): Video => ({ videoId: id, title: `t ${id}`, thumbnail: `${id}.jpg`, duration: '3:00' });

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('toggleIn', () => {
  it('adds a new song at the top', () => {
    expect(toggleIn([v('a')], v('b')).map((x) => x.videoId)).toEqual(['b', 'a']);
  });

  it('removes a song that is already there', () => {
    expect(toggleIn([v('b'), v('a')], v('b')).map((x) => x.videoId)).toEqual(['a']);
  });

  it('does not mutate the input list', () => {
    const list = [v('a')];
    toggleIn(list, v('b'));
    expect(list).toHaveLength(1);
  });

  it('keeps only the video fields', () => {
    const [added] = toggleIn([], { ...v('a'), junk: 1 } as Video);
    expect(Object.keys(added).sort()).toEqual(['duration', 'thumbnail', 'title', 'videoId']);
  });

  it('drops the oldest favorite past the cap', () => {
    let list: Video[] = [];
    for (let i = 0; i < MAX_FAVORITES + 5; i++) list = toggleIn(list, v(`id${i}`));
    expect(list).toHaveLength(MAX_FAVORITES);
    expect(list[0].videoId).toBe(`id${MAX_FAVORITES + 4}`);
    expect(list.some((x) => x.videoId === 'id0')).toBe(false);
  });
});

describe('load/save favorites', () => {
  it('round-trips', () => {
    saveFavorites([v('a'), v('b')]);
    expect(loadFavorites()).toEqual([v('a'), v('b')]);
  });

  it('is empty by default', () => {
    expect(loadFavorites()).toEqual([]);
  });

  it('ignores corrupt data and malformed entries', () => {
    localStorage.setItem('songroom:favorites', '{not json');
    expect(loadFavorites()).toEqual([]);
    localStorage.setItem('songroom:favorites', JSON.stringify({ a: 1 }));
    expect(loadFavorites()).toEqual([]);
    localStorage.setItem('songroom:favorites', JSON.stringify([v('a'), { videoId: 5 }, null, 'x']));
    expect(loadFavorites()).toEqual([v('a')]);
  });

  it('fills a missing duration with an empty string', () => {
    localStorage.setItem('songroom:favorites', JSON.stringify([{ videoId: 'a', title: 't', thumbnail: 'x' }]));
    expect(loadFavorites()[0].duration).toBe('');
  });

  it('survives unavailable storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(loadFavorites()).toEqual([]);
    expect(() => saveFavorites([v('a')])).not.toThrow();
  });
});

describe('autoplay preference', () => {
  it('is on by default and remembers off/on', () => {
    expect(loadAutoplay()).toBe(true);
    saveAutoplay(false);
    expect(loadAutoplay()).toBe(false);
    saveAutoplay(true);
    expect(loadAutoplay()).toBe(true);
  });
});
