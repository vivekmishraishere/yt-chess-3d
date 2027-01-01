// Dev-only QA helpers exposed as window.qa (scripted games, waits, stats).
import type { App } from '../app/App';
import { Position, parseSan, parseSq } from '../core';
import { audio } from '../audio/AudioEngine';
import * as THREE from 'three';

async function upload(name: string, blob: Blob) {
  const r = await fetch(`/__qa/save?name=${encodeURIComponent(name)}`, { method: 'POST', body: blob });
  return r.json();
}

export function installQa(app: App) {
  const until = async (f: () => boolean, ms = 30000) => {
    const t0 = performance.now();
    while (!f()) {
      if (performance.now() - t0 > ms) throw new Error('qa.until timeout');
      await new Promise((r) => setTimeout(r, 50));
    }
  };
  const qa = {
    until,
    sq: parseSq,
    ready: () => until(() => !!app.world.board && !!document.querySelector('.start-screen')),
    /** Start a game straight away (optionally from a FEN). */
    async start(arena = 'traditional', fen?: string) {
      await until(() => !!app.world.board && !app.director.running);
      await app.startGame(arena as never, fen);
      await until(() => !!app.match && !app.match.busy);
    },
    /** Play SAN moves in order, awaiting each animation/cinematic. Returns move text. */
    async play(...sans: string[]) {
      const m = app.match!;
      for (const s of sans) {
        const mv = parseSan(m.game.pos, s);
        if (!mv) throw new Error(`qa.play: illegal ${s} in ${m.game.pos.fen()}`);
        const ok = await m.play({ from: mv.from, to: mv.to, promotion: mv.promotion || undefined });
        if (!ok) throw new Error(`qa.play: rejected ${s}`);
      }
      return m.game.moveText();
    },
    /** Fire a move without awaiting (for mid-cinematic screenshots). */
    fire(san: string) {
      const m = app.match!;
      const mv = parseSan(m.game.pos, san);
      if (!mv) throw new Error(`illegal ${san}`);
      (window as unknown as { qaPending: Promise<boolean> }).qaPending = m.play({ from: mv.from, to: mv.to, promotion: mv.promotion || undefined });
    },
    stats: () => app.world.stats(),
    /** A CSS-pixel point that the real picker resolves to `name` (searches the visible part of the piece/square). */
    screenOf(name: string) {
      const s = parseSq(name);
      const r = app.world.stage.renderer.domElement.getBoundingClientRect();
      const toScreen = (x: number, y: number, z: number) => {
        const v = new THREE.Vector3(x, y, z).project(app.world.stage.camera);
        return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
      };
      const cx = (s & 7) - 3.5, cz = 3.5 - (s >> 3);
      for (const y of [0.05, 0.3, 0.55, 0.8, 1.05]) {
        for (const [dx, dz] of [[0, 0], [0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25], [0.3, 0.3], [-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3]]) {
          const p = toScreen(cx + dx, y, cz + dz);
          if (app.picker.squareAt(p.x, p.y) === s) return p;
        }
      }
      return toScreen(cx, 0.05, cz);
    },
    /** True when no camera swing / cinematic / animation is running. */
    idle: () => !!app.match && !app.match.busy && !app.director.running,
    /** Save overview / low / black-side renders of an arena (start position) into docs/media. */
    async shootArena(id: string) {
      const w = app.world;
      w.idleOrbit = false;
      await w.loadArena(id as never);
      w.pieces.sync(new Position());
      const views: [string, number, number, number, number][] = [
        ['overview', 15.5, 1.02, 0.55, 0.3], ['low', 9.5, 1.43, 0.35, 1.2], ['black-side', 14, 1.18, Math.PI + 0.5, 0.6]];
      w.rig.controls.maxDistance = 30;
      for (const [name, r, p, a, ty] of views) {
        w.rig.controls.target.set(0, ty, 0);
        w.rig.setSpherical(r, p, a);
        await new Promise((res) => setTimeout(res, 900));
        await qa.snap(`arena-${id}-${name}.png`);
      }
      return w.stats();
    },
    /** Phase 4 test line: en passant (3.exd6), captures, capture-promotion with check (5.cxd8=Q+). */
    TEST_LINE: ['e4', 'Nf6', 'e5', 'd5', 'exd6', 'Nc6', 'dxc7', 'Bf5', 'cxd8=Q+', 'Rxd8', 'Bb5', 'e6', 'Bxc6+', 'bxc6'],
    SCHOLARS_MATE: ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'],
    /** A long Ruy Lopez that ends in threefold repetition by bishop shuffles. */
    LONG_THREEFOLD: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6',
      'c3', 'O-O', 'h3', 'Nb8', 'd4', 'Nbd7', 'Nbd2', 'Bb7', 'Bc2', 'Re8', 'Nf1', 'Bf8', 'Ng3', 'g6', 'a4', 'c5',
      'd5', 'c4', 'Bg5', 'h6', 'Be3', 'Nc5', 'Qd2', 'h5', 'Bg5', 'Be7', 'Bh6', 'Bf8', 'Bg5', 'Be7', 'Bh6', 'Bf8',
      'Bg5'],
    /** Save the current WebGL frame as PNG into docs/media. */
    async snap(name: string) {
      const canvas = app.world.stage.renderer.domElement;
      app.world.stage.render(app.world.stage.renderer.info.render.frame);
      const blob = await new Promise<Blob>((r) => canvas.toBlob((b) => r(b!), 'image/png'));
      return upload(name, blob);
    },
    /** Record the canvas (+ game audio) while `fn` runs, then save as WebM into docs/media. */
    async record(name: string, fn: () => Promise<unknown>) {
      const canvas = app.world.stage.renderer.domElement;
      const stream = canvas.captureStream(60);
      audio.unlock();
      const a = audio.captureStream();
      a?.getAudioTracks().forEach((t) => stream.addTrack(t));
      const type = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t))!;
      const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 6_000_000 });
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      const stopped = new Promise<void>((r) => (rec.onstop = () => r()));
      rec.start(1000);
      try { await fn(); } finally {
        rec.stop();
        await stopped;
        stream.getTracks().forEach((t) => t.stop());
      }
      return upload(name, new Blob(chunks, { type: 'video/webm' }));
    },
    errors: [] as string[],
  };
  window.addEventListener('error', (e) => qa.errors.push(String(e.message)));
  window.addEventListener('unhandledrejection', (e) => qa.errors.push(String(e.reason)));
  (window as unknown as { qa: typeof qa }).qa = qa;
}
