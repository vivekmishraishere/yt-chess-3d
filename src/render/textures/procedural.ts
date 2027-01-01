// Procedural canvas textures: wood, marble, stone, sand, LED, glass, felt.
import * as THREE from 'three';
import { Simplex } from './noise';

export type RGB = [number, number, number];
/** Painter writes r,g,b (0-1) and height (0-1) into out. */
export type Painter = (x: number, y: number, out: Float32Array) => void;

export const hexToRgb = (hex: string): RGB => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const fract = (x: number) => x - Math.floor(x);

export type PatternStyle = 'wood' | 'marble' | 'stone' | 'sand' | 'solid' | 'led' | 'glass' | 'felt' | 'jade' | 'tile';

export interface PatternSpec {
  style: PatternStyle;
  color: string;
  /** Secondary colour (grain / vein / mortar). */
  color2?: string;
  /** Pattern scale multiplier. */
  scale?: number;
  seed?: number;
}

/** Build a painter in "unit" coordinates (one board square ≈ 1 unit). */
export function makePainter(spec: PatternSpec): Painter {
  const n = new Simplex(spec.seed ?? 7);
  const c1 = hexToRgb(spec.color);
  const c2 = hexToRgb(spec.color2 ?? spec.color);
  const sc = spec.scale ?? 1;
  switch (spec.style) {
    case 'wood':
      return (x, y, o) => {
        x *= sc; y *= sc;
        const warp = n.fbm(x * 0.35, y * 0.08, 3) * 2.2;
        const d = y * 2.2 + warp + n.noise(x * 0.05, y * 0.05) * 3;
        const ring = fract(d * 1.1);
        const ringT = sstep(0.0, 0.25, ring) * (1 - sstep(0.55, 1, ring));
        const grain = n.noise(x * 0.6, y * 38) * 0.5 + 0.5;
        const fleck = n.noise(x * 7, y * 60) > 0.72 ? 0.12 : 0;
        const t = Math.min(1, ringT * 0.45 + grain * 0.35 + fleck + n.fbm(x * 1.5, y * 0.3, 2) * 0.15);
        o[0] = mix(c1[0], c2[0], t); o[1] = mix(c1[1], c2[1], t); o[2] = mix(c1[2], c2[2], t);
        o[3] = 0.5 + grain * 0.3 - ringT * 0.2;
      };
    case 'marble':
    case 'jade':
      return (x, y, o) => {
        x *= sc; y *= sc;
        const turb = n.turbulence(x * 0.7, y * 0.7, 5);
        const v = Math.abs(Math.sin((x * 0.9 + y * 0.6) * 2.2 + turb * 7));
        const vein = Math.pow(1 - v, spec.style === 'jade' ? 3 : 10);
        const cloud = n.fbm(x * 0.5 + 9, y * 0.5, 4) * 0.5 + 0.5;
        const t = Math.min(1, vein * 0.9 + (spec.style === 'jade' ? cloud * 0.45 : cloud * 0.12));
        o[0] = mix(c1[0], c2[0], t); o[1] = mix(c1[1], c2[1], t); o[2] = mix(c1[2], c2[2], t);
        o[3] = 0.6 - vein * 0.15;
      };
    case 'stone':
      return (x, y, o) => {
        x *= sc; y *= sc;
        const base = n.fbm(x * 1.2, y * 1.2, 5) * 0.5 + 0.5;
        const speck = n.noise(x * 22, y * 22) > 0.55 ? 0.18 : 0;
        const crack = Math.pow(1 - Math.abs(n.noise(x * 0.8 + 3, y * 0.8)), 18) * 0.6;
        const t = Math.min(1, base * 0.6 + speck + crack);
        o[0] = mix(c1[0], c2[0], t); o[1] = mix(c1[1], c2[1], t); o[2] = mix(c1[2], c2[2], t);
        o[3] = base * 0.8 - crack * 0.6 + speck;
      };
    case 'sand':
      return (x, y, o) => {
        x *= sc; y *= sc;
        const strata = Math.sin(y * 9 + n.fbm(x * 0.6, y * 0.6, 3) * 3) * 0.5 + 0.5;
        const grain = n.noise(x * 40, y * 40) * 0.5 + 0.5;
        const t = Math.min(1, strata * 0.45 + grain * 0.25 + n.fbm(x, y, 3) * 0.2);
        o[0] = mix(c1[0], c2[0], t); o[1] = mix(c1[1], c2[1], t); o[2] = mix(c1[2], c2[2], t);
        o[3] = 0.5 + grain * 0.4 + strata * 0.1;
      };
    case 'tile':
      return (x, y, o) => {
        x *= sc; y *= sc;
        const gx = fract(x), gy = fract(y);
        const edge = Math.min(gx, gy, 1 - gx, 1 - gy);
        const mortar = 1 - sstep(0.02, 0.05, edge);
        const base = n.fbm(x * 2, y * 2, 3) * 0.5 + 0.5;
        const t = Math.min(1, mortar + base * 0.25);
        o[0] = mix(c1[0], c2[0], t); o[1] = mix(c1[1], c2[1], t); o[2] = mix(c1[2], c2[2], t);
        o[3] = 1 - mortar * 0.8;
      };
    case 'led':
      return (x, y, o) => {
        const g = n.noise(x * 3, y * 3) * 0.04;
        o[0] = c1[0] + g; o[1] = c1[1] + g; o[2] = c1[2] + g;
        o[3] = 0.5;
      };
    case 'glass':
      return (x, y, o) => {
        x *= sc; y *= sc;
        const streak = Math.pow(Math.abs(n.noise(x * 0.4, y * 3)), 3) * 0.35;
        const t = Math.min(1, streak + (n.fbm(x * 0.8, y * 0.8, 3) * 0.5 + 0.5) * 0.25);
        o[0] = mix(c1[0], c2[0], t); o[1] = mix(c1[1], c2[1], t); o[2] = mix(c1[2], c2[2], t);
        o[3] = 0.5;
      };
    case 'felt':
      return (x, y, o) => {
        const f = n.noise(x * 60, y * 60) * 0.06 + n.noise(x * 8, y * 8) * 0.04;
        o[0] = c1[0] + f; o[1] = c1[1] + f; o[2] = c1[2] + f;
        o[3] = 0.5 + f * 4;
      };
    case 'solid':
    default:
      return (x, y, o) => {
        const f = n.fbm(x * sc, y * sc, 3) * 0.04;
        o[0] = c1[0] + f; o[1] = c1[1] + f; o[2] = c1[2] + f;
        o[3] = 0.5;
      };
  }
}

