// Arena switch leak check: renderer memory after 1st and 2nd full cycle should match.
export default async (page, h) => {
  await page.goto('http://localhost:5200/');
  await h.ready();
  const r = await page.evaluate(async () => {
    const w = window.app.world;
    const ids = ['esports', 'traditional', 'japan', 'india', 'usa', 'egypt', 'royal', 'shadow'];
    const mem = () => { const m = w.stage.renderer.info.memory; return { geometries: m.geometries, textures: m.textures, programs: w.stage.renderer.info.programs.length }; };
    const cycle = async () => { for (const id of ids) { await w.loadArena(id); await new Promise((r) => setTimeout(r, 400)); } await w.loadArena('traditional'); await new Promise((r) => setTimeout(r, 600)); return mem(); };
    const heap = () => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null;
    const a = await cycle(); const ha = heap();
    const b = await cycle(); const hb = heap();
    const c = await cycle(); const hc = heap();
    return { cycle1: a, cycle2: b, cycle3: c, heapMB: [ha, hb, hc], errors: window.qa.errors };
  });
  console.log('RESULT ' + JSON.stringify(r));
};
