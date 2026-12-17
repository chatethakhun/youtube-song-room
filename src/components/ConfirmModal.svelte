<script lang="ts">
  import { untrack } from 'svelte';
  import { Button, Modal } from 'flowbite-svelte';
  import { ExclamationCircleOutline } from 'flowbite-svelte-icons';
  import { answerConfirm, confirmState } from '../lib/confirm.svelte';

  let open = $state(false);
  const req = $derived(confirmState.current);

  // open while a question is pending
  $effect(() => {
    open = !!req;
  });

  // closed by Esc / backdrop / X while still pending counts as "cancel"
  $effect(() => {
    if (!open && untrack(() => confirmState.current)) answerConfirm(false);
  });
</script>

<!-- Esc and a backdrop click both cancel (outsideclose). The Cancel button gets data-autofocus so a
     destructive confirmation does not start focused on the red action (modern-web-guidance: dialog). -->
<Modal bind:open size="xs" autoclose={false} outsideclose aria-labelledby="confirm-title" aria-describedby="confirm-message">
  {#if req}
    <div class="text-center">
      <ExclamationCircleOutline class="mx-auto mb-4 h-12 w-12 text-gray-400 dark:text-gray-200" aria-hidden="true" />
      <h1 id="confirm-title" class="mb-2 text-lg font-semibold text-gray-700 dark:text-gray-100">{req.title}</h1>
      {#if req.message}
        <p id="confirm-message" class="mb-5 text-sm font-normal text-gray-500 dark:text-gray-400">{req.message}</p>
      {/if}
      <div class="flex justify-center gap-3">
        <Button color="alternative" data-autofocus onclick={() => answerConfirm(false)}>{req.cancelLabel}</Button>
        <Button color={req.danger ? 'red' : 'primary'} onclick={() => answerConfirm(true)}>{req.confirmLabel}</Button>
      </div>
    </div>
  {/if}
</Modal>
