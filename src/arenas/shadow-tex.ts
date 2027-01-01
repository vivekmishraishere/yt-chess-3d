// Shadow Dungeon — procedural canvas textures (tileable flagstones & ashlar, rune glyphs,
// obsidian dais top with glowing rune channels, lintel rune band, soft glow decals).
import * as THREE from 'three';
import { rng } from './kit';

// ------------------------------------------------------------ periodic value noise
/** Lattice value noise that wraps with integer periods (so textures tile seamlessly). */
class PNoise {
  private t = new Float32Array(65536);
  constructor(seed: number) {
    const r = rng(seed);
    for (let i = 0; i < this.t.length; i++) this.t[i] = r();
  }
  v(x: number, y: number, px: number, py = px): number {
    const xi = Math.floor(x), yi = Math.floor(y);
    let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const x0 = ((xi % px) + px) % px, y0 = ((yi % py) + py) % py;
    const x1 = (x0 + 1) % px, y1 = (y0 + 1) % py;
    const T = this.t;
    const a = T[(y0 & 255) * 256 + (x0 & 255)], b = T[(y0 & 255) * 256 + (x1 & 255)];
    const c = T[(y1 & 255) * 256 + (x0 & 255)], d = T[(y1 & 255) * 256 + (x1 & 255)];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
  fbm(x: number, y: number, px: number, oct: number, py = px): number {
    let s = 0, a = 0.5, n = 0;
    for (let o = 0; o < oct; o++) {
      s += a * this.v(x, y, px, py); n += a;
      x *= 2; y *= 2; px *= 2; py *= 2; a *= 0.5;
    }
    return s / n;
  }
}

const hash2 = (i: number, j: number, s = 0) => {
  let h = Math.imul(i * 374761393 + j * 668265263 + s * 2147483647, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const clamp255 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function tex(c: HTMLCanvasElement, srgb: boolean, repeat = 1, wrap = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

export interface SurfaceSet { map: THREE.Texture; bump: THREE.Texture; rough?: THREE.Texture; emissive?: THREE.Texture }

// ------------------------------------------------------------------ flagstones
/**
 * Irregular (Voronoi) dark flagstone floor, tileable over `units` world units.
 * Includes damp patches (roughness map) and faint glowing cracks (emissive map).
 */
export function flagstoneTextures(size: number, units = 8): SurfaceSet {
  const pn = new PNoise(11);
  const C = 6; // cells per tile
  const col = makeCanvas(size, size), hgt = makeCanvas(size, size), rgh = makeCanvas(size, size), emi = makeCanvas(size, size);
  const cc = col.getContext('2d')!, hc = hgt.getContext('2d')!, rc = rgh.getContext('2d')!, ec = emi.getContext('2d')!;
  const ci = cc.createImageData(size, size), hi = hc.createImageData(size, size);
  const ri = rc.createImageData(size, size), ei = ec.createImageData(size, size);
  // Jittered cell points.
  const jx = new Float32Array(C * C), jy = new Float32Array(C * C);
  for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) {
    jx[j * C + i] = 0.18 + hash2(i, j, 1) * 0.64;
    jy[j * C + i] = 0.18 + hash2(i, j, 2) * 0.64;
  }
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const u = (px / size) * C, v = (py / size) * C;
      const x = (px / size) * units, y = (py / size) * units;
      // Slight domain warp so the stone edges are not perfectly straight.
      const wu = u + (pn.v(x * 3, y * 3, units * 3) - 0.5) * 0.12;
      const wv = v + (pn.v(x * 3 + 17, y * 3, units * 3) - 0.5) * 0.12;
      const cx = Math.floor(wu), cy = Math.floor(wv);
      let f1 = 9, f2 = 9, id = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const gi = cx + di, gj = cy + dj;
        const wi = ((gi % C) + C) % C, wj = ((gj % C) + C) % C;
        const k = wj * C + wi;
        const dx = gi + jx[k] - wu, dy = gj + jy[k] - wv;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < f1) { f2 = f1; f1 = d; id = k; } else if (d < f2) f2 = d;
      }
      const e = (f2 - f1) * (units / C); // ~ distance to stone edge in world units
      const mortar = 1 - sstep(0.025, 0.06, e);
      const bevel = sstep(0.03, 0.2, e);
      const tint = hash2(id, 7, 3);
      const grain = pn.fbm(x * 2, y * 2, units * 2, 4);
      const fine = pn.v(x * 18, y * 18, units * 18);
      const damp = sstep(0.56, 0.66, pn.fbm(x * 0.5 + 3, y * 0.5, units * 0.5, 3));
      // Stone colour (sRGB), cool blue-grey.
      let r = 34 + tint * 22, g = 33 + tint * 20, b = 44 + tint * 24;
      const shade = (0.72 + grain * 0.55) * (0.9 + fine * 0.2) * (0.62 + 0.38 * bevel) * (1 - damp * 0.35);
      r *= shade; g *= shade; b *= shade;
      // Cracks only in some stones.
      let crack = 0, halo = 0;
      if (hash2(id, 3, 9) < 0.14) {
        const n = pn.fbm(x * 1.25 + tint * 4, y * 1.25, units * 1.25, 2);
        const ridge = 1 - Math.abs(2 * n - 1);
        crack = sstep(0.965, 0.99, ridge) * bevel;
        halo = Math.pow(sstep(0.88, 0.99, ridge), 2) * bevel;
      }
      r = r * (1 - mortar) + 11 * mortar; g = g * (1 - mortar) + 10 * mortar; b = b * (1 - mortar) + 16 * mortar;
      r *= 1 - crack * 0.6; g *= 1 - crack * 0.5; b *= 1 - crack * 0.3;
      const k = (py * size + px) * 4;
      ci.data[k] = clamp255(r); ci.data[k + 1] = clamp255(g); ci.data[k + 2] = clamp255(b); ci.data[k + 3] = 255;
      const h = (0.55 + grain * 0.3 + fine * 0.08) * bevel * (1 - mortar) - crack * 0.25;
      hi.data[k] = hi.data[k + 1] = hi.data[k + 2] = clamp255(h * 255); hi.data[k + 3] = 255;
      const rough = (0.8 - grain * 0.12) * (1 - damp * 0.45) + mortar * 0.2;
      ri.data[k] = ri.data[k + 1] = ri.data[k + 2] = clamp255(rough * 255); ri.data[k + 3] = 255;
      ei.data[k] = clamp255(crack * 70 + halo * 18);
      ei.data[k + 1] = clamp255(crack * 190 + halo * 50);
      ei.data[k + 2] = clamp255(crack * 255 + halo * 140);
      ei.data[k + 3] = 255;
    }
  }
  cc.putImageData(ci, 0, 0); hc.putImageData(hi, 0, 0); rc.putImageData(ri, 0, 0); ec.putImageData(ei, 0, 0);
  return { map: tex(col, true), bump: tex(hgt, false), rough: tex(rgh, false), emissive: tex(emi, true) };
}

