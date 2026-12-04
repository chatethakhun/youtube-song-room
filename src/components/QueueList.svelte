<script lang="ts">
  import { Button, Card } from 'flowbite-svelte';
  import { ArrowDownOutline, ArrowUpOutline, TrashBinOutline } from 'flowbite-svelte-icons';
  import type { QueueItem } from '../lib/types';
  import SongRow from './SongRow.svelte';

  let {
    items,
    isHost,
    uid,
    onRemove,
    onMove,
  }: {
    items: QueueItem[];
    isHost: boolean;
    uid: string | null;
    onRemove: (item: QueueItem) => void;
    onMove: (index: number, delta: -1 | 1) => void;
  } = $props();
</script>

<Card size="xl" class="mb-3 flex-col p-4">
  <h2 class="mb-2 text-lg text-white">คิว ({items.length})</h2>
  {#if items.length === 0}
    <p class="text-gray-400">คิวว่าง — ค้นหาเพลงแล้วกดขอเพลงได้เลย</p>
  {/if}
  <ol>
    {#each items as item, i (item.id)}
      <SongRow num={i + 1} thumbnail={item.thumbnail} title={item.title} subtitle={`ขอโดย ${item.requestedBy}`}>
        {#if isHost}
          <Button size="xs" color="alternative" class="p-2" title="ขึ้น" aria-label="ขึ้น" disabled={i === 0} onclick={() => onMove(i, -1)}>
            <ArrowUpOutline class="h-4 w-4" />
          </Button>
          <Button
            size="xs"
            color="alternative"
            class="p-2"
            title="ลง"
            aria-label="ลง"
            disabled={i === items.length - 1}
            onclick={() => onMove(i, 1)}
          >
            <ArrowDownOutline class="h-4 w-4" />
          </Button>
        {/if}
        {#if isHost || (uid && item.requestedByUid === uid)}
          <Button
            size="xs"
            color="red"
            outline
            class="p-2"
            title={isHost ? 'ลบ' : 'ลบเพลงของฉัน'}
            aria-label={isHost ? 'ลบ' : 'ลบเพลงของฉัน'}
            onclick={() => onRemove(item)}
          >
            <TrashBinOutline class="h-4 w-4" />
          </Button>
        {/if}
      </SongRow>
    {/each}
  </ol>
</Card>
