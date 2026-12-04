import { describe, expect, it } from 'vitest';
import { pickAutoplay } from '../src/lib/autoplay';
import type { HistoryItem } from '../src/lib/types';

const h = (id: string): HistoryItem => ({ videoId: id, title: id, thumbnail: '', requestedBy: 'x', playedAt: null });
const history = [h('aaaaaaaaaaa'), h('bbbbbbbbbbb'), h('ccccccccccc')];

describe('pickAutoplay', () => {
  it('returns null for an empty history', () => {
    expect(pickAutoplay([], null)).toBeNull();
  });

  it('never picks the song that just played', () => {
    for (let i = 0; i < 50; i++) {
      expect(pickAutoplay(history, 'bbbbbbbbbbb')!.videoId).not.toBe('bbbbbbbbbbb');
    }
  });

  it('returns null when the only song is the one that just played', () => {
    expect(pickAutoplay([h('aaaaaaaaaaa')], 'aaaaaaaaaaa')).toBeNull();
  });

  it('can pick any other song, using the random source', () => {
    expect(pickAutoplay(history, null, () => 0)!.videoId).toBe('aaaaaaaaaaa');
    expect(pickAutoplay(history, null, () => 0.5)!.videoId).toBe('bbbbbbbbbbb');
    expect(pickAutoplay(history, null, () => 0.999)!.videoId).toBe('ccccccccccc');
    expect(pickAutoplay(history, 'aaaaaaaaaaa', () => 0)!.videoId).toBe('bbbbbbbbbbb');
  });

  it('stays in range even if the random source returns 1', () => {
    expect(pickAutoplay(history, null, () => 1)!.videoId).toBe('ccccccccccc');
  });
});
