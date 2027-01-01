// Second dev server for QA while arenas are being edited: ignores other agents' arena files.
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { qaSavePlugin } from './tools/qaSavePlugin';

export default defineConfig({
  plugins: [qaSavePlugin(fileURLToPath(new URL('./docs/media', import.meta.url)))],
  server: { port: 5200, host: true, watch: { ignored: ['**/docs/**'] } },
  build: { target: 'es2022' },
});