// --------------------------------------------------------------------- ashlar
/** Rough ashlar block wall, tileable over `units` world units (box-projected UVs in world units). */
export function ashlarTextures(size: number, units = 4, tone: [number, number, number] = [44, 42, 54]): SurfaceSet {
  const pn = new PNoise(23);
  const R = rng(5);
  const rowH = 0.5, rows = Math.round(units / rowH);
  const rowsBreaks: number[][] = [];
  for (let r = 0; r < rows; r++) {
    const nb = 3 + Math.floor(R() * 2);
    const ws = Array.from({ length: nb }, () => 0.7 + R() * 0.8);
    const sum = ws.reduce((a, b) => a + b, 0);
    const off = R() * units;
    const br: number[] = [];
    let acc = off;
    for (const w of ws) { br.push(acc % units); acc += (w / sum) * units; }
    br.sort((a, b) => a - b);
    rowsBreaks.push(br);
  }
  const col = makeCanvas(size, size), hgt = makeCanvas(size, size);
  const cc = col.getContext('2d')!, hc = hgt.getContext('2d')!;
  const ci = cc.createImageData(size, size), hi = hc.createImageData(size, size);
  for (let py = 0; py < size; py++) {
    const y = (py / size) * units;
    const row = Math.min(rows - 1, Math.floor(y / rowH));
    const yy = y - row * rowH;
    const br = rowsBreaks[row];
    for (let px = 0; px < size; px++) {
      const x = (px / size) * units;
      // Find the block containing x (breaks wrap around the tile).
      let start = br[br.length - 1] - units, end = br[0], bi = br.length - 1;
      for (let i = 0; i < br.length; i++) {
        if (x >= br[i]) { start = br[i]; end = i + 1 < br.length ? br[i + 1] : br[0] + units; bi = i; }
      }
      const chip = (pn.v(x * 9, y * 9, units * 9) - 0.5) * 0.05;
      const e = Math.min(x - start, end - x, yy, rowH - yy) + chip;
      const mortar = 1 - sstep(0.012, 0.035, e);
      const bevel = sstep(0.02, 0.09, e);
      const id = row * 8 + bi;
      const tint = hash2(id, 5, 1);
      const grain = pn.fbm(x * 3, y * 3, units * 3, 4);
      const fine = pn.v(x * 24, y * 24, units * 24);
      const streak = pn.fbm(x * 2, y * 0.25, units * 2, 3, units * 0.25);
      const shade = (0.7 + grain * 0.6) * (0.9 + fine * 0.2) * (0.7 + 0.3 * bevel) * (0.75 + streak * 0.4);
      let r = (tone[0] - 10 + tint * 20) * shade, g = (tone[1] - 10 + tint * 18) * shade, b = (tone[2] - 10 + tint * 22) * shade;
      r = r * (1 - mortar) + 12 * mortar; g = g * (1 - mortar) + 11 * mortar; b = b * (1 - mortar) + 17 * mortar;
      const k = (py * size + px) * 4;
      ci.data[k] = clamp255(r); ci.data[k + 1] = clamp255(g); ci.data[k + 2] = clamp255(b); ci.data[k + 3] = 255;
      const h = (0.5 + grain * 0.4 + fine * 0.1) * bevel * (1 - mortar);
      hi.data[k] = hi.data[k + 1] = hi.data[k + 2] = clamp255(h * 255); hi.data[k + 3] = 255;
    }
  }
  cc.putImageData(ci, 0, 0); hc.putImageData(hi, 0, 0);
  return { map: tex(col, true), bump: tex(hgt, false) };
}

