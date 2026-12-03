import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type YT = typeof import('../src/lib/youtube');

/** The API key is read when the module loads, so each test loads a fresh copy. */
async function load(key: string | undefined = 'test-key'): Promise<YT> {
  vi.resetModules();
  vi.stubEnv('VITE_YT_API_KEY', key as string);
  return import('../src/lib/youtube');
}

function jsonResponse(body: unknown, ok = true, status = 200) {
  return { ok, status, json: async () => body } as Response;
}

const ID = 'dQw4w9WgXcQ';

beforeEach(() => {
  localStorage.clear();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('parseVideoId', () => {
  it.each([
    [`https://www.youtube.com/watch?v=${ID}`, ID],
    [`https://youtube.com/watch?v=${ID}&t=42s`, ID],
    [`https://m.youtube.com/watch?v=${ID}`, ID],
    [`https://music.youtube.com/watch?v=${ID}&list=abc`, ID],
    [`https://youtu.be/${ID}`, ID],
    [`https://youtu.be/${ID}?si=xyz`, ID],
    [`https://www.youtube.com/shorts/${ID}`, ID],
    [`https://www.youtube.com/embed/${ID}`, ID],
    [`https://www.youtube.com/live/${ID}?feature=share`, ID],
    [`youtube.com/watch?v=${ID}`, ID],
    [`  https://youtu.be/${ID}  `, ID],
    [ID, ID],
  ])('extracts the id from %s', async (input, expected) => {
    const { parseVideoId } = await load();
    expect(parseVideoId(input)).toBe(expected);
  });

  it.each([
    ['ลมหนาว'],
    ['hello world'],
    ['https://example.com/watch?v=' + ID],
    ['https://www.youtube.com/'],
    ['https://www.youtube.com/watch?v=short'],
    ['https://www.youtube.com/channel/UC123'],
    ['https://vimeo.com/12345678901'],
    [''],
  ])('returns null for %j', async (input) => {
    const { parseVideoId } = await load();
    expect(parseVideoId(input)).toBeNull();
  });
});

describe('getVideo', () => {
  const item = (over: Record<string, unknown> = {}) => ({
    items: [
      {
        snippet: {
          title: 'Rock &amp; Roll &#39;n&#39; More',
          thumbnails: { default: { url: 'd.jpg' }, medium: { url: 'm.jpg' } },
        },
        contentDetails: { duration: 'PT3M5S' },
        status: { embeddable: true },
        ...over,
      },
    ],
  });

  it('maps a video, decodes HTML entities and formats the duration', async () => {
    const { getVideo } = await load();
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(item()));
    vi.stubGlobal('fetch', fetchMock);

    await expect(getVideo(ID)).resolves.toEqual({
      videoId: ID,
      title: "Rock & Roll 'n' More",
      thumbnail: 'm.jpg',
      duration: '3:05',
    });
    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toContain('/videos?');
    expect(url).toContain(`id=${ID}`);
    expect(url).toContain('key=test-key');
  });

  it('falls back to the default thumbnail', async () => {
    const { getVideo } = await load();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(item({ snippet: { title: 't', thumbnails: { default: { url: 'd.jpg' } } } })),
      ),
    );
    expect((await getVideo(ID))?.thumbnail).toBe('d.jpg');
  });

  it('formats hour-long durations', async () => {
    const { getVideo } = await load();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(item({ contentDetails: { duration: 'PT1H2M3S' } }))));
    expect((await getVideo(ID))?.duration).toBe('1:02:03');
  });

  it('returns null when the video does not exist', async () => {
    const { getVideo } = await load();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ items: [] })));
    await expect(getVideo(ID)).resolves.toBeNull();
  });

  it('rejects videos that cannot be embedded', async () => {
    const { getVideo } = await load();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(item({ status: { embeddable: false } }))));
    await expect(getVideo(ID)).rejects.toThrow('ไม่อนุญาตให้ฝัง');
  });

  it('throws when the API key is missing', async () => {
    const { getVideo } = await load('');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(getVideo(ID)).rejects.toThrow('VITE_YT_API_KEY');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('quota errors', () => {
  it.each([
    ['reason quotaExceeded', { error: { errors: [{ reason: 'quotaExceeded' }], message: 'x' } }],
    ['reason rateLimitExceeded', { error: { errors: [{ reason: 'rateLimitExceeded' }], message: 'x' } }],
    ['"quota" in the message', { error: { message: "Quota exceeded for quota metric 'Search Queries'" } }],
  ])('maps %s to QuotaExceededError', async (_name, body) => {
    const { getVideo, QuotaExceededError } = await load();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(body, false, 403)));
    await expect(getVideo(ID)).rejects.toBeInstanceOf(QuotaExceededError);
  });

  it('keeps other API errors as plain errors with the API message', async () => {
    const { getVideo, QuotaExceededError } = await load();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse({ error: { message: 'API key not valid' } }, false, 400)),
    );
    const err = await getVideo(ID).catch((e) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err).not.toBeInstanceOf(QuotaExceededError);
    expect(err.message).toBe('API key not valid');
  });

  it('falls back to the HTTP status when there is no message', async () => {
    const { getVideo } = await load();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({}, false, 500)));
    await expect(getVideo(ID)).rejects.toThrow('YouTube API error 500');
  });

  it('QuotaExceededError tells the user the reset time and the link workaround', async () => {
    const { QuotaExceededError } = await load();
    const msg = new QuotaExceededError().message;
    expect(msg).toContain('15:00');
    expect(msg).toContain('ลิงก์');
  });
});

