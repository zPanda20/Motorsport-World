import { defineConfig } from 'vite';

// The viewer is lazy-loaded. Discover the director up front to prevent a
// dependency optimisation reload while the first grid is being downloaded.
export default defineConfig({
  optimizeDeps: { include: ['race-manager-3d-engine/director'] },
});
