// Phase 4: record the scripted test line (en passant, captures, capture-promotion) in every arena.
const ARENAS = (process.env.ARENAS ?? 'esports,traditional,japan,india,usa,egypt,royal,shadow').split(',');
export default async (page, h) => {
  await page.goto('http://localhost:5200/');
  await h.ready();
  const results = [];
  for (const id of ARENAS) {
    const r = await page.evaluate(async (id) => {
      const qa = window.qa;
      await qa.start(id);
      const t0 = performance.now();
      let frames = 0, minFps = 999;
      const off = window.app.world.addFrameListener((_dt, _t, real) => { frames++; if (real > 0) minFps = Math.min(minFps, 1 / real); });
      let text = '';
      const saved = await qa.record(`test-game-${id}.webm`, async () => {
        await new Promise((r) => setTimeout(r, 1200));
        text = await qa.play(...qa.TEST_LINE);
        await new Promise((r) => setTimeout(r, 1500));
      });
      off();
      const secs = (performance.now() - t0) / 1000;
      const g = window.app.match.game;
      return { id, moves: text, secs: +secs.toFixed(1), avgFps: Math.round(frames / secs), minFps: Math.round(minFps),
        ep: g.history.some((x) => x.move.flags & 4), promo: g.history.some((x) => x.move.promotion), captures: g.history.filter((x) => x.move.captured).length,
        bytes: saved.bytes, errors: qa.errors.slice() };
    }, id);
    console.log(JSON.stringify(r));
    results.push(r);
  }
};
