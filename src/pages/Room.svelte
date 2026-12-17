<script lang="ts">
  import { Alert, Badge, Button, Card, Input, Spinner, Toast } from 'flowbite-svelte';
  import { CheckOutline, FileCopyOutline, ForwardStepSolid, QrCodeOutline } from 'flowbite-svelte-icons';
  import { askConfirm } from '../lib/confirm.svelte';
  import { ensureUser } from '../lib/firebase';
  import {
    DuplicateSongError,
    LimitError,
    clearQueue,
    closeRoom,
    removeItem,
    requestSong,
    subscribeHistory,
    subscribeQueue,
    subscribeRoom,
    swapItems,
  } from '../lib/rooms';
  import { getNickname, saveNickname } from '../lib/nickname';
  import { navigate } from '../lib/router.svelte';
  import type { HistoryItem, QueueItem, Room, Video } from '../lib/types';
  import Search from '../components/Search.svelte';
  import NowPlaying from '../components/NowPlaying.svelte';
  import QueueList from '../components/QueueList.svelte';
  import Favorites from '../components/Favorites.svelte';
  import History from '../components/History.svelte';
  import HostPlayer from '../components/HostPlayer.svelte';
  import QrCode from '../components/QrCode.svelte';
  import { ROOM_TTL_MS } from '../lib/constants';

  let { roomId }: { roomId: string } = $props();

  let room = $state<Room | null>(null);
  let loaded = $state(false);
  let queue = $state<QueueItem[]>([]);
  let history = $state<HistoryItem[]>([]);
  let uid = $state<string | null>(null);
  let loadError = $state('');
  let nickname = $state(getNickname());
  let nickInput = $state('');
  let notice = $state('');
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;
  let toastRegion: HTMLDivElement | undefined = $state();

  // The toast region is a top-layer popover (popover="manual": no light dismiss, so it stays until the
  // timer hides it). Where popovers are unsupported it falls back to a normal, positioned element.
  $effect(() => {
    const el = toastRegion;
    if (!el || typeof el.showPopover !== 'function') return;
    const shown = el.matches(':popover-open');
    if (notice && !shown) el.showPopover();
    else if (!notice && shown) el.hidePopover();
  });
  let skipSignal = $state(0);
  let copied = $state(false);
  let showQr = $state(false);

  const isHost = $derived(!!uid && room?.hostUid === uid);
  const expired = $derived(
    !!room?.lastActivityAt && Date.now() - room.lastActivityAt.toMillis() > ROOM_TTL_MS,
  );
  const guestLink = $derived(`${location.origin}${location.pathname}#/room/${roomId}`);

  $effect(() => {
    ensureUser()
      .then((u) => (uid = u.uid))
      .catch((e) => (loadError = e instanceof Error ? e.message : String(e)));
    const onErr = (e: Error) => (loadError = e.message);
    const offRoom = subscribeRoom(
      roomId,
      (r) => {
        room = r;
        loaded = true;
      },
      onErr,
    );
    const offQueue = subscribeQueue(roomId, (q) => (queue = q), onErr);
    const offHistory = subscribeHistory(roomId, (h) => (history = h), onErr);
    return () => {
      offRoom();
      offQueue();
      offHistory();
    };
  });

  function flash(msg: string) {
    notice = msg;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => (notice = ''), 3500);
  }

  function saveNick(e: SubmitEvent) {
    e.preventDefault();
    const name = nickInput.trim();
    if (!name) return;
    saveNickname(name);
    nickname = name;
  }

  async function pick(video: Video) {
    try {
      await requestSong(roomId, video, nickname);
      flash(`เพิ่ม “${video.title}” เข้าคิวแล้ว`);
    } catch (e) {
      flash(
        e instanceof DuplicateSongError || e instanceof LimitError
          ? e.message
          : `ขอเพลงไม่สำเร็จ: ${e instanceof Error ? e.message : e}`,
      );
    }
  }

  async function guard(fn: () => Promise<unknown>) {
    try {
      await fn();
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e));
    }
  }

  const remove = (item: QueueItem) => guard(() => removeItem(roomId, item));
  const move = (i: number, delta: -1 | 1) => guard(() => swapItems(roomId, queue[i], queue[i + delta]));
  async function clear() {
    const ok = await askConfirm({
      title: 'เคลียร์คิวทั้งหมด?',
      message: `เพลงในคิว ${queue.length} เพลงจะถูกลบ และทุกคนจะขอเพลงได้อีกตามโควต้า`,
      confirmLabel: 'เคลียร์คิว',
      danger: true,
    });
    if (ok) await guard(() => clearQueue(roomId, queue));
  }
  async function close() {
    const ok = await askConfirm({
      title: 'ปิดห้อง?',
      message: 'ข้อมูลห้อง คิว และประวัติเพลงจะถูกลบถาวร ย้อนกลับไม่ได้',
      confirmLabel: 'ปิดห้อง',
      danger: true,
    });
    if (!ok) return;
    try {
      await closeRoom(roomId, queue);
      navigate('/');
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e));
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(guestLink);
      copied = true;
      setTimeout(() => (copied = false), 2000);
    } catch {
      flash('คัดลอกไม่ได้ — คัดลอกจากช่องลิงก์เอง');
    }
  }
