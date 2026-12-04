<script lang="ts">
  import { Alert, Button, Card, Input, Spinner } from 'flowbite-svelte';
  import { SearchOutline, StarOutline, StarSolid } from 'flowbite-svelte-icons';
  import { QuotaExceededError, getVideo, parseVideoId, searchVideos, youtubeConfigured } from '../lib/youtube';
  import { isFavorite, toggleFavorite } from '../lib/favorites.svelte';
  import type { Video } from '../lib/types';
  import SongRow from './SongRow.svelte';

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

<Card size="xl" class="mb-3 flex-col p-4">
  <h2 class="mb-3 text-lg text-white">ค้นหาเพลง</h2>
  {#if !youtubeConfigured}
    <Alert color="yellow" class="mb-3">ยังไม่ได้ตั้งค่า <code>VITE_YT_API_KEY</code></Alert>
  {/if}
  <form class="flex gap-2" onsubmit={submit}>
    <Input
      class="flex-1"
      bind:value={q}
      placeholder="พิมพ์ชื่อเพลง หรือวางลิงก์ YouTube แล้วกด Enter"
    />
    <Button type="submit" disabled={loading || q.trim().length < 2}>
      {#if loading}<Spinner size="4" />{:else}<SearchOutline class="me-1.5 h-4 w-4" />ค้นหา{/if}
    </Button>
  </form>
  <p class="mt-2 text-xs text-gray-400">วางลิงก์วิดีโอจะใช้โควต้าน้อยกว่าการค้นหาชื่อมาก</p>
  {#if error}
    <Alert color={quotaOut ? 'yellow' : 'red'} class="mt-3">{error}</Alert>
  {/if}

  {#if results.length > 0}
    <ul class="mt-3">
      {#each results as v (v.videoId)}
        <SongRow thumbnail={v.thumbnail} title={v.title} subtitle={v.duration}>
          <Button
            size="xs"
            color="alternative"
            class="p-2"
            title="รายการโปรด"
            aria-label="รายการโปรด"
            onclick={() => toggleFavorite(v)}
          >
            {#if isFavorite(v.videoId)}<StarSolid class="h-4 w-4 text-yellow-400" />{:else}<StarOutline class="h-4 w-4" />{/if}
          </Button>
          <Button size="sm" onclick={() => onPick(v)}>ขอเพลง</Button>
        </SongRow>
      {/each}
    </ul>
  {/if}
</Card>
