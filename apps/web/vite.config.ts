import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  // Load .env from the monorepo root so VITE_API_BASE_URL is picked up
  // when running `pnpm --filter web dev` from any directory.
  envDir: path.resolve(__dirname, '../../'),
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      // Point Vite to the TypeScript source of workspace packages instead of their
      // pre-built CommonJS dist. Vite compiles TS natively via esbuild, so this
      // produces correct ESM output for the browser without a dual (CJS+ESM) build.
      '@shorts-capture/shared': path.resolve(__dirname, '../../packages/shared/src/index.ts'),
    },
  },
  server: {
    port: 5173,
  },
});
