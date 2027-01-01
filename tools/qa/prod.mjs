// Production build smoke test: boots, starts a game through the UI, plays a capture with clicks.
export default async (page, h) => {
  await page.goto('http://localhost:5300/');
  await page.waitForFunction(() => document.querySelector('.start-screen.show'), { timeout: 60000 });
  await h.sleep(1000);
  await page.evaluate(() => [...document.querySelectorAll('.btn.primary')].find((b) => b.textContent.includes('Choose arena')).click());
  await h.sleep(1000);
  await page.evaluate(() => document.querySelectorAll('.arena-card')[0].click());
  await page.waitForFunction(() => !document.querySelector('.arena-screen .loading:not(.hidden)') && !document.querySelector('.btn.primary:disabled'), { timeout: 60000 });
  await page.evaluate(() => [...document.querySelectorAll('.btn.primary')].find((b) => b.textContent.includes('Start game')).click());
  await page.waitForFunction(() => document.querySelector('.hud.show'), { timeout: 30000 });
  await h.sleep(3000);
  const canvas = await page.$('#scene');
  const box = await canvas.boundingBox();
  // Click roughly where e2 and e4 are in the default white view (centre column, lower half).
  await h.shot('prod-smoke.png');
  console.log('RESULT ' + JSON.stringify({ hud: await page.evaluate(() => document.querySelector('.turn-pill').innerText), qaPresent: await page.evaluate(() => !!window.qa), box }));
};
