<script lang="ts">
  import { searchVideos, youtubeConfigured } from '../lib/youtube';
  import type { Video } from '../lib/types';

  let { onPick }: { onPick: (video: Video) => void | Promise<void> } = $props();

  let q = $state('');
  let results = $state<Video[]>([]);
  let loading = $state(false);
  let error = $state('');
  let timer: ReturnType<typeof setTimeout> | undefined;
  let seq = 0;

  // Debounce to save YouTube API quota (a search costs 100 of the 10,000 daily units).
  function onInput() {
    clearTimeout(timer);
    const term = q.trim();
    if (term.length < 2) {
      results = [];
      error = '';
      return;
    }
    timer = setTimeout(() => run(term), 700);
  }

  async function run(term: string) {
    const mine = ++seq;
    loading = true;
    error = '';
    try {
      const r = await searchVideos(term);
      if (mine === seq) results = r;
    } catch (e) {
      if (mine === seq) error = e instanceof Error ? e.message : String(e);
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
  <input bind:value={q} oninput={onInput} placeholder="พิมพ์ชื่อเพลงหรือศิลปิน" />
  {#if loading}<p class="muted">กำลังค้นหา…</p>{/if}
  {#if error}<p class="error">{error}</p>{/if}

  <ul class="list">
    {#each results as v (v.videoId)}
      <li>
        <img src={v.thumbnail} alt="" />
        <div class="grow">
          <div class="title">{v.title}</div>
          <div class="muted small">{v.duration}</div>
        </div>
        <button class="primary" onclick={() => onPick(v)}>ขอเพลง</button>
      </li>
    {/each}
  </ul>
</section>
