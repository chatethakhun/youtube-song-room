import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  // relative asset URLs so the build works under https://<user>.github.io/<repo>/
  base: './',
  plugins: [svelte()],
  server: {
    host: true,
    port: 5173,
    // needed for file watching when running inside Docker on Windows
    watch: { usePolling: true },
  },
});
