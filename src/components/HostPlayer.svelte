<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { Alert, Button, Card, Checkbox, Range } from 'flowbite-svelte';
  import { PauseSolid, PlaySolid, VolumeUpSolid } from 'flowbite-svelte-icons';
  import { loadYouTubeApi } from '../lib/youtube';
  import { playFromHistory, playNext } from '../lib/rooms';
  import { pickAutoplay } from '../lib/autoplay';
  import { loadAutoplay, loadVolume, saveAutoplay, saveVolume } from '../lib/prefs';
  import type { CurrentSong, HistoryItem, QueueItem } from '../lib/types';

  let {
    roomId,
    current,
    queue,
    history,
    skipSignal,
  }: {
    roomId: string;
    current: CurrentSong | null;
    queue: QueueItem[];
    history: HistoryItem[];
    /** bump this number to ask the player to skip to the next song */
    skipSignal: number;
  } = $props();

  let el: HTMLDivElement;
  let player: YT.Player | undefined;
  let ready = $state(false);
  let error = $state('');
  let playing = $state(false);
  let volume = $state(loadVolume());
  let autoplay = $state(loadAutoplay());
  let loadedId: string | null = null;
  let advancing = false;

  onMount(() => {
    let disposed = false;
    loadYouTubeApi().then((api) => {
      if (disposed) return;
      player = new api.Player(el, {
        width: '100%',
        height: '100%',
        playerVars: { autoplay: 1, playsinline: 1, rel: 0 },
        events: {
          onReady: () => (ready = true),
          onStateChange: (e) => {
            playing = e.data === api.PlayerState.PLAYING || e.data === api.PlayerState.BUFFERING;
            if (e.data === api.PlayerState.ENDED) advance();
          },
          // unplayable / not embeddable video: move on instead of getting stuck
          onError: () => advance(),
        },
      });
    });
    return () => {
      disposed = true;
      player?.destroy();
    };
  });

  /** A random older song to fall back on when the queue is empty (null if autoplay is off or nothing to pick). */
  const fallback = () => (autoplay ? pickAutoplay(history, current?.videoId) : null);

  /** Take the first queue item as the new current song; with an empty queue, autoplay from history. */
  function advance() {
    if (advancing) return;
    advancing = true;
    const next = queue[0];
    const fb = next ? null : fallback();
    (fb ? playFromHistory(roomId, fb) : playNext(roomId, next ?? null))
      .catch((e) => (error = e instanceof Error ? e.message : String(e)))
      .finally(() => (advancing = false));
  }

  // Keep the real player in sync with Firestore's currentSong, and start the queue when idle.
  $effect(() => {
    if (!ready || !player) return;
    const id = current?.videoId ?? null;
    if (id) {
      if (id !== loadedId) {
        loadedId = id;
        player.loadVideoById(id);
      }
    } else {
      if (loadedId) {
        loadedId = null;
        player.stopVideo();
      }
      if (queue.length > 0 || fallback()) advance();
    }
  });

  $effect(() => saveAutoplay(autoplay));

  function togglePlay() {
    if (!player || !current) return;
    if (playing) player.pauseVideo();
    else player.playVideo();
  }

  // Apply and remember the volume (0-100)
  $effect(() => {
    if (!ready || !player) return;
    player.setVolume(volume);
    saveVolume(volume);
  });

  let lastSkip = untrack(() => skipSignal);
  $effect(() => {
    if (skipSignal !== lastSkip) {
      lastSkip = skipSignal;
      advance();
    }
  });
</script>

<Card size="xl" class="mb-3 flex-col p-4">
  <h2 class="mb-3 text-lg text-white">Player (Host)</h2>
  <div class="player aspect-video overflow-hidden rounded-lg bg-black"><div bind:this={el}></div></div>
  <div class="mt-3 flex flex-wrap items-center gap-3">
    <Button color="alternative" onclick={togglePlay} disabled={!ready || !current}>
      {#if playing}<PauseSolid class="me-1.5 h-4 w-4" />หยุดชั่วคราว{:else}<PlaySolid class="me-1.5 h-4 w-4" />เล่น{/if}
    </Button>
    <label class="flex items-center gap-2 text-sm text-gray-400">
      <VolumeUpSolid class="h-4 w-4" />
      <Range bind:value={volume} min={0} max={100} step={1} class="w-36" aria-label="ระดับเสียง" />
      <span class="w-8 text-end">{volume}</span>
    </label>
  </div>
  <Checkbox class="mt-3" bind:checked={autoplay}>เล่นเพลงสุ่มจากประวัติต่อเมื่อคิวว่าง</Checkbox>
  <ul class="mt-3 list-disc ps-5 text-xs text-gray-400">
    <li>ถ้าเบราว์เซอร์บล็อกการเล่นอัตโนมัติ ให้กดปุ่ม play บนวิดีโอหนึ่งครั้ง</li>
    <li>เปิดแท็บนี้ค้างไว้ในหน้าจอที่มองเห็น เบราว์เซอร์มือถืออาจหยุดเล่นเมื่อแท็บอยู่เบื้องหลังหรือปิดจอ</li>
    <li>ไม่ต้องมี YouTube Premium แต่ถ้า Host login Premium ในเบราว์เซอร์นี้ มักจะไม่มีโฆษณาคั่น ถ้าไม่มี โฆษณาอาจทำให้เพลงเริ่มช้าลง</li>
  </ul>
  {#if error}<Alert color="red" class="mt-3">{error}</Alert>{/if}
</Card>
