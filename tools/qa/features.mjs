// Phase 5 QA: long game to threefold, undo, resign, draw offer, settings persistence, top-down, timeout.
export default async (page, h) => {
  const R = {};
  const step = async (name, fn) => {
    try { R[name] = await fn(); } catch (e) { R[name] = { FAIL: String(e.message || e) }; }
  };
  const idle = () => page.waitForFunction(() => window.qa.idle(), { timeout: 60000 });
  const clickBtn = (text, scope = '') => page.evaluate((text, scope) => {
    const b = [...document.querySelectorAll(`${scope} .btn`)].find((x) => x.innerText.trim().includes(text) && !x.disabled);
    if (!b) throw new Error('no button ' + text);
    b.click();
  }, text, scope);
  await page.goto('http://localhost:5200/');
  await h.ready();
  await page.evaluate(async () => { const { settings } = await import('/src/app/settings.ts'); settings.set('clock', 10); settings.set('cinematics', true); });

  await step('longGameThreefold', async () => {
    await page.evaluate(() => window.qa.start('india'));
    await idle();
    const t0 = Date.now();
    const text = await page.evaluate(() => window.qa.play(...window.qa.LONG_THREEFOLD));
    await page.waitForFunction(() => document.querySelector('.end-panel'), { timeout: 60000 });
    await h.sleep(800);
    await h.shot('qa-long-game-threefold.png');
    return await page.evaluate((text, secs) => ({ plies: window.app.match.game.history.length, result: window.app.match.game.result,
      banner: document.querySelector('.banner')?.innerText.replace(/\n+/g, ' | '), lastMoves: text.split(' ').slice(-9).join(' '), secs }), text, (Date.now() - t0) / 1000);
  });

  await step('undo', async () => {
    await page.evaluate(() => window.qa.start('traditional'));
    await idle();
    await page.evaluate(() => window.qa.play('e4', 'e5', 'Nf3'));
    await h.sleep(1500);
    const before = await page.evaluate(() => ({ n: window.app.match.game.history.length, clocks: [...window.app.match.clock.remaining] }));
    await clickBtn('Undo', '.hud');
    await h.sleep(600);
    const afterBtn = await page.evaluate(() => ({ n: window.app.match.game.history.length, fen: window.app.match.game.pos.fen(), turn: window.app.match.turn }));
    await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control');
    await h.sleep(600);
    const afterKey = await page.evaluate(() => ({ n: window.app.match.game.history.length, moves: window.app.match.game.moveText(), pieces3D: window.app.world.pieces.all().length }));
    return { before, afterBtn, afterKey };
  });

  await step('drawDeclineThenAccept', async () => {
    await clickBtn('Offer draw', '.hud');
    await h.sleep(500);
    await h.shot('qa-draw-offer-modal.png');
    const text = await page.evaluate(() => document.querySelector('.modal p').innerText);
    await clickBtn('Decline', '.modal');
    await h.sleep(500);
    const toast = await page.evaluate(() => [...document.querySelectorAll('.toast')].map((t) => t.innerText));
    await clickBtn('Offer draw', '.hud');
    await h.sleep(500);
    await clickBtn('Accept draw', '.modal');
    await page.waitForFunction(() => window.app.match.game.isOver, { timeout: 10000 });
    return { text, toast, result: await page.evaluate(() => window.app.match.game.result) };
  });

  await step('resign', async () => {
    await page.waitForFunction(() => document.querySelector('.end-panel'), { timeout: 60000 });
    await page.evaluate(() => window.qa.start('egypt'));
    await idle();
    await page.evaluate(() => window.qa.play('d4'));
    await h.sleep(1500);
    await clickBtn('Resign', '.hud');
    await h.sleep(500);
    const text = await page.evaluate(() => document.querySelector('.modal p').innerText);
    await clickBtn('Resign', '.modal');
    await page.waitForFunction(() => document.querySelector('.banner'), { timeout: 20000 });
    await h.sleep(1200);
    await h.shot('qa-resign-banner.png');
    return { text, result: await page.evaluate(() => window.app.match.game.result), banner: await page.evaluate(() => document.querySelector('.banner').innerText.replace(/\n+/g, ' | ')) };
  });

  await step('timeoutFlag', async () => {
    await page.evaluate(() => window.qa.start('usa'));
    await idle();
    await page.evaluate(() => { window.app.match.clock.remaining[0] = 1500; });
    await page.waitForFunction(() => window.app.match.game.isOver, { timeout: 15000 });
    return await page.evaluate(() => window.app.match.game.result);
  });

  await step('cinematicsOffAndSkip', async () => {
    await page.evaluate(() => window.qa.start('japan'));
    await idle();
    await page.evaluate(async () => { const { settings } = await import('/src/app/settings.ts'); settings.set('cinematics', false); });
    let sawDirector = false;
    await page.evaluate(() => window.qa.play('e4', 'd5'));
    const p = page.evaluate(() => window.qa.play('exd5'));
    for (let i = 0; i < 10; i++) { if (await page.evaluate(() => window.app.director.running)) sawDirector = true; await h.sleep(100); }
    await p;
    await page.evaluate(async () => { const { settings } = await import('/src/app/settings.ts'); settings.set('cinematics', true); });
    // Skip with Space
    await page.evaluate(() => window.qa.play('Qxd5'.replace('Q', 'Q')).catch(() => null));
    await idle();
    await page.evaluate(() => window.qa.fire('Nc3'));
    await idle();
    await page.evaluate(() => window.qa.fire('Qxa2'));
    await page.waitForFunction(() => window.app.director.running, { timeout: 5000 });
    const t0 = Date.now();
    await page.keyboard.press('Space');
    await idle();
    const skipMs = Date.now() - t0;
    return { directorRanWithCinematicsOff: sawDirector, skipMs, moves: await page.evaluate(() => window.app.match.game.moveText()), sync: await page.evaluate(() => window.app.world.pieces.all().length === [...window.app.match.game.pos.board].filter(Boolean).length) };
  });

  await step('topDownAndRotateKeys', async () => {
    await page.keyboard.press('KeyT');
    await h.sleep(1300);
    await h.shot('qa-top-down.png');
    const td = await page.evaluate(() => ({ topDown: window.app.world.rig.topDown, polar: Math.acos((window.app.world.stage.camera.position.y - 0.2) / window.app.world.stage.camera.position.distanceTo(window.app.world.rig.controls.target)) }));
    await page.keyboard.press('KeyT');
    await h.sleep(1100);
    await page.keyboard.press('KeyR');
    const rot = await page.evaluate(async () => (await import('/src/app/settings.ts')).settings.get().autoRotate);
    await page.keyboard.press('KeyR');
    return { td, autoRotateAfterR: rot };
  });

  await step('settingsPersist', async () => {
    await page.evaluate(async () => { const { settings } = await import('/src/app/settings.ts'); settings.set('masterVolume', 0.42); settings.set('quality', 'medium'); settings.set('muted', true); });
    await page.reload();
    await h.ready();
    const s = await page.evaluate(async () => { const st = (await import('/src/app/settings.ts')).settings.get(); return { vol: st.masterVolume, q: st.quality, muted: st.muted, tier: window.app.world.quality.tier, lastArena: st.lastArena }; });
    await page.evaluate(async () => { const { settings } = await import('/src/app/settings.ts'); settings.set('masterVolume', 0.8); settings.set('quality', 'auto'); settings.set('muted', false); });
    return s;
  });
  R.errors = await page.evaluate(() => window.qa.errors);
  console.log('RESULT ' + JSON.stringify(R, null, 1));
};
