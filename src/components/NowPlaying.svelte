<script lang="ts">
  import { onMount } from 'svelte';
  import { Card } from 'flowbite-svelte';
  import type { CurrentSong } from '../lib/types';

  let { song }: { song: CurrentSong | null } = $props();

  let now = $state(Date.now());
  onMount(() => {
    const t = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(t);
  });

  // startedAt is null for a moment while the server timestamp is pending
  const elapsed = $derived.by(() => {
    if (!song) return '';
    const start = song.startedAt?.toMillis() ?? now;
    const sec = Math.max(0, Math.floor((now - start) / 1000));
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  });
</script>

<Card size="xl" class="mb-3 flex-col p-4">
  <h2 class="mb-3 text-lg text-white">กำลังเล่น</h2>
  {#if song}
    <div class="flex items-center gap-3">
      <img src={song.thumbnail} alt="" class="h-[45px] w-20 flex-none rounded-md object-cover" />
      <div class="min-w-0 flex-1">
        <div class="title text-white">{song.title}</div>
        <div class="text-sm text-gray-400">ขอโดย {song.requestedBy} · เล่นมาแล้วประมาณ {elapsed}</div>
      </div>
    </div>
  {:else}
    <p class="text-gray-400">ยังไม่มีเพลงที่เล่นอยู่</p>
  {/if}
</Card>
