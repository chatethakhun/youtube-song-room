<script lang="ts">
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
  const clear = () => {
    if (confirm('เคลียร์คิวทั้งหมด?')) guard(() => clearQueue(roomId, queue));
  };
  async function close() {
    if (!confirm('ปิดห้อง? ข้อมูลห้องและคิวจะถูกลบถาวร')) return;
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
  <div class="card error">เกิดข้อผิดพลาด: {loadError}</div>
{/if}

{#if !loaded}
  <p class="muted">กำลังโหลดห้อง…</p>
{:else if !room}
  <div class="card">
    <h2>ไม่พบห้องนี้</h2>
    <p class="muted">ห้องอาจถูกปิดไปแล้ว หรือรหัสห้องผิด</p>
    <button onclick={() => navigate('/')}>กลับหน้าแรก</button>
  </div>
{:else if expired}
  <div class="card">
    <h2>ห้อง “{room.roomName}” ปิดแล้ว</h2>
    <p class="muted">ไม่มีกิจกรรมเกิน 24 ชั่วโมง</p>
    <button onclick={() => navigate('/')}>กลับหน้าแรก</button>
  </div>
{:else if !nickname}
  <form class="card" onsubmit={saveNick}>
    <h2>เข้าห้อง “{room.roomName}”</h2>
    <p class="muted">ตั้งชื่อเล่นไว้แสดงคู่กับเพลงที่คุณขอ</p>
    <input bind:value={nickInput} placeholder="ชื่อเล่น" maxlength="30" required />
    <button class="primary">เข้าห้อง</button>
  </form>
{:else}
  <header class="room-head">
    <h1>{room.roomName}</h1>
    <span class="badge">{isHost ? 'Host' : `แขก · ${nickname}`}</span>
  </header>

  {#if notice}<div class="toast">{notice}</div>{/if}

  {#if isHost}
    <section class="card">
      <h2>ลิงก์สำหรับแชร์ให้เพื่อน</h2>
      <div class="row">
        <input class="grow" readonly value={guestLink} onfocus={(e) => e.currentTarget.select()} />
        <button onclick={copyLink}>{copied ? 'คัดลอกแล้ว' : 'คัดลอก'}</button>
        <button onclick={() => (showQr = !showQr)}>{showQr ? 'ซ่อน QR' : 'QR'}</button>
      </div>
      {#if showQr}<QrCode value={guestLink} />{/if}
      <p class="muted small">สิทธิ์ Host ผูกกับเบราว์เซอร์นี้ (ล้างข้อมูลเบราว์เซอร์หรือเปลี่ยนเครื่องแล้วจะเสียสิทธิ์)</p>
    </section>

    <HostPlayer {roomId} current={room.currentSong} {queue} {history} {skipSignal} />

    <section class="card">
      <h2>ควบคุม</h2>
      <div class="row wrap">
        <button onclick={() => skipSignal++}>⏭ ข้ามเพลง</button>
        <button onclick={clear} disabled={queue.length === 0}>เคลียร์คิว</button>
        <button class="danger" onclick={close}>ปิดห้อง</button>
      </div>
    </section>
  {/if}

  <NowPlaying song={room.currentSong} />
  <Search onPick={pick} />
  <Favorites onPick={pick} />
  <QueueList items={queue} {isHost} {uid} onRemove={remove} onMove={move} />
  <History items={history} onPick={pick} />
{/if}
