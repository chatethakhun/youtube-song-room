<script lang="ts">
  import { Button, Card } from 'flowbite-svelte';
  import { StarSolid } from 'flowbite-svelte-icons';
  import { favorites, toggleFavorite } from '../lib/favorites.svelte';
  import type { Video } from '../lib/types';
  import SongRow from './SongRow.svelte';

  let { onPick }: { onPick: (video: Video) => void | Promise<void> } = $props();
</script>

{#if favorites.list.length > 0}
  <Card size="xl" class="mb-3 flex-col p-4">
    <h2 class="mb-1 text-lg text-white">รายการโปรด ({favorites.list.length})</h2>
    <p class="mb-2 text-xs text-gray-400">เก็บไว้ในเครื่องนี้ ขอเพลงได้เลยโดยไม่ต้องค้นหา (ไม่เสียโควต้า YouTube)</p>
    <ul>
      {#each favorites.list as v (v.videoId)}
        <SongRow thumbnail={v.thumbnail} title={v.title} subtitle={v.duration}>
          <Button
            size="xs"
            color="alternative"
            class="p-2"
            title="เอาออกจากรายการโปรด"
            aria-label="เอาออกจากรายการโปรด"
            onclick={() => toggleFavorite(v)}
          >
            <StarSolid class="h-4 w-4 text-yellow-400" />
          </Button>
          <Button size="sm" onclick={() => onPick(v)}>ขอเพลง</Button>
        </SongRow>
      {/each}
    </ul>
  </Card>
{/if}
