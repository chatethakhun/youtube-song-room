<script lang="ts">
  import { Button, Card } from 'flowbite-svelte';
  import { StarOutline, StarSolid } from 'flowbite-svelte-icons';
  import { isFavorite, toggleFavorite } from '../lib/favorites.svelte';
  import type { HistoryItem, Video } from '../lib/types';
  import SongRow from './SongRow.svelte';

  let { items, onPick }: { items: HistoryItem[]; onPick: (video: Video) => void | Promise<void> } = $props();

  const toVideo = (h: HistoryItem): Video => ({
    videoId: h.videoId,
    title: h.title,
    thumbnail: h.thumbnail,
    duration: '',
  });
</script>

{#if items.length > 0}
  <Card size="xl" class="mb-3 flex-col p-4">
    <h2 class="mb-2 text-lg text-white">เล่นไปแล้ว ({items.length})</h2>
    <ul>
      {#each items as h (h.videoId)}
        <SongRow thumbnail={h.thumbnail} title={h.title} subtitle={`ขอโดย ${h.requestedBy}`}>
          <Button
            size="xs"
            color="alternative"
            class="p-2"
            title="รายการโปรด"
            aria-label="รายการโปรด"
            onclick={() => toggleFavorite(toVideo(h))}
          >
            {#if isFavorite(h.videoId)}<StarSolid class="h-4 w-4 text-yellow-400" />{:else}<StarOutline class="h-4 w-4" />{/if}
          </Button>
          <Button size="sm" onclick={() => onPick(toVideo(h))}>ขออีกครั้ง</Button>
        </SongRow>
      {/each}
    </ul>
  </Card>
{/if}
