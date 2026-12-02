<script lang="ts">
  import { onMount } from 'svelte';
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

<section class="card now">
  <h2>กำลังเล่น</h2>
  {#if song}
    <div class="row">
      <img src={song.thumbnail} alt="" />
      <div class="grow">
        <div class="title">{song.title}</div>
        <div class="muted small">ขอโดย {song.requestedBy} · เล่นมาแล้วประมาณ {elapsed}</div>
      </div>
    </div>
  {:else}
    <p class="muted">ยังไม่มีเพลงที่เล่นอยู่</p>
  {/if}
</section>