/** Convert linear [0,1] colour components to sRGB bytes. */
const toByte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));

export interface CanvasPair { color: HTMLCanvasElement; height: HTMLCanvasElement }

/**
 * Rasterise a painter. `unitsAcross` = how many painter units span the texture width.
 * Colours are authored in sRGB hex; THREE.Color gives linear, so convert back for the canvas.
 */
export function paint(size: number, unitsAcross: number, painter: Painter, unitsDown = unitsAcross): CanvasPair {
  const w = size, h = Math.max(1, Math.round(size * (unitsDown / unitsAcross)));
  const color = document.createElement('canvas');
  const height = document.createElement('canvas');
  color.width = height.width = w;
  color.height = height.height = h;
  const cctx = color.getContext('2d')!;
  const hctx = height.getContext('2d')!;
  const cimg = cctx.createImageData(w, h);
  const himg = hctx.createImageData(w, h);
  const out = new Float32Array(4);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      painter((i / w) * unitsAcross, (j / h) * unitsDown, out);
      const k = (j * w + i) * 4;
      cimg.data[k] = toByte(linToS(out[0]));
      cimg.data[k + 1] = toByte(linToS(out[1]));
      cimg.data[k + 2] = toByte(linToS(out[2]));
      cimg.data[k + 3] = 255;
      const hv = toByte(out[3]);
      himg.data[k] = himg.data[k + 1] = himg.data[k + 2] = hv;
      himg.data[k + 3] = 255;
    }
  }
  cctx.putImageData(cimg, 0, 0);
  hctx.putImageData(himg, 0, 0);
  return { color, height };
}

function linToS(c: number) {
  c = Math.max(0, c);
  return c < 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

export function canvasTexture(canvas: HTMLCanvasElement, srgb = true, repeat = 1): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

const cache = new Map<string, { map: THREE.Texture; bump: THREE.Texture }>();

/** Cached tileable-ish material textures for generic surfaces (floors, walls, frames). */
export function surfaceTextures(spec: PatternSpec, size = 512, units = 4): { map: THREE.Texture; bump: THREE.Texture } {
  const key = JSON.stringify(spec) + size + ':' + units;
  const hit = cache.get(key);
  if (hit) return hit;
  const p = paint(size, units, makePainter(spec));
  const res = { map: canvasTexture(p.color, true), bump: canvasTexture(p.height, false) };
  cache.set(key, res);
  return res;
}

export function clearTextureCache() {
  for (const v of cache.values()) { v.map.dispose(); v.bump.dispose(); }
  cache.clear();
}

/** Soft round sprite for particles. */
export function spriteTexture(kind: 'dot' | 'petal' | 'ember' | 'square' | 'leaf' | 'spark' | 'rune'): THREE.Texture {
  const key = 'sprite:' + kind;
  const hit = cache.get(key);
  if (hit) return hit.map;
  const s = 64;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, s, s);
  if (kind === 'dot' || kind === 'ember' || kind === 'spark') {
    const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(kind === 'spark' ? 0.15 : 0.35, 'rgba(255,255,255,0.7)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
  } else if (kind === 'petal') {
    g.translate(s / 2, s / 2);
    g.fillStyle = 'white';
    g.beginPath();
    g.moveTo(0, -26);
    g.bezierCurveTo(20, -18, 18, 14, 0, 26);
    g.bezierCurveTo(-18, 14, -20, -18, 0, -26);
    g.fill();
    g.globalCompositeOperation = 'destination-out';
    g.beginPath(); g.arc(0, -27, 5, 0, Math.PI * 2); g.fill();
  } else if (kind === 'leaf') {
    g.translate(s / 2, s / 2);
    g.fillStyle = 'white';
    for (let i = 0; i < 5; i++) {
      g.rotate((Math.PI * 2) / 5);
      g.beginPath(); g.ellipse(0, -12, 7, 13, 0, 0, Math.PI * 2); g.fill();
    }
  } else if (kind === 'square') {
    g.fillStyle = 'white';
    g.fillRect(14, 22, 36, 20);
  } else if (kind === 'rune') {
    g.strokeStyle = 'white';
    g.lineWidth = 4;
    g.lineCap = 'round';
    g.shadowColor = 'white'; g.shadowBlur = 8;
    g.beginPath();
    g.arc(32, 32, 22, 0, Math.PI * 2);
    g.moveTo(32, 14); g.lineTo(32, 50);
    g.moveTo(20, 24); g.lineTo(44, 40);
    g.moveTo(44, 24); g.lineTo(20, 40);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.userData.shared = true;
  cache.set(key, { map: t, bump: t });
  return t;
}