</script>

{#if loadError}
  <Alert color="red" class="mb-3">เกิดข้อผิดพลาด: {loadError}</Alert>
{/if}

{#if !loaded}
  <div class="flex items-center gap-2 text-gray-400"><Spinner size="5" />กำลังโหลดห้อง…</div>
{:else if !room}
  <Card size="xl" class="mb-3 flex-col p-4">
    <h2 class="mb-1 text-lg text-white">ไม่พบห้องนี้</h2>
    <p class="mb-3 text-gray-400">ห้องอาจถูกปิดไปแล้ว หรือรหัสห้องผิด</p>
    <div><Button color="alternative" onclick={() => navigate('/')}>กลับหน้าแรก</Button></div>
  </Card>
{:else if expired}
  <Card size="xl" class="mb-3 flex-col p-4">
    <h2 class="mb-1 text-lg text-white">ห้อง “{room.roomName}” ปิดแล้ว</h2>
    <p class="mb-3 text-gray-400">ไม่มีกิจกรรมเกิน 24 ชั่วโมง</p>
    <div><Button color="alternative" onclick={() => navigate('/')}>กลับหน้าแรก</Button></div>
  </Card>
{:else if !nickname}
  <Card size="xl" class="mb-3 flex-col p-4">
    <form class="flex flex-col gap-3" onsubmit={saveNick}>
      <h2 class="text-lg text-white">เข้าห้อง “{room.roomName}”</h2>
      <p class="text-gray-400">ตั้งชื่อเล่นไว้แสดงคู่กับเพลงที่คุณขอ</p>
      <Input bind:value={nickInput} placeholder="ชื่อเล่น" maxlength={30} required />
      <Button type="submit">เข้าห้อง</Button>
    </form>
  </Card>
{:else}
  <header class="my-2 flex items-center gap-3">
    <h1 class="text-2xl text-white">{room.roomName}</h1>
    <Badge color={isHost ? 'primary' : 'gray'}>{isHost ? 'Host' : `แขก · ${nickname}`}</Badge>
  </header>

  <!-- one fixed region for every notification, so screen-reader users always find messages in the same place -->
  <div
    bind:this={toastRegion}
    popover="manual"
    role="region"
    aria-label="การแจ้งเตือน"
    class="pointer-events-none inset-x-0 top-3 bottom-auto m-0 flex w-full max-w-none justify-center border-0 bg-transparent p-0 px-4 fixed z-50 h-auto overflow-visible"
  >
    {#if notice}
      <Toast color="primary" dismissable={false} class="pointer-events-auto max-w-sm" role="status">{notice}</Toast>
    {/if}
  </div>

  {#if isHost}
    <Card size="xl" class="mb-3 flex-col p-4">
      <h2 class="mb-3 text-lg text-white">ลิงก์สำหรับแชร์ให้เพื่อน</h2>
      <div class="flex gap-2">
        <Input class="flex-1" readonly value={guestLink} onfocus={(e) => (e.target as HTMLInputElement).select()} />
        <Button color="alternative" onclick={copyLink}>
          {#if copied}<CheckOutline class="me-1.5 h-4 w-4" />คัดลอกแล้ว{:else}<FileCopyOutline class="me-1.5 h-4 w-4" />คัดลอก{/if}
        </Button>
        <Button color="alternative" onclick={() => (showQr = !showQr)}>
          <QrCodeOutline class="me-1.5 h-4 w-4" />{showQr ? 'ซ่อน QR' : 'QR'}
        </Button>
      </div>
      {#if showQr}<QrCode value={guestLink} />{/if}
      <p class="mt-3 text-xs text-gray-400">
        สิทธิ์ Host ผูกกับเบราว์เซอร์นี้ (ล้างข้อมูลเบราว์เซอร์หรือเปลี่ยนเครื่องแล้วจะเสียสิทธิ์)
      </p>
    </Card>

  {/if}

  <div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)]">
    <aside class="min-w-0">
      <History items={history} onPick={pick} />
    </aside>

    <section class="min-w-0">
      <NowPlaying song={room.currentSong} />
      {#if isHost}
        <HostPlayer {roomId} current={room.currentSong} {queue} {history} {skipSignal} />

        <Card size="xl" class="mb-3 flex-col p-4">
          <h2 class="mb-3 text-lg text-white">ควบคุม</h2>
          <div class="flex flex-wrap gap-2">
            <Button color="alternative" onclick={() => skipSignal++}>
              <ForwardStepSolid class="me-1.5 h-4 w-4" />ข้ามเพลง
            </Button>
            <Button color="alternative" onclick={clear} disabled={queue.length === 0}>เคลียร์คิว</Button>
            <Button color="red" outline onclick={close}>ปิดห้อง</Button>
          </div>
        </Card>
      {/if}
      <QueueList items={queue} {isHost} {uid} onRemove={remove} onMove={move} />
    </section>

    <aside class="min-w-0">
      <Search onPick={pick} />
      <Favorites onPick={pick} />
    </aside>
  </div>
{/if}
