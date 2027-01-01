import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { qaSavePlugin } from './tools/qaSavePlugin';

export default defineConfig({
  plugins: [qaSavePlugin(fileURLToPath(new URL('./docs/media', import.meta.url)))],
  server: { port: 5199, host: true, watch: { ignored: ['**/docs/**'] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 120000 },
} as any);
