import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // relative asset URLs so the build works under https://<user>.github.io/<repo>/
  base: './',
  plugins: [tailwindcss(), svelte()],
  build: {
    rollupOptions: {
      output: {
        // Firebase is most of the bundle and rarely changes: its own chunk stays cached across app releases
        manualChunks(id) {
          if (id.includes('node_modules/firebase/') || id.includes('node_modules/@firebase/')) return 'firebase';
        },
      },
    },
  },
  server: {
    host: true,
    port: 5173,
    // needed for file watching when running inside Docker on Windows
    watch: { usePolling: true },
  },
});
