<script lang="ts">
  import { Alert, Button, Card, Input, Spinner } from 'flowbite-svelte';
  import { firebaseConfigured } from '../lib/firebase';
  import { createRoom } from '../lib/rooms';
  import { navigate } from '../lib/router.svelte';

  let roomName = $state('');
  let joinCode = $state('');
  let creating = $state(false);
  let error = $state('');

  async function create(e: SubmitEvent) {
    e.preventDefault();
    if (!roomName.trim() || creating) return;
    creating = true;
    error = '';
    try {
      const id = await createRoom(roomName);
      navigate(`/room/${id}`);
    } catch (err) {
      error = err instanceof Error ? err.message : String(err);
      creating = false;
    }
  }

  function join(e: SubmitEvent) {
    e.preventDefault();
    // accept either a bare code or a pasted room link
    const code = joinCode.trim().split('/').filter(Boolean).pop();
    if (code) navigate(`/room/${code}`);
  }
</script>

<h1 class="my-2 text-3xl text-white">🎵 ห้องขอเพลง</h1>
<p class="mb-4 text-gray-400">สร้างห้อง แล้วแชร์ลิงก์ให้เพื่อนขอเพลงเข้าคิว ไม่ต้องสมัครสมาชิก</p>

{#if !firebaseConfigured}
  <Alert color="yellow" class="mb-3">
    ยังไม่ได้ตั้งค่า Firebase — คัดลอก <code>.env.example</code> เป็น <code>.env</code> แล้วกรอกค่า จากนั้นรัน dev server ใหม่
  </Alert>
{/if}

<Card size="xl" class="mb-3 flex-col p-4">
  <form class="flex flex-col gap-3" onsubmit={create}>
    <h2 class="text-lg text-white">สร้างห้องใหม่</h2>
    <Input bind:value={roomName} placeholder="ชื่อห้อง" maxlength={60} required />
    <Button type="submit" disabled={creating || !firebaseConfigured}>
      {#if creating}<Spinner class="me-2" size="4" />กำลังสร้าง…{:else}สร้างห้อง (คุณเป็น Host){/if}
    </Button>
    {#if error}<Alert color="red">{error}</Alert>{/if}
  </form>
</Card>

<Card size="xl" class="mb-3 flex-col p-4">
  <form class="flex flex-col gap-3" onsubmit={join}>
    <h2 class="text-lg text-white">เข้าห้องด้วยรหัส</h2>
    <Input bind:value={joinCode} placeholder="รหัสห้อง หรือวางลิงก์" required />
    <Button type="submit" color="alternative">เข้าห้อง</Button>
  </form>
</Card>