// ---------------------------------------------------------------------- runes
type Stroke = ['l', number, number, number, number] | ['a', number, number, number, number, number] | ['c', number, number, number];
const P = Math.PI;
/** Original rune glyphs, strokes in a [-1,1] box (y up). */
const GLYPHS: Stroke[][] = [
  [['l', 0, -1, 0, 1], ['l', 0, 0.35, 0.62, 0.92], ['l', 0, -0.3, -0.62, -0.88]],
  [['c', 0, 0, 0.42], ['l', -0.92, 0, 0.92, 0], ['l', 0, 0.42, 0, 1]],
  [['l', -0.75, -0.9, 0, 0.9], ['l', 0, 0.9, 0.75, -0.9], ['a', 0, -0.9, 0.42, 0, P]],
  [['l', 0, 1, 0.7, 0], ['l', 0.7, 0, 0, -1], ['l', 0, -1, -0.7, 0], ['l', -0.7, 0, 0, 1], ['l', 0, -0.45, 0, 0.45]],
  [['a', 0.1, 0.25, 0.6, P * 0.5, P * 1.5], ['l', 0.1, -1, 0.1, 1], ['l', 0.1, -0.55, 0.65, -0.95]],
  [['l', -0.7, 0.9, 0.7, 0.45], ['l', 0.7, 0.45, -0.7, -0.15], ['l', -0.7, -0.15, 0.7, -0.75], ['l', 0, -1, 0, -0.45]],
  [['a', 0, -0.55, 1.0, P * 0.2, P * 0.8], ['a', 0, 0.55, 1.0, P * 1.2, P * 1.8], ['c', 0, 0, 0.2]],
  [['l', 0, -1, 0, 0.9], ['l', -0.65, 0.95, -0.65, 0.2], ['l', 0.65, 0.95, 0.65, 0.2], ['a', 0, 0.2, 0.65, P, 2 * P]],
  [['l', -0.7, 0.9, 0.7, 0.9], ['l', 0.7, 0.9, -0.7, -0.9], ['l', -0.7, -0.9, 0.7, -0.9], ['l', -0.35, 0, 0.35, 0]],
  [['a', 0, 0, 0.8, P * 0.25, P * 1.75], ['a', 0.15, 0, 0.42, P * 1.6, P * 2.9], ['l', 0.56, 0.56, 0.95, 0.95]],
];
export const GLYPH_COUNT = GLYPHS.length;

/** Draw glyph `g` centred at (cx,cy) with half-size `s` (canvas y down) and rotation. */
export function drawGlyph(ctx: CanvasRenderingContext2D, g: number, cx: number, cy: number, s: number, rot = 0) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.scale(s, -s);
  ctx.lineWidth = ctx.lineWidth / s;
  ctx.beginPath();
  for (const st of GLYPHS[g % GLYPHS.length]) {
    if (st[0] === 'l') { ctx.moveTo(st[1], st[2]); ctx.lineTo(st[3], st[4]); }
    else if (st[0] === 'a') { ctx.moveTo(st[1] + Math.cos(st[4]) * st[3], st[2] + Math.sin(st[4]) * st[3]); ctx.arc(st[1], st[2], st[3], st[4], st[5]); }
    else { ctx.moveTo(st[1] + st[3], st[2]); ctx.arc(st[1], st[2], st[3], 0, Math.PI * 2); }
  }
  ctx.stroke();
  ctx.restore();
}

