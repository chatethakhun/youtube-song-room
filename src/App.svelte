<script lang="ts">
  import { router } from './lib/router.svelte';
  import Home from './pages/Home.svelte';
  import Room from './pages/Room.svelte';

  const roomId = $derived(/^\/room\/([A-Za-z0-9_-]+)\/?$/.exec(router.path)?.[1] ?? null);
</script>

<main>
  {#if roomId}
    {#key roomId}
      <Room {roomId} />
    {/key}
  {:else}
    <Home />
  {/if}
  <footer class="muted small version">{import.meta.env.VITE_APP_VERSION ?? 'dev'}</footer>
</main>
