import { defineConfig } from 'vite';

// The studio UI. In development the Express server mounts Vite as middleware (one port, one process).
export default defineConfig({
  root: 'web',
  oxc: { jsx: { runtime: 'automatic' } },
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 2000 },
});
