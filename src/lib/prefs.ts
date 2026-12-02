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
