<script lang="ts">
  import { isFavorite, toggleFavorite } from '../lib/favorites.svelte';
  import type { HistoryItem, Video } from '../lib/types';

  let { items, onPick }: { items: HistoryItem[]; onPick: (video: Video) => void | Promise<void> } = $props();

  const toVideo = (h: HistoryItem): Video => ({
    videoId: h.videoId,
    title: h.title,
    thumbnail: h.thumbnail,
    duration: '',
  });
</script>

{#if items.length > 0}
  <section class="card">
    <h2>เล่นไปแล้ว ({items.length})</h2>
    <ul class="list">
      {#each items as h (h.videoId)}
        <li>
          <img src={h.thumbnail} alt="" />
          <div class="grow">
            <div class="title">{h.title}</div>
            <div class="muted small">ขอโดย {h.requestedBy}</div>
          </div>
          <button
            class="star"
            class:on={isFavorite(h.videoId)}
            title="รายการโปรด"
            onclick={() => toggleFavorite(toVideo(h))}>{isFavorite(h.videoId) ? '★' : '☆'}</button
          >
          <button class="primary" onclick={() => onPick(toVideo(h))}>ขออีกครั้ง</button>
        </li>
      {/each}
    </ul>
  </section>
{/if}
