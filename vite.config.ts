import { defineConfig } from 'vite';

// The viewer is lazy-loaded. Discover the director up front to prevent a
// dependency optimisation reload while the first grid is being downloaded.
export default defineConfig({
  optimizeDeps: { include: ['race-manager-3d-engine/director'] },
  // VoltX's race screen is a page of its own, shown in a frame (src/series/voltx/screen.ts).
  build: { target: 'esnext', rollupOptions: { input: ['index.html', 'voltx-race.html'] } },
});
