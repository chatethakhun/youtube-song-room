import type { Video } from './types';

const API_KEY = import.meta.env.VITE_YT_API_KEY as string | undefined;
const API = 'https://www.googleapis.com/youtube/v3';

export const youtubeConfigured = Boolean(API_KEY);

/** Thrown when the daily YouTube Data API quota is used up. */
export class QuotaExceededError extends Error {
  constructor() {
    super('โควต้าค้นหาของ YouTube วันนี้หมดแล้ว (รีเซ็ตประมาณ 15:00 น. เวลาไทย) — วางลิงก์วิดีโอ YouTube ในช่องค้นหาแทนได้ ยังขอเพลงได้ตามปกติ');
  }
}

// ---------------------------------------------------------------- cache
// Search results survive page reloads (a search costs 100 quota units, so repeats are expensive).
const CACHE_PREFIX = 'songroom:search:v1:';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_MAX_ENTRIES = 60;
const memory = new Map<string, Video[]>();

function readCache(key: string): Video[] | undefined {
  const mem = memory.get(key);
  if (mem) return mem;
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return undefined;
    const { t, results } = JSON.parse(raw) as { t: number; results: Video[] };
    if (Date.now() - t > CACHE_TTL_MS) {
      localStorage.removeItem(CACHE_PREFIX + key);
      return undefined;
    }
    memory.set(key, results);
    return results;
  } catch {
    return undefined;
  }
}

function writeCache(key: string, results: Video[]) {
  memory.set(key, results);
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ t: Date.now(), results }));
    // keep storage bounded: drop the oldest entries beyond the cap
    const entries: { k: string; t: number }[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k?.startsWith(CACHE_PREFIX)) continue;
      try {
        entries.push({ k, t: JSON.parse(localStorage.getItem(k) ?? '{}').t ?? 0 });
      } catch {
        entries.push({ k, t: 0 });
      }
    }
    entries.sort((a, b) => a.t - b.t);
    for (const e of entries.slice(0, Math.max(0, entries.length - CACHE_MAX_ENTRIES))) localStorage.removeItem(e.k);
  } catch {
    /* storage full or unavailable: memory cache still works for this page view */
  }
}

// ---------------------------------------------------------------- helpers
function decodeEntities(s: string): string {
  const t = document.createElement('textarea');
  t.innerHTML = s;
  return t.value;
}

/** ISO 8601 duration (PT1H2M3S) -> "1:02:03" */
function formatDuration(iso: string): string {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
  if (!m) return '';
  const h = Number(m[1] ?? 0);
  const min = Number(m[2] ?? 0);
  const s = Number(m[3] ?? 0);
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(min).padStart(2, '0')}:${ss}` : `${min}:${ss}`;
}

async function getJson(url: string) {
  const res = await fetch(url);
  const data = await res.json();
  if (!res.ok) {
    const reason: string = data?.error?.errors?.[0]?.reason ?? '';
    if (reason === 'quotaExceeded' || reason === 'rateLimitExceeded' || /quota/i.test(data?.error?.message ?? '')) {
      throw new QuotaExceededError();
    }
    throw new Error(data?.error?.message ?? `YouTube API error ${res.status}`);
  }
  return data;
}

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * Returns the video id if `input` is a YouTube link (watch, youtu.be, shorts, embed, live, music)
 * or a bare 11-character id; otherwise null.
 */
export function parseVideoId(input: string): string | null {
  const text = input.trim();
  // A bare 11-char word could also be a real search ("imagination"): the caller falls back to search
  // when no video has that id.
  if (VIDEO_ID.test(text)) return text;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  let id: string | null = null;
  if (host === 'youtu.be') id = url.pathname.split('/')[1] ?? null;
  else if (host === 'youtube.com') {
    id = url.searchParams.get('v');
    if (!id) {
      const m = /^\/(?:shorts|embed|live|v)\/([^/?]+)/.exec(url.pathname);
      id = m?.[1] ?? null;
    }
  }
  return id && VIDEO_ID.test(id) ? id : null;
}

// ---------------------------------------------------------------- API calls
/** videos.list = 1 quota unit (vs 100 for a search). Used when the user pastes a link. */
export async function getVideo(videoId: string): Promise<Video | null> {
  if (!API_KEY) throw new Error('ยังไม่ได้ตั้งค่า VITE_YT_API_KEY');
  const data = await getJson(`${API}/videos?part=snippet,contentDetails,status&id=${videoId}&key=${API_KEY}`);
  const item = data.items?.[0];
  if (!item) return null;
  if (item.status?.embeddable === false) throw new Error('วิดีโอนี้ไม่อนุญาตให้ฝังเล่นในเว็บอื่น เลือกเพลงอื่นแทน');
  return {
    videoId,
    title: decodeEntities(item.snippet.title),
    thumbnail: (item.snippet.thumbnails.medium ?? item.snippet.thumbnails.default).url,
    duration: formatDuration(item.contentDetails.duration),
  };
}

/** search.list (100 quota units) + videos.list for durations (1 unit). Cached 24h per query. */
export async function searchVideos(q: string): Promise<Video[]> {
  if (!API_KEY) throw new Error('ยังไม่ได้ตั้งค่า VITE_YT_API_KEY');
  const key = q.trim().toLowerCase().replace(/\s+/g, ' ');
  const hit = readCache(key);
  if (hit) return hit;

  const search = await getJson(
    `${API}/search?part=snippet&type=video&videoEmbeddable=true&maxResults=8&q=${encodeURIComponent(q)}&key=${API_KEY}`,
  );
  const ids: string[] = (search.items ?? []).map((i: { id: { videoId: string } }) => i.id.videoId);
  if (ids.length === 0) return [];

  const details = await getJson(`${API}/videos?part=contentDetails&id=${ids.join(',')}&key=${API_KEY}`);
  const durations = new Map<string, string>(
    (details.items ?? []).map((i: { id: string; contentDetails: { duration: string } }) => [
      i.id,
      formatDuration(i.contentDetails.duration),
    ]),
  );

  const results: Video[] = (search.items ?? []).map(
    (i: { id: { videoId: string }; snippet: { title: string; thumbnails: Record<string, { url: string }> } }) => ({
      videoId: i.id.videoId,
      title: decodeEntities(i.snippet.title),
      thumbnail: (i.snippet.thumbnails.medium ?? i.snippet.thumbnails.default).url,
      duration: durations.get(i.id.videoId) ?? '',
    }),
  );
  writeCache(key, results);
  return results;
}

let apiPromise: Promise<typeof YT> | undefined;

/** Loads the YouTube IFrame Player API once. */
export function loadYouTubeApi(): Promise<typeof YT> {
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve) => {
    if (window.YT?.Player) return resolve(window.YT);
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve(window.YT);
    };
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(tag);
  });
  return apiPromise;
}
