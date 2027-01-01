import './ui/styles.css';
import './arenas/all';
import { App } from './app/App';

const canvas = document.getElementById('scene') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLElement;

function fail(msg: string) {
  ui.innerHTML = `<div class="screen show"><div class="panel modal" style="pointer-events:auto"><h3>Can't start Chess Realms</h3><p>${msg}</p></div></div>`;
}

const gl = document.createElement('canvas').getContext('webgl2');
if (!gl) {
  fail('Your browser does not support WebGL 2, which is required for the 3D board. Try an up-to-date Chrome, Edge, Firefox or Safari.');
} else {
  const app = new App(canvas, ui);
  (window as unknown as { app: App }).app = app;
  if (import.meta.env.DEV) void import('./debug/qa').then((m) => m.installQa(app));
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); fail('The graphics context was lost. Please reload the page.'); });
  app.boot().catch((e) => { console.error(e); fail(String(e?.message ?? e)); });
}
