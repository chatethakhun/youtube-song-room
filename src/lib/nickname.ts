const KEY = 'songroom:nickname';

export function getNickname(): string {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveNickname(name: string) {
  try {
    localStorage.setItem(KEY, name);
  } catch {
    /* storage unavailable: nickname lasts for this page view only */
  }
}
