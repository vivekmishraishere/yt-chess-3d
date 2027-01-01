// FPS sweep: each arena, High and Low tier, idle play + one capture cinematic. Uses rAF timing.
export default async (page, h) => {
  await page.goto('http://localhost:5200/');
  await h.ready();
  const out = [];
  for (const tier of ['high', 'low']) {
    await page.evaluate(async (tier) => { const { settings } = await import('/src/app/settings.ts'); settings.set('quality', tier); settings.set('clock', 0); }, tier);
    for (const id of ['esports', 'traditional', 'japan', 'india', 'usa', 'egypt', 'royal', 'shadow']) {
      const r = await page.evaluate(async (id) => {
        const qa = window.qa, app = window.app;
        await qa.start(id);
        await qa.until(() => qa.idle());
        const sample = async (ms) => {
          const times = []; let last = performance.now(); let run = true;
          const f = () => { const n = performance.now(); times.push(n - last); last = n; if (run) requestAnimationFrame(f); };
          requestAnimationFrame(f);
          await new Promise((r) => setTimeout(r, ms));
          run = false;
          times.sort((a, b) => a - b);
          const avg = times.reduce((a, b) => a + b, 0) / times.length;
          return { fps: Math.round(1000 / avg), p95ms: +times[Math.floor(times.length * 0.95)].toFixed(1), worstMs: +times.at(-1).toFixed(1) };
        };
        // Orbit slowly while sampling idle play.
        app.world.idleOrbit = true;
        const idle = await sample(3000);
        app.world.idleOrbit = false;
        await qa.play('e4', 'd5');
        const cineP = qa.play('exd5');
        const cine = await sample(2600);
        await cineP;
        const s = app.world.stats();
        return { id, tier: app.world.quality.tier, idle, cine, tris: s.total, calls: s.drawCalls };
      }, id);
      console.log(JSON.stringify(r));
      out.push(r);
    }
  }
  await page.evaluate(async () => { const { settings } = await import('/src/app/settings.ts'); settings.set('quality', 'auto'); });
};
