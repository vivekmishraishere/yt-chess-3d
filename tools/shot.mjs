// Headless Chrome driver for UI screenshots / QA (uses the locally installed Google Chrome).
// Usage: node tools/shot.mjs <script.mjs>   — the script default-exports async (page, helpers) => {}
import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const [, , scriptPath, w = '1440', hgt = '900', dpr = '2'] = process.argv;
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-unsafe-swiftshader'],
  defaultViewport: { width: +w, height: +hgt, deviceScaleFactor: +dpr },
});
const page = await browser.newPage();
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
const helpers = {
  logs,
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  shot: (name) => page.screenshot({ path: resolve('docs/media', name) }),
  ready: () => page.waitForFunction(() => !!window.qa && !!document.querySelector('.start-screen.show'), { timeout: 60000 }),
};
try {
  const mod = await import(pathToFileURL(resolve(scriptPath)).href);
  await mod.default(page, helpers);
} finally {
  console.log(logs.filter((l) => !l.startsWith('[debug]')).join('\n'));
  await browser.close();
}
