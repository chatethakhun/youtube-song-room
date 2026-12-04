<script lang="ts">
  import { QuotaExceededError, getVideo, parseVideoId, searchVideos, youtubeConfigured } from '../lib/youtube';
  import { isFavorite, toggleFavorite } from '../lib/favorites.svelte';
  import type { Video } from '../lib/types';

  let { onPick }: { onPick: (video: Video) => void | Promise<void> } = $props();

  let q = $state('');
  let results = $state<Video[]>([]);
  let loading = $state(false);
  let error = $state('');
  let quotaOut = $state(false);
  let seq = 0;

  // Search only on Enter / button: a search costs 100 of the 10,000 daily quota units, so
  // searching while typing burns the quota. A pasted link costs 1 unit.
  async function submit(e: SubmitEvent) {
    e.preventDefault();
    const term = q.trim();
    if (term.length < 2 || loading) return;
    const mine = ++seq;
    loading = true;
    error = '';
    try {
      const id = parseVideoId(term);
      const video = id ? await getVideo(id) : null;
      let r: Video[];
      if (video) r = [video];
      else if (id && id !== term) throw new Error('ไม่พบวิดีโอนี้ (อาจถูกลบหรือเป็นส่วนตัว)');
      else r = await searchVideos(term); // plain text, or a bare word that is not a video id
      if (mine !== seq) return;
      results = r;
      quotaOut = false;
      if (r.length === 0) error = 'ไม่พบผลลัพธ์';
    } catch (err) {
      if (mine !== seq) return;
      results = [];
      quotaOut = err instanceof QuotaExceededError;
      error = err instanceof Error ? err.message : String(err);
    } finally {
      if (mine === seq) loading = false;
    }
  }
</script>

<section class="card">
  <h2>ค้นหาเพลง</h2>
  {#if !youtubeConfigured}
    <p class="warn">ยังไม่ได้ตั้งค่า <code>VITE_YT_API_KEY</code></p>
  {/if}
  <form class="row" onsubmit={submit}>
    <input
      class="grow"
      bind:value={q}
      placeholder="พิมพ์ชื่อเพลง หรือวางลิงก์ YouTube แล้วกด Enter"
    />
    <button class="primary" disabled={loading || q.trim().length < 2}>{loading ? '…' : 'ค้นหา'}</button>
  </form>
  <p class="muted small">วางลิงก์วิดีโอจะใช้โควต้าน้อยกว่าการค้นหาชื่อมาก</p>
  {#if error}<p class={quotaOut ? 'warn' : 'error'}>{error}</p>{/if}

  <ul class="list">
    {#each results as v (v.videoId)}
      <li>
        <img src={v.thumbnail} alt="" />
        <div class="grow">
          <div class="title">{v.title}</div>
          <div class="muted small">{v.duration}</div>
        </div>
        <button
          class="star"
          class:on={isFavorite(v.videoId)}
          title="รายการโปรด"
          onclick={() => toggleFavorite(v)}>{isFavorite(v.videoId) ? '★' : '☆'}</button
        >
        <button class="primary" onclick={() => onPick(v)}>ขอเพลง</button>
      </li>
    {/each}
  </ul>
</section>
