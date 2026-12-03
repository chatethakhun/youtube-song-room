import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadVolume, saveVolume } from '../src/lib/prefs';
import { getNickname, saveNickname } from '../src/lib/nickname';

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

function breakStorage() {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('denied');
  });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('denied');
  });
}

describe('volume preference', () => {
  it('defaults to 100', () => {
    expect(loadVolume()).toBe(100);
  });

  it('round-trips a saved value, including 0', () => {
    saveVolume(35);
    expect(loadVolume()).toBe(35);
    saveVolume(0);
    expect(loadVolume()).toBe(0);
  });

  it.each(['abc', '-5', '101', 'NaN', 'Infinity'])('ignores the invalid stored value %j', (bad) => {
    localStorage.setItem('songroom:volume', bad);
    expect(loadVolume()).toBe(100);
  });

  it('does not throw when storage is unavailable', () => {
    breakStorage();
    expect(() => saveVolume(50)).not.toThrow();
    expect(loadVolume()).toBe(100);
  });
});

describe('nickname', () => {
  it('is empty until saved, then persisted', () => {
    expect(getNickname()).toBe('');
    saveNickname('มายด์');
    expect(getNickname()).toBe('มายด์');
  });

  it('does not throw when storage is unavailable', () => {
    breakStorage();
    expect(() => saveNickname('x')).not.toThrow();
    expect(getNickname()).toBe('');
  });
});
