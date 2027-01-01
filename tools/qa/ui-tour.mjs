// UI tour: captures every screen/state for the deliverables.
export default async (page, h) => {
  await page.goto('http://localhost:5200/');
  await h.ready();
  await h.sleep(2000);
  await h.shot('ui-01-start-screen.png');
  // Pick Diamond vs Obsidian to show the live material preview.
  await page.evaluate(() => {
    const grids = document.querySelectorAll('.mat-grid');
    grids[0].querySelectorAll('.mat-opt')[2].click(); // Diamond
    grids[1].querySelectorAll('.mat-opt')[4].click(); // Obsidian
  });
  await h.sleep(1200);
  await h.shot('ui-02-material-picker-diamond-obsidian.png');
  await page.evaluate(() => {
    const grids = document.querySelectorAll('.mat-grid');
    grids[0].querySelectorAll('.mat-opt')[1].click(); // Gold
    grids[1].querySelectorAll('.mat-opt')[0].click(); // Silver
  });
  await page.evaluate(() => [...document.querySelectorAll('.btn.primary')].find((b) => b.textContent.includes('Choose arena')).click());
  await h.sleep(1500);
  await h.shot('ui-03-arena-select-traditional.png');
  for (const [i, id] of [[2, 'japan'], [7, 'shadow']]) {
    await page.evaluate((i) => document.querySelectorAll('.arena-card')[i].click(), i);
    await page.waitForFunction((id) => window.app.world.arena?.id === id && !document.querySelector('.arena-screen .loading:not(.hidden)'), { timeout: 60000 }, id);
    await h.sleep(1500);
    await h.shot(`ui-04-arena-select-${id}.png`);
  }
  await page.evaluate(() => document.querySelectorAll('.arena-card')[1].click());
  await page.waitForFunction(() => window.app.world.arena?.id === 'traditional' && !document.querySelector('.arena-screen .loading:not(.hidden)'), { timeout: 60000 });
  await page.evaluate(() => [...document.querySelectorAll('.btn.primary')].find((b) => b.textContent.includes('Start game')).click());
  await page.waitForFunction(() => window.app.match && !window.app.match.busy, { timeout: 30000 });
  await h.sleep(2500);
  await h.shot('ui-05-game-hud.png');
  await page.evaluate(() => window.qa.play('e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6'));
  await page.evaluate(() => window.app.match.onSquare(window.qa.sq('b5')));
  await h.sleep(1600);
  await h.shot('ui-06-select-legal-moves.png');
  // Mid-cinematic frames
  await page.evaluate(() => { window.app.match.deselect(); window.qa.fire('Bxc6'); });
  await h.sleep(700);
  await h.shot('ui-07-cinematic-crouch.png');
  await h.sleep(500);
  await h.shot('ui-08-cinematic-slowmo-impact.png');
  await h.sleep(900);
  await h.shot('ui-09-cinematic-shatter.png');
  await page.waitForFunction(() => !window.app.director.running && !window.app.match.busy, { timeout: 30000 });
  await h.sleep(1600);
  await h.shot('ui-10-after-capture-black-side.png');
  await page.evaluate(() => window.app.toggleTopDown());
  await h.sleep(1500);
  await h.shot('ui-11-top-down-2d.png');
  await page.evaluate(() => window.app.toggleTopDown());
  await page.evaluate(() => window.app.openSettings());
  await h.sleep(600);
  await h.shot('ui-12-settings.png');
  await page.keyboard.press('Escape');
  await h.sleep(400);
  // Promotion picker
  await page.evaluate(() => window.qa.start('traditional', 'r3k3/1P6/8/8/8/8/8/4K3 w - - 0 1'));
  await h.sleep(1500);
  await page.evaluate(() => { window.app.match.onSquare(window.qa.sq('b7')); window.app.match.onSquare(window.qa.sq('a8')); });
  await h.sleep(800);
  await h.shot('ui-13-promotion-picker.png');
  await page.evaluate(() => document.querySelector('.promo-opt').click());
  await page.waitForFunction(() => !window.app.director.running && !window.app.match.busy, { timeout: 30000 });
  await h.sleep(1600);
  await h.shot('ui-14-check-toast.png');
};