/** Glyph atlas: 5x2 cells, white strokes with a soft glow on transparent. */
export function runeAtlas(cell = 128): { texture: THREE.CanvasTexture; cols: number; rows: number } {
  const cols = 5, rows = 2;
  const c = makeCanvas(cols * cell, rows * cell);
  const g = c.getContext('2d')!;
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = '#ffffff';
  for (let i = 0; i < GLYPHS.length; i++) {
    const cx = (i % cols + 0.5) * cell, cy = (Math.floor(i / cols) + 0.5) * cell;
    g.shadowColor = 'rgba(255,255,255,1)';
    g.shadowBlur = cell * 0.12;
    g.globalAlpha = 0.6; g.lineWidth = cell * 0.09;
    drawGlyph(g, i, cx, cy, cell * 0.3);
    g.shadowBlur = 0;
    g.globalAlpha = 1; g.lineWidth = cell * 0.045;
    drawGlyph(g, i, cx, cy, cell * 0.3);
  }
  const t = tex(c, true, 1, false);
  return { texture: t, cols, rows };
}

/** Horizontal band of glyphs between two engraved lines (for the gate lintel / pillar strips). */
export function runeBand(w: number, h: number, count: number, seed: number, vertical = false): THREE.CanvasTexture {
  const c = makeCanvas(vertical ? h : w, vertical ? w : h);
  const g = c.getContext('2d')!;
  if (vertical) { g.translate(h, 0); g.rotate(Math.PI / 2); }
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = '#ffffff';
  const pass = (blur: number, alpha: number, lw: number) => {
    g.shadowColor = '#ffffff'; g.shadowBlur = blur; g.globalAlpha = alpha; g.lineWidth = lw;
    g.beginPath(); g.moveTo(h * 0.2, h * 0.1); g.lineTo(w - h * 0.2, h * 0.1); g.moveTo(h * 0.2, h * 0.9); g.lineTo(w - h * 0.2, h * 0.9); g.stroke();
    const R2 = rng(seed);
    for (let i = 0; i < count; i++) drawGlyph(g, Math.floor(R2() * GLYPH_COUNT), ((i + 0.5) / count) * w, h / 2, h * 0.27);
  };
  pass(h * 0.18, 0.55, h * 0.07);
  pass(0, 1, h * 0.032);
  return tex(c, true, 1, false);
}

// ------------------------------------------------------------------ dais top
/**
 * Obsidian dais top (octagon, `span` world units across) with engraved rune channels.
 * Returns colour + emissive (the glowing channels) maps. Canvas top = -z (black's side).
 */