describe('searchVideos', () => {
  const searchBody = {
    items: [
      { id: { videoId: 'aaaaaaaaaaa' }, snippet: { title: 'A &amp; B', thumbnails: { medium: { url: 'a.jpg' } } } },
      { id: { videoId: 'bbbbbbbbbbb' }, snippet: { title: 'C', thumbnails: { default: { url: 'b.jpg' } } } },
    ],
  };
  const detailsBody = {
    items: [
      { id: 'aaaaaaaaaaa', contentDetails: { duration: 'PT4M' } },
      // bbbbbbbbbbb has no details: duration should be ''
    ],
  };

  function stubSearch() {
    const fetchMock = vi.fn(async (url: string) =>
      String(url).includes('/search?') ? jsonResponse(searchBody) : jsonResponse(detailsBody),
    );
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  it('searches then enriches results with durations (2 requests)', async () => {
    const { searchVideos } = await load();
    const fetchMock = stubSearch();

    const results = await searchVideos('ลมหนาว');

    expect(results).toEqual([
      { videoId: 'aaaaaaaaaaa', title: 'A & B', thumbnail: 'a.jpg', duration: '4:00' },
      { videoId: 'bbbbbbbbbbb', title: 'C', thumbnail: 'b.jpg', duration: '' },
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const searchUrl = String(fetchMock.mock.calls[0][0]);
    expect(searchUrl).toContain('/search?');
    expect(searchUrl).toContain('type=video');
    expect(searchUrl).toContain('videoEmbeddable=true');
    expect(searchUrl).toContain(`q=${encodeURIComponent('ลมหนาว')}`);
    expect(String(fetchMock.mock.calls[1][0])).toContain('id=aaaaaaaaaaa,bbbbbbbbbbb');
  });

  it('returns [] without a second request when nothing matches', async () => {
    const { searchVideos } = await load();
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ items: [] }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(searchVideos('zzzzzz')).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('serves repeated queries from cache, ignoring case and extra spaces', async () => {
    const { searchVideos } = await load();
    const fetchMock = stubSearch();

    await searchVideos('Hello   World');
    await searchVideos('hello world');
    await searchVideos('  HELLO WORLD ');

    expect(fetchMock).toHaveBeenCalledTimes(2); // one search + one details, not per call
  });

  it('persists the cache across page loads (new module instance)', async () => {
    let { searchVideos } = await load();
    stubSearch();
    await searchVideos('persist me');

    ({ searchVideos } = await load()); // simulates a reload: memory cache is gone
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const results = await searchVideos('persist me');

    expect(results).toHaveLength(2);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('expires cache entries older than 24 hours', async () => {
    const { searchVideos } = await load();
    stubSearch();
    await searchVideos('old query');

    const key = 'songroom:search:v1:old query';
    const stored = JSON.parse(localStorage.getItem(key)!);
    localStorage.setItem(key, JSON.stringify({ ...stored, t: Date.now() - 25 * 60 * 60 * 1000 }));

    const fresh = await load();
    const fetchMock = stubSearch();
    await fresh.searchVideos('old query');
    expect(fetchMock).toHaveBeenCalled(); // refetched
  });

  it('does not cache failures', async () => {
    const { searchVideos } = await load();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse({ error: { errors: [{ reason: 'quotaExceeded' }] } }, false, 403)),
    );
    await expect(searchVideos('fail')).rejects.toThrow();
    expect(localStorage.getItem('songroom:search:v1:fail')).toBeNull();
  });

  it('keeps at most 60 cached queries, dropping the oldest', async () => {
    const { searchVideos } = await load();
    stubSearch();
    const spy = vi.spyOn(Date, 'now');
    for (let i = 0; i < 65; i++) {
      spy.mockReturnValue(1_700_000_000_000 + i * 1000);
      await searchVideos(`query ${i}`);
    }
    spy.mockRestore();
    const keys = Object.keys(localStorage).filter((k) => k.startsWith('songroom:search:v1:'));
    expect(keys).toHaveLength(60);
    expect(localStorage.getItem('songroom:search:v1:query 0')).toBeNull();
    expect(localStorage.getItem('songroom:search:v1:query 64')).not.toBeNull();
  });

  it('still works when localStorage throws', async () => {
    const { searchVideos } = await load();
    const fetchMock = stubSearch();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    await expect(searchVideos('no storage')).resolves.toHaveLength(2);
    await searchVideos('no storage'); // memory cache for this page view
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('throws when the API key is missing', async () => {
    const { searchVideos } = await load('');
    await expect(searchVideos('x y')).rejects.toThrow('VITE_YT_API_KEY');
  });
});

describe('youtubeConfigured', () => {
  it('is true with a key and false without', async () => {
    expect((await load('abc')).youtubeConfigured).toBe(true);
    expect((await load('')).youtubeConfigured).toBe(false);
  });
});
