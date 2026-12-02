import type { Video } from './types';

const API_KEY = import.meta.env.VITE_YT_API_KEY as string | undefined;
const API = 'https://www.googleapis.com/youtube/v3';

export const youtubeConfigured = Boolean(API_KEY);

const cache = new Map<string, Video[]>();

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
  if (!res.ok) throw new Error(data?.error?.message ?? `YouTube API error ${res.status}`);
  return data;
}

/** search.list (100 quota units) + videos.list for durations (1 unit). Results are cached per query. */
export async function searchVideos(q: string): Promise<Video[]> {
  if (!API_KEY) throw new Error('ยังไม่ได้ตั้งค่า VITE_YT_API_KEY');
  const key = q.trim().toLowerCase();
  const hit = cache.get(key);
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
  cache.set(key, results);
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
