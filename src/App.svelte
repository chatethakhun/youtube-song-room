<script lang="ts">
  import { router } from './lib/router.svelte';
  import Home from './pages/Home.svelte';
  import Room from './pages/Room.svelte';
  import ConfirmModal from './components/ConfirmModal.svelte';

  const roomId = $derived(/^\/room\/([A-Za-z0-9_-]+)\/?$/.exec(router.path)?.[1] ?? null);
</script>

<main class={roomId ? 'mx-auto w-full max-w-[1600px] p-4' : 'mx-auto max-w-2xl p-4'}>
  {#if roomId}
    {#key roomId}
      <Room {roomId} />
    {/key}
  {:else}
    <Home />
  {/if}
  <footer class="mt-6 mb-2 text-center text-sm text-gray-400">{import.meta.env.VITE_APP_VERSION ?? 'dev'}</footer>
</main>

<ConfirmModal />
