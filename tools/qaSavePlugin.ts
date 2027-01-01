// Dev-server-only endpoint used by QA scripts to save screenshots/recordings into docs/media.
import type { Plugin } from 'vite';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, basename } from 'node:path';

export function qaSavePlugin(outDir: string): Plugin {
  return {
    name: 'qa-save',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__qa/save', (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        const url = new URL(req.url ?? '', 'http://x');
        const name = basename(url.searchParams.get('name') ?? `file-${Date.now()}`).replace(/[^\w.-]/g, '_');
        const chunks: Buffer[] = [];
        req.on('data', (c: Buffer) => chunks.push(c));
        req.on('end', () => {
          mkdirSync(outDir, { recursive: true });
          const buf = Buffer.concat(chunks);
          writeFileSync(join(outDir, name), buf);
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify({ ok: true, name, bytes: buf.length }));
        });
      });
    },
  };
}
