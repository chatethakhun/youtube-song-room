<script lang="ts">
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

<h1>🎵 ห้องขอเพลง</h1>
<p class="muted">สร้างห้อง แล้วแชร์ลิงก์ให้เพื่อนขอเพลงเข้าคิว ไม่ต้องสมัครสมาชิก</p>

{#if !firebaseConfigured}
  <div class="card warn">
    ยังไม่ได้ตั้งค่า Firebase — คัดลอก <code>.env.example</code> เป็น <code>.env</code> แล้วกรอกค่า จากนั้นรัน dev server ใหม่
  </div>
{/if}

<form class="card" onsubmit={create}>
  <h2>สร้างห้องใหม่</h2>
  <input bind:value={roomName} placeholder="ชื่อห้อง" maxlength="60" required />
  <button class="primary" disabled={creating || !firebaseConfigured}>
    {creating ? 'กำลังสร้าง…' : 'สร้างห้อง (คุณเป็น Host)'}
  </button>
  {#if error}<p class="error">{error}</p>{/if}
</form>

<form class="card" onsubmit={join}>
  <h2>เข้าห้องด้วยรหัส</h2>
  <input bind:value={joinCode} placeholder="รหัสห้อง หรือวางลิงก์" required />
  <button>เข้าห้อง</button>
</form>
