<script lang="ts">
  import { favorites, toggleFavorite } from '../lib/favorites.svelte';
  import type { Video } from '../lib/types';

  let { onPick }: { onPick: (video: Video) => void | Promise<void> } = $props();
</script>

{#if favorites.list.length > 0}
  <section class="card">
    <h2>รายการโปรด ({favorites.list.length})</h2>
    <p class="muted small">เก็บไว้ในเครื่องนี้ ขอเพลงได้เลยโดยไม่ต้องค้นหา (ไม่เสียโควต้า YouTube)</p>
    <ul class="list">
      {#each favorites.list as v (v.videoId)}
        <li>
          <img src={v.thumbnail} alt="" />
          <div class="grow">
            <div class="title">{v.title}</div>
            {#if v.duration}<div class="muted small">{v.duration}</div>{/if}
          </div>
          <button class="star on" title="เอาออกจากรายการโปรด" onclick={() => toggleFavorite(v)}>★</button>
          <button class="primary" onclick={() => onPick(v)}>ขอเพลง</button>
        </li>
      {/each}
    </ul>
  </section>
{/if}
