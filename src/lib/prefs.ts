export function loadVolume(): number {
  try {
    const v = Number(localStorage.getItem('songroom:volume'));
    return Number.isFinite(v) && v >= 0 && v <= 100 && localStorage.getItem('songroom:volume') !== null ? v : 100;
  } catch {
    return 100;
  }
}

export function saveVolume(v: number) {
  try {
    localStorage.setItem('songroom:volume', String(v));
  } catch {
    /* ignore */
  }
}

/** Host setting: keep playing songs from the history when the queue runs out (default on). */
export function loadAutoplay(): boolean {
  try {
    return localStorage.getItem('songroom:autoplay') !== '0';
  } catch {
    return true;
  }
}

export function saveAutoplay(on: boolean) {
  try {
    localStorage.setItem('songroom:autoplay', on ? '1' : '0');
  } catch {
    /* ignore */
  }
}
