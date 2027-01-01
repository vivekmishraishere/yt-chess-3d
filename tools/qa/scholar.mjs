// QA: Scholar's Mate with REAL mouse clicks through the full UI flow, recorded as a page screencast.
export default async (page, h) => {
  const out = {};
  await page.goto('http://localhost:5200/');
  await h.ready();
  const rec = await page.screencast({ path: 'docs/media/videos/qa-scholars-mate-full-flow.webm' });
  try {
  await h.sleep(1500);
  // Names via typing.
  const inputs = await page.$$('.name-input');
  for (const [i, name] of [[0, 'Vivek'], [1, 'Pratik']]) {
    await inputs[i].click();
    await page.evaluate((el) => el.select(), inputs[i]);
    await page.keyboard.type(name);
  }
  await page.evaluate(() => { const seg = document.querySelector('.seg'); [...seg.children].find((b) => b.textContent === '5 min').click(); });
  await h.sleep(600);
  await page.evaluate(() => [...document.querySelectorAll('.btn.primary')].find((b) => b.textContent.includes('Choose arena')).click());
  await h.sleep(1200);
  await page.evaluate(() => document.querySelectorAll('.arena-card')[6].click()); // Royal Kingdom
  await page.waitForFunction(() => window.app.world.arena?.id === 'royal' && !document.querySelector('.arena-screen .loading:not(.hidden)'), { timeout: 60000 });
  await h.sleep(1500);
  await page.evaluate(() => [...document.querySelectorAll('.btn.primary')].find((b) => b.textContent.includes('Start game')).click());
  await page.waitForFunction(() => window.qa.idle(), { timeout: 30000 });
  await h.sleep(1800);
  const click = async (sq) => {
    const p = await page.evaluate((sq) => window.qa.screenOf(sq), sq);
    await page.mouse.click(p.x, p.y);
    await h.sleep(250);
  };
  const move = async (a, b) => {
    await click(a); await click(b);
    await page.waitForFunction(() => window.qa.idle(), { timeout: 30000 });
    await h.sleep(1700); // let the camera swing to the next player
  };
  for (const [a, b] of [['e2', 'e4'], ['e7', 'e5'], ['f1', 'c4'], ['b8', 'c6'], ['d1', 'h5'], ['g8', 'f6']]) await move(a, b);
  out.beforeMate = await page.evaluate(() => window.app.match.game.moveText());
  await click('h5'); await click('f7');
  await page.waitForFunction(() => window.app.match.game.isOver, { timeout: 10000 });
  out.result = await page.evaluate(() => window.app.match.game.result);
  await page.waitForFunction(() => document.querySelector('.banner'), { timeout: 30000 });
  out.banner = await page.evaluate(() => document.querySelector('.banner').innerText.replace(/\n/g, ' | '));
  await page.waitForFunction(() => window.app.reel.playing, { timeout: 30000 });
  const captions = new Set();
  while (await page.evaluate(() => window.app.reel.playing)) {
    const c = await page.evaluate(() => document.querySelector('.caption:not(.hidden) .ctitle')?.textContent);
    if (c) captions.add(c);
    await h.sleep(300);
  }
  out.captions = [...captions];
  await page.waitForFunction(() => document.querySelector('.end-panel'), { timeout: 30000 });
  await h.sleep(1500);
  await h.shot('qa-scholars-end-panel.png');
  out.endButtons = await page.evaluate(() => [...document.querySelectorAll('.end-panel .btn')].map((b) => b.innerText.trim()));
  // Rematch swaps colours.
  await page.evaluate(() => [...document.querySelectorAll('.end-panel .btn')].find((b) => b.innerText.includes('Rematch')).click());
  await page.waitForFunction(() => window.qa.idle() && window.app.match.game.history.length === 0, { timeout: 30000 });
  await h.sleep(1500);
  out.rematchPlayers = await page.evaluate(() => window.app.match.players.map((p) => `${p.name}:${p.material}`));
  out.clock = await page.evaluate(() => window.app.match.clock?.remaining);
  out.errors = await page.evaluate(() => window.qa.errors);
  } catch (e) { out.failure = String(e.stack || e); await h.shot('qa-failure.png'); }
  finally { await rec.stop(); }
  console.log('RESULT ' + JSON.stringify(out, null, 1));
};
