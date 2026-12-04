<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    thumbnail,
    title,
    subtitle = '',
    num,
    children,
  }: {
    thumbnail: string;
    title: string;
    subtitle?: string;
    /** queue position, shown at the left when given */
    num?: number;
    /** action buttons on the right */
    children?: Snippet;
  } = $props();
</script>

<li class="flex items-center gap-3 border-t border-gray-700 py-2 first:border-t-0">
  {#if num !== undefined}<span class="w-5 flex-none text-center text-gray-400">{num}</span>{/if}
  <img src={thumbnail} alt="" class="h-[45px] w-20 flex-none rounded-md object-cover" />
  <div class="min-w-0 flex-1">
    <div class="title text-sm text-white">{title}</div>
    {#if subtitle}<div class="text-xs text-gray-400">{subtitle}</div>{/if}
  </div>
  {#if children}<div class="flex flex-none items-center gap-1.5">{@render children()}</div>{/if}
</li>
