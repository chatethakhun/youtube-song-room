<script lang="ts">
  let { value }: { value: string } = $props();

  let src = $state('');

  // The QR library is loaded lazily so it does not bloat the main bundle.
  $effect(() => {
    let stale = false;
    import('qrcode').then((mod) => {
      const toDataURL = mod.toDataURL ?? (mod as unknown as { default: typeof mod }).default.toDataURL;
      // always black on white: dark-mode inversions make codes unscannable
      return toDataURL(value, { margin: 2, width: 240, color: { dark: '#000000', light: '#ffffff' } }).then((url) => {
        if (!stale) src = url;
      });
    });
    return () => {
      stale = true;
    };
  });
</script>

{#if src}
  <img class="mx-auto mt-3 block rounded-lg" {src} alt="QR code ของลิงก์ห้อง" width="240" height="240" />
{/if}
