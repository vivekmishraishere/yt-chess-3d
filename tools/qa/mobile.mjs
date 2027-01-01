// Phone QA: 390x844 @3x, touch input, portrait layout.
export default async (page, h) => {
  await page.emulate({
    viewport: { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  });
  await page.goto('http://localhost:5200/');
  await h.ready();
  await h.sleep(1500);
  await h.shot('mobile-01-start.png');
  const tapEl = async (sel, text) => {
    const box = await page.evaluate((sel, text) => {
      const el = [...document.querySelectorAll(sel)].find((e) => !text || e.innerText.includes(text));
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, sel, text);
    await page.touchscreen.tap(box.x, box.y);
  };
  await tapEl('.btn.primary', 'Choose arena');
  await h.sleep(1200);
  await tapEl('.arena-card', 'Japan');
  await page.waitForFunction(() => window.app.world.arena?.id === 'japan' && !document.querySelector('.arena-screen .loading:not(.hidden)'), { timeout: 60000 });
  await h.sleep(1500);
  await h.shot('mobile-02-arena-select.png');
  await tapEl('.btn.primary', 'Start game');
  await page.waitForFunction(() => window.qa.idle(), { timeout: 30000 });
  await h.sleep(1800);
  const tapSq = async (sq) => { const p = await page.evaluate((sq) => window.qa.screenOf(sq), sq); await page.touchscreen.tap(p.x, p.y); await h.sleep(300); };
  await tapSq('e2');
  await h.sleep(500);
  await h.shot('mobile-03-selected.png');
  await tapSq('e4');
  await page.waitForFunction(() => window.qa.idle(), { timeout: 30000 });
  await h.sleep(1800);
  await tapSq('d7'); await tapSq('d5');
  await page.waitForFunction(() => window.qa.idle(), { timeout: 30000 });
  await h.sleep(1800);
  await h.shot('mobile-04-after-moves.png');
  await tapEl('.actions .btn', '');
  const res = await page.evaluate(() => ({ moves: window.app.match.game.moveText(), tier: window.app.world.quality.tier, fov: window.app.world.stage.camera.fov,
    overflow: document.querySelector('.actions').scrollWidth > document.querySelector('.actions').clientWidth + 1, errors: window.qa.errors }));
  // Moves sheet
  await page.evaluate(() => document.querySelector('.btn[aria-label="Moves"]').click());
  await h.sleep(500);
  await h.shot('mobile-05-moves-sheet.png');
  console.log('RESULT ' + JSON.stringify(res));
};