export function daisTopTextures(size: number, span: number, apothem: number): { map: THREE.Texture; emissive: THREE.Texture } {
  const pn = new PNoise(77);
  const col = makeCanvas(size, size), emi = makeCanvas(size, size);
  const cc = col.getContext('2d')!, ec = emi.getContext('2d')!;
  // Base: polished obsidian with faint violet clouding.
  const img = cc.createImageData(size, size);
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const x = (px / size) * 8, y = (py / size) * 8;
    const n = pn.fbm(x, y, 8, 4);
    const k = (py * size + px) * 4;
    img.data[k] = clamp255(10 + n * 14); img.data[k + 1] = clamp255(9 + n * 10); img.data[k + 2] = clamp255(18 + n * 22); img.data[k + 3] = 255;
  }
  cc.putImageData(img, 0, 0);
  ec.fillStyle = '#000'; ec.fillRect(0, 0, size, size);
  const ppu = size / span; // pixels per world unit
  const C = size / 2;
  const oct = (a: number) => {
    const r = a / Math.cos(Math.PI / 8);
    const pts: [number, number][] = [];
    for (let i = 0; i < 8; i++) {
      const t = Math.PI / 8 + (i * Math.PI) / 4;
      pts.push([C + Math.cos(t) * r * ppu, C + Math.sin(t) * r * ppu]);
    }
    return pts;
  };
  const drawPoly = (g: CanvasRenderingContext2D, pts: [number, number][]) => {
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.stroke();
  };
  const ringA = 5.3, ringB = 6.2, ringM = (ringA + ringB) / 2;
  const channels = (g: CanvasRenderingContext2D, lw: number) => {
    g.lineWidth = lw * ppu;
    drawPoly(g, oct(ringA)); drawPoly(g, oct(ringB));
    drawPoly(g, oct(apothem - 0.25));
    // Radial channels from the board edge out to the rim on the axes and diagonals.
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const t = (i * Math.PI) / 4;
      const r0 = i % 2 === 0 ? 4.85 : 6.75, r1 = (apothem - 0.25) / (i % 2 === 0 ? 1 : Math.cos(Math.PI / 8)) - 0.05;
      if (i % 2 === 0) { g.moveTo(C + Math.cos(t) * ringB * ppu, C + Math.sin(t) * ringB * ppu); g.lineTo(C + Math.cos(t) * r1 * ppu, C + Math.sin(t) * r1 * ppu); }
      else { g.moveTo(C + Math.cos(t) * r0 * ppu, C + Math.sin(t) * r0 * ppu); g.lineTo(C + Math.cos(t) * r1 * ppu, C + Math.sin(t) * r1 * ppu); }
    }
    g.stroke();
    // Small circles at the diagonals.
    for (let i = 0; i < 4; i++) {
      const t = Math.PI / 4 + (i * Math.PI) / 2;
      g.beginPath(); g.arc(C + Math.cos(t) * 7.05 * ppu, C + Math.sin(t) * 7.05 * ppu, 0.22 * ppu, 0, Math.PI * 2); g.stroke();
    }
    // Rune glyphs marching around the ring (along the octagon sides).
    const pts = oct(ringM);
    let gi = 0;
    for (let s = 0; s < 8; s++) {
      const [x0, y0] = pts[s], [x1, y1] = pts[(s + 1) % 8];
      const len = Math.hypot(x1 - x0, y1 - y0);
      const n = Math.max(2, Math.floor(len / (0.8 * ppu)));
      const ang = Math.atan2(y1 - y0, x1 - x0);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        drawGlyph(g, (gi++ * 7 + s) % GLYPH_COUNT, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 0.22 * ppu, ang);
      }
    }
  };
  // Colour map: engraved (dark, slightly blue) grooves.
  cc.lineCap = 'round'; cc.lineJoin = 'round';
  cc.strokeStyle = 'rgba(40,70,140,0.9)';
  channels(cc, 0.06);
  // Emissive: glow halo + bright core.
  ec.lineCap = 'round'; ec.lineJoin = 'round';
  ec.shadowColor = '#2f7bff'; ec.shadowBlur = 0.25 * ppu;
  ec.strokeStyle = 'rgba(40,100,255,0.5)';
  channels(ec, 0.07);
  ec.shadowBlur = 0;
  ec.strokeStyle = '#7fd8ff';
  channels(ec, 0.025);
  const map = tex(col, true, 1, false);
  const emissive = tex(emi, true, 1, false);
  return { map, emissive };
}

// ---------------------------------------------------------------- glow decals
/** Soft radial glow (white→transparent), used for floor light pools and portal haze. */
export function radialGlow(size = 256, falloff = 2.2): THREE.CanvasTexture {
  const c = makeCanvas(size, size);
  const g = c.getContext('2d')!;
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (x + 0.5) / size * 2 - 1, dy = (y + 0.5) / size * 2 - 1;
    const d = Math.min(1, Math.sqrt(dx * dx + dy * dy));
    const a = Math.pow(1 - d, falloff);
    const k = (y * size + x) * 4;
    img.data[k] = img.data[k + 1] = img.data[k + 2] = 255;
    img.data[k + 3] = clamp255(a * 255);
  }
  g.putImageData(img, 0, 0);
  return tex(c, true, 1, false);
}

/** Vertical haze gradient: bright at the bottom, fading up and to the sides. */
export function hazeGradient(w = 128, h = 128): THREE.CanvasTexture {
  const c = makeCanvas(w, h);
  const g = c.getContext('2d')!;
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = (x + 0.5) / w, v = 1 - (y + 0.5) / h;
    const side = Math.pow(Math.sin(u * Math.PI), 1.5);
    const a = Math.pow(1 - v, 2.2) * side;
    const k = (y * w + x) * 4;
    img.data[k] = img.data[k + 1] = img.data[k + 2] = 255;
    img.data[k + 3] = clamp255(a * 255);
  }
  g.putImageData(img, 0, 0);
  return tex(c, true, 1, false);
}
