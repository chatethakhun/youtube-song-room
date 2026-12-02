<script lang="ts">
  import type { QueueItem } from '../lib/types';

  let {
    items,
    isHost,
    onRemove,
    onMove,
  }: {
    items: QueueItem[];
    isHost: boolean;
    onRemove: (item: QueueItem) => void;
    onMove: (index: number, delta: -1 | 1) => void;
  } = $props();
</script>

<section class="card">
  <h2>คิว ({items.length})</h2>
  {#if items.length === 0}
    <p class="muted">คิวว่าง — ค้นหาเพลงแล้วกดขอเพลงได้เลย</p>
  {/if}
  <ol class="list">
    {#each items as item, i (item.id)}
      <li>
        <span class="num">{i + 1}</span>
        <img src={item.thumbnail} alt="" />
        <div class="grow">
          <div class="title">{item.title}</div>
          <div class="muted small">ขอโดย {item.requestedBy}</div>
        </div>
        {#if isHost}
          <div class="actions">
            <button title="ขึ้น" disabled={i === 0} onclick={() => onMove(i, -1)}>↑</button>
            <button title="ลง" disabled={i === items.length - 1} onclick={() => onMove(i, 1)}>↓</button>
            <button title="ลบ" class="danger" onclick={() => onRemove(item)}>✕</button>
          </div>
        {/if}
      </li>
    {/each}
  </ol>
</section>
