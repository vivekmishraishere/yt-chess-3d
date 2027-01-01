// Royal Kingdom arena: procedural textures (marble floor, carpet, banners, stained glass, painted vault,
// cloth of estate) and prop geometry (armour, chandelier parts, light-shaft material).
import * as THREE from 'three';
import { makePainter } from '../render/textures/procedural';
import { makeCanvas, texFrom } from './egypt-royal-shared';
import { lathe } from './kit';

const lin2s = (c: number) => {
  c = Math.max(0, c);
  const v = c < 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(v * 255)));
};

function mulberry(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- floor
/** 2×2 cream-marble slabs with black cabochon diamonds at the corners. One repeat = 2 slabs. */
export function floorTextures(size: number): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const [c, g] = makeCanvas(size, size);
  const [hc, h] = makeCanvas(size, size);
  const img = g.createImageData(size, size), himg = h.createImageData(size, size);
  const slab = makePainter({ style: 'marble', color: '#ece6da', color2: '#8f8a84', scale: 0.45, seed: 4 });
  const slab2 = makePainter({ style: 'marble', color: '#e6dccb', color2: '#9a8f80', scale: 0.45, seed: 12 });
  const black = makePainter({ style: 'marble', color: '#121314', color2: '#6d6a66', scale: 0.8, seed: 5 });
  const out = new Float32Array(4);
  const half = size / 2;
  const dia = size * 0.11;
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const tx = Math.floor(i / half), ty = Math.floor(j / half);
      const lx = i - tx * half, ly = j - ty * half;
      // distance to nearest slab corner (diamond metric)
      const cx = Math.min(lx, half - lx), cy = Math.min(ly, half - ly);
      const inDiamond = cx + cy < dia;
      const edge = Math.min(lx, ly, half - lx, half - ly);
      const u = (i / size) * 6, v = (j / size) * 6;
      if (inDiamond) black(u, v, out);
      else ((tx + ty) % 2 ? slab2 : slab)(u + tx * 3.1, v + ty * 1.7, out);
      let grout = 1;
      if (!inDiamond && edge < 1.6) grout = 0.72;
      if (Math.abs(cx + cy - dia) < 1.4) grout = 0.6;
      const k = (j * size + i) * 4;
      img.data[k] = lin2s(out[0] * grout); img.data[k + 1] = lin2s(out[1] * grout); img.data[k + 2] = lin2s(out[2] * grout); img.data[k + 3] = 255;
      const hv = grout < 1 ? 60 : 200;
      himg.data[k] = himg.data[k + 1] = himg.data[k + 2] = hv; himg.data[k + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0); h.putImageData(himg, 0, 0);
  return { map: texFrom(c, true), bump: texFrom(hc, false) };
}

// ---------------------------------------------------------------- masonry
/** Running-bond ashlar (3 blocks × 6 courses per repeat) with per-block tone variation + bump. */
export function ashlarTextures(size = 512): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const [c, g] = makeCanvas(size, size);
  const [hc, h] = makeCanvas(size, size);
  const R = mulberry(77);
  const rows = 6, cols = 3, rh = size / rows, cw = size / cols;
  g.fillStyle = '#5e5446'; g.fillRect(0, 0, size, size);
  h.fillStyle = '#202020'; h.fillRect(0, 0, size, size);
  const m = 3;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * cw / 2;
    for (let k = -1; k < cols; k++) {
      const x = k * cw + off, y = r * rh;
      const t = R();
      const base = [176 + t * 30, 162 + t * 26, 140 + t * 22].map((v) => v | 0);
      const gr = g.createLinearGradient(0, y, 0, y + rh);
      gr.addColorStop(0, `rgb(${base[0] + 10},${base[1] + 9},${base[2] + 8})`);
      gr.addColorStop(1, `rgb(${base[0] - 14},${base[1] - 14},${base[2] - 12})`);
      g.fillStyle = gr; g.fillRect(x + m, y + m, cw - 2 * m, rh - 2 * m);
      h.fillStyle = '#c8c8c8'; h.fillRect(x + m, y + m, cw - 2 * m, rh - 2 * m);
      for (let i = 0; i < 120; i++) {
        g.fillStyle = R() < 0.5 ? 'rgba(60,50,40,0.18)' : 'rgba(255,245,225,0.14)';
        g.fillRect(x + m + R() * (cw - 2 * m), y + m + R() * (rh - 2 * m), 1 + R() * 3, 1 + R() * 2);
      }
      if (R() < 0.35) { g.strokeStyle = 'rgba(70,60,50,0.35)'; g.lineWidth = 1; g.beginPath(); const sx = x + R() * cw; g.moveTo(sx, y + m); g.lineTo(sx + (R() - 0.5) * 30, y + rh - m); g.stroke(); }
    }
  }
  return { map: texFrom(c, true), bump: texFrom(hc, false) };
}

// ---------------------------------------------------------------- carpet
/** Crimson runner: gold borders along u edges, lattice motif; v tiles along the length. */
export function carpetTexture(): THREE.CanvasTexture {
  const W = 256, H = 256;
  const [c, g] = makeCanvas(W, H);
  g.fillStyle = '#7d0c18'; g.fillRect(0, 0, W, H);
  const R = mulberry(3);
  for (let i = 0; i < 4000; i++) { g.fillStyle = R() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,80,90,0.06)'; g.fillRect(R() * W, R() * H, 1, 1 + R() * 2); }
  // borders
  for (const x of [0, W - 26]) {
    g.fillStyle = '#c99a3a'; g.fillRect(x, 0, 26, H);
    g.fillStyle = '#5a0710'; g.fillRect(x + 6, 0, 14, H);
    g.fillStyle = '#e2b955';
    for (let y = 0; y < H; y += 16) { g.beginPath(); g.moveTo(x + 13, y); g.lineTo(x + 19, y + 8); g.lineTo(x + 13, y + 16); g.lineTo(x + 7, y + 8); g.fill(); }
  }
  g.fillStyle = '#d9ad4c'; g.fillRect(30, 0, 3, H); g.fillRect(W - 33, 0, 3, H);
  // lattice of small gold quatrefoils
  g.fillStyle = 'rgba(214,166,70,0.55)';
  for (let y = 32; y < H; y += 64) for (const x of [W / 2, W / 2 - 52, W / 2 + 52]) {
    for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2; g.beginPath(); g.arc(x + Math.cos(a) * 6, y + Math.sin(a) * 6, 5, 0, Math.PI * 2); g.fill(); }
  }
  g.strokeStyle = 'rgba(160,30,40,0.6)'; g.lineWidth = 2;
  for (let y = 0; y < H; y += 64) { g.beginPath(); g.moveTo(40, y); g.lineTo(W / 2, y + 32); g.lineTo(W - 40, y); g.stroke(); g.beginPath(); g.moveTo(40, y + 64); g.lineTo(W / 2, y + 32); g.lineTo(W - 40, y + 64); g.stroke(); }
  return texFrom(c, true);
}

// ---------------------------------------------------------------- vault
/** Deep blue painted vault with gold stars (Sainte-Chapelle style). */
export function vaultTexture(): THREE.CanvasTexture {
  const S = 256;
  const [c, g] = makeCanvas(S, S);
  g.fillStyle = '#1a2450'; g.fillRect(0, 0, S, S);
  const R = mulberry(8);
  for (let i = 0; i < 1500; i++) { g.fillStyle = R() < 0.5 ? 'rgba(0,0,20,0.18)' : 'rgba(80,100,170,0.1)'; g.fillRect(R() * S, R() * S, 2, 2); }
  const star = (x: number, y: number, r: number) => {
    g.beginPath();
    for (let k = 0; k < 10; k++) { const a = (k * Math.PI) / 5 - Math.PI / 2; const rr = k % 2 ? r * 0.42 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    g.closePath(); g.fill();
  };
  g.fillStyle = '#e9c066';
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) star(x * 64 + 32 + (y % 2) * 32 - 16, y * 64 + 32, 9);
  return texFrom(c, true);
}

// ---------------------------------------------------------------- banners
/** Atlas of 4 heraldic banners (256×512 each), swallow-tailed via alpha. */
export function bannerAtlas(): THREE.CanvasTexture {
  const W = 1024, H = 512;
  const [c, g] = makeCanvas(W, H);
  g.clearRect(0, 0, W, H);
  const fields = ['#8e0f1f', '#1b2f86', '#8e0f1f', '#1b2f86'];
  for (let k = 0; k < 4; k++) {
    const x0 = k * 256;
    g.save();
    g.beginPath();
    g.moveTo(x0 + 8, 0); g.lineTo(x0 + 248, 0); g.lineTo(x0 + 248, 470); g.lineTo(x0 + 128, 400); g.lineTo(x0 + 8, 470); g.closePath();
    g.clip();
    g.fillStyle = fields[k]; g.fillRect(x0, 0, 256, H);
    // velvet shading
    const sh = g.createLinearGradient(x0, 0, x0 + 256, 0);
    sh.addColorStop(0, 'rgba(0,0,0,0.35)'); sh.addColorStop(0.5, 'rgba(255,255,255,0.06)'); sh.addColorStop(1, 'rgba(0,0,0,0.35)');
    g.fillStyle = sh; g.fillRect(x0, 0, 256, H);
    // gold border
    g.strokeStyle = '#e0b04c'; g.lineWidth = 10;
    g.beginPath(); g.moveTo(x0 + 22, 30); g.lineTo(x0 + 234, 30); g.lineTo(x0 + 234, 440); g.lineTo(x0 + 128, 380); g.lineTo(x0 + 22, 440); g.closePath(); g.stroke();
    g.fillStyle = '#e0b04c';
    const cx = x0 + 128, cy = 200;
    if (k === 0) { // crown
      g.beginPath(); g.moveTo(cx - 70, cy + 40); g.lineTo(cx - 76, cy - 40); g.lineTo(cx - 38, cy - 5); g.lineTo(cx, cy - 60); g.lineTo(cx + 38, cy - 5); g.lineTo(cx + 76, cy - 40); g.lineTo(cx + 70, cy + 40); g.closePath(); g.fill();
      g.fillRect(cx - 74, cy + 46, 148, 18);
      for (const dx of [-76, 0, 76]) { g.beginPath(); g.arc(cx + dx, cy - (dx === 0 ? 66 : 46), 9, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = '#b3162c'; g.beginPath(); g.arc(cx, cy + 14, 10, 0, Math.PI * 2); g.fill();
    } else if (k === 1) { // fleur-de-lis
      g.beginPath();
      g.moveTo(cx, cy - 90); g.bezierCurveTo(cx + 30, cy - 50, cx + 22, cy - 10, cx, cy + 20); g.bezierCurveTo(cx - 22, cy - 10, cx - 30, cy - 50, cx, cy - 90); g.fill();
      for (const s of [-1, 1]) {
        g.beginPath(); g.moveTo(cx + s * 8, cy + 10);
        g.bezierCurveTo(cx + s * 40, cy - 70, cx + s * 100, cy - 20, cx + s * 70, cy + 20);
        g.bezierCurveTo(cx + s * 60, cy - 10, cx + s * 40, cy - 10, cx + s * 14, cy + 30); g.fill();
      }
      g.fillRect(cx - 50, cy + 22, 100, 16);
      g.beginPath(); g.moveTo(cx - 20, cy + 38); g.lineTo(cx + 20, cy + 38); g.lineTo(cx, cy + 90); g.fill();
    } else if (k === 2) { // shield with chevron and lion-ish mark
      g.beginPath(); g.moveTo(cx - 70, cy - 80); g.lineTo(cx + 70, cy - 80); g.lineTo(cx + 70, cy); g.quadraticCurveTo(cx + 66, cy + 70, cx, cy + 100); g.quadraticCurveTo(cx - 66, cy + 70, cx - 70, cy); g.closePath(); g.fill();
      g.fillStyle = '#8e0f1f';
      g.beginPath(); g.moveTo(cx - 60, cy + 30); g.lineTo(cx, cy - 20); g.lineTo(cx + 60, cy + 30); g.lineTo(cx + 60, cy + 55); g.lineTo(cx, cy + 5); g.lineTo(cx - 60, cy + 55); g.closePath(); g.fill();
      for (const [dx, dy] of [[-35, -50], [35, -50], [0, 55]]) { g.beginPath(); g.arc(cx + dx, cy + dy, 11, 0, Math.PI * 2); g.fill(); }
    } else { // radiant sun / star
      for (let r = 0; r < 16; r++) {
        const a = (r / 16) * Math.PI * 2;
        const L = r % 2 ? 62 : 90;
        g.beginPath(); g.moveTo(cx + Math.cos(a - 0.12) * 30, cy + Math.sin(a - 0.12) * 30); g.lineTo(cx + Math.cos(a) * L, cy + Math.sin(a) * L); g.lineTo(cx + Math.cos(a + 0.12) * 30, cy + Math.sin(a + 0.12) * 30); g.fill();
      }
      g.beginPath(); g.arc(cx, cy, 34, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#1b2f86'; g.beginPath(); g.arc(cx, cy, 22, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }
  const t = texFrom(c, true);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// ---------------------------------------------------------------- glass
/** Stained-glass lancet: jewel-coloured leaded cells with medallions. Fully opaque, used as an emissive map. */
export function stainedGlass(seed: number, w = 128, h = 384): THREE.CanvasTexture {
  const [c, g] = makeCanvas(w, h);
  const R = mulberry(seed);
  const palette = ['#1e3fb0', '#0f2a8a', '#b01a2a', '#d9a520', '#1f7a4a', '#5a2a9a', '#2a62c8', '#c43a1a'];
  g.fillStyle = '#0a0a12'; g.fillRect(0, 0, w, h);
  const cell = 14;
  for (let y = 0; y < h; y += cell) {
    for (let x = 0; x < w; x += cell) {
      const col = palette[Math.floor(R() * palette.length)];
      g.fillStyle = col;
      const j = () => (R() - 0.5) * 4;
      g.beginPath();
      g.moveTo(x + 1.5 + j(), y + 1.5 + j()); g.lineTo(x + cell - 1.5 + j(), y + 1.5 + j()); g.lineTo(x + cell - 1.5 + j(), y + cell - 1.5 + j()); g.lineTo(x + 1.5 + j(), y + cell - 1.5 + j());
      g.closePath(); g.fill();
      g.fillStyle = `rgba(255,255,255,${0.05 + R() * 0.15})`; g.fillRect(x + 3, y + 3, 3, 3);
    }
  }
  // medallions
  for (let m = 0; m < 3; m++) {
    const cy = h * (0.22 + m * 0.28), cx = w / 2, r = w * 0.36;
    g.fillStyle = '#0a0a12'; g.beginPath(); g.arc(cx, cy, r + 3, 0, Math.PI * 2); g.fill();
    g.fillStyle = m === 1 ? '#c8202e' : '#1d3db4'; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#e8b830';
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; g.beginPath(); g.arc(cx + Math.cos(a) * r * 0.6, cy + Math.sin(a) * r * 0.6, r * 0.18, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#f2e6c0'; g.beginPath(); g.arc(cx, cy, r * 0.28, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#0a0a12'; g.lineWidth = 2.5; g.beginPath(); g.arc(cx, cy, r * 0.6, 0, Math.PI * 2); g.stroke();
  }
  // lead frame
  g.strokeStyle = '#0a0a12'; g.lineWidth = 5; g.strokeRect(0, 0, w, h);
  const t = texFrom(c, true);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function roseWindow(): THREE.CanvasTexture {
  const S = 512;
  const [c, g] = makeCanvas(S, S);
  const cx = S / 2;
  g.fillStyle = '#0a0a12'; g.fillRect(0, 0, S, S);
  const R = mulberry(41);
  const cols = ['#1e3fb0', '#b01a2a', '#d9a520', '#1f7a4a', '#5a2a9a', '#2a62c8'];
  const rings = [[40, 1, '#f0d070'], [90, 8, ''], [150, 16, ''], [210, 24, ''], [250, 32, '']] as const;
  for (let ri = rings.length - 1; ri >= 0; ri--) {
    const [r, n] = rings[ri];
    const r0 = ri > 0 ? rings[ri - 1][0] : 0;
    for (let k = 0; k < Math.max(1, n); k++) {
      const a0 = (k / Math.max(1, n)) * Math.PI * 2, a1 = ((k + 1) / Math.max(1, n)) * Math.PI * 2;
      g.fillStyle = ri === 0 ? '#f0d070' : cols[(k + ri * 2) % cols.length];
      g.beginPath(); g.arc(cx, cx, r - 3, a0 + 0.02, a1 - 0.02); g.arc(cx, cx, r0 + 3, a1 - 0.02, a0 + 0.02, true); g.closePath(); g.fill();
      g.fillStyle = `rgba(255,255,255,${0.05 + R() * 0.12})`;
      const am = (a0 + a1) / 2, rm = (r + r0) / 2;
      g.beginPath(); g.arc(cx + Math.cos(am) * rm, cx + Math.sin(am) * rm, (r - r0) * 0.18, 0, Math.PI * 2); g.fill();
    }
  }
  // tracery petals
  g.strokeStyle = '#0a0a12'; g.lineWidth = 6;
  for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; g.beginPath(); g.arc(cx + Math.cos(a) * 150, cx + Math.sin(a) * 150, 50, 0, Math.PI * 2); g.stroke(); }
  g.beginPath(); g.arc(cx, cx, 252, 0, Math.PI * 2); g.lineWidth = 8; g.stroke();
  const t = texFrom(c, true);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Lancet outline (rect + round arch) with UVs normalised to the bounds. */
export function lancetGeo(w: number, h: number): THREE.ShapeGeometry {
  const r = w / 2;
  const s = new THREE.Shape();
  s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h - r);
  // pointed (gothic) arch: two arcs meeting at the apex
  s.quadraticCurveTo(r, h - r * 0.2, 0, h);
  s.quadraticCurveTo(-r, h - r * 0.2, -r, h - r);
  s.closePath();
  const g = new THREE.ShapeGeometry(s, 10);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + r) / w, p.getY(i) / h);
  return g;
}

export function lancetPath(cx: number, y0: number, w: number, h: number): THREE.Path {
  const r = w / 2;
  const p = new THREE.Path();
  p.moveTo(cx - r, y0); p.lineTo(cx - r, y0 + h - r);
  p.quadraticCurveTo(cx - r, y0 + h - r * 0.2, cx, y0 + h);
  p.quadraticCurveTo(cx + r, y0 + h - r * 0.2, cx + r, y0 + h - r);
  p.lineTo(cx + r, y0); p.lineTo(cx - r, y0);
  return p;
}

// ---------------------------------------------------------------- cloth of estate
export function estateTexture(): THREE.CanvasTexture {
  const W = 256, H = 512;
  const [c, g] = makeCanvas(W, H);
  const bg = g.createLinearGradient(0, 0, W, 0);
  bg.addColorStop(0, '#4a0610'); bg.addColorStop(0.5, '#8a1020'); bg.addColorStop(1, '#4a0610');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // vertical folds
  for (let x = 0; x < W; x += 32) { const gr = g.createLinearGradient(x, 0, x + 32, 0); gr.addColorStop(0, 'rgba(0,0,0,0.25)'); gr.addColorStop(0.5, 'rgba(255,120,120,0.08)'); gr.addColorStop(1, 'rgba(0,0,0,0.25)'); g.fillStyle = gr; g.fillRect(x, 0, 32, H); }
  // gold diaper pattern
  g.fillStyle = 'rgba(224,176,76,0.5)';
  for (let y = 20; y < H; y += 40) for (let x = 16 + ((y / 40) % 2) * 16; x < W; x += 32) { g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill(); }
  // border & crown
  g.strokeStyle = '#e0b04c'; g.lineWidth = 10; g.strokeRect(10, 10, W - 20, H - 20);
  g.fillStyle = '#e8bb55';
  const cx = W / 2, cy = 140;
  g.beginPath(); g.moveTo(cx - 60, cy + 34); g.lineTo(cx - 66, cy - 34); g.lineTo(cx - 32, cy - 4); g.lineTo(cx, cy - 52); g.lineTo(cx + 32, cy - 4); g.lineTo(cx + 66, cy - 34); g.lineTo(cx + 60, cy + 34); g.closePath(); g.fill();
  g.fillRect(cx - 64, cy + 40, 128, 14);
  for (const dx of [-66, 0, 66]) { g.beginPath(); g.arc(cx + dx, cy - (dx === 0 ? 58 : 40), 8, 0, Math.PI * 2); g.fill(); }
  return texFrom(c, true);
}

// ---------------------------------------------------------------- light shafts
/** Soft additive volumetric-looking beam: bright along the core, fading at silhouettes and towards the floor. */
export function beamMaterial(color: string, intensity: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { uColor: { value: new THREE.Color(color) }, uIntensity: { value: intensity }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vV; varying float vT; varying vec3 vW;
      void main() {
        vT = uv.y;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vW = wp.xyz;
        vec4 mv = viewMatrix * wp;
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uIntensity; uniform float uTime;
      varying vec3 vN; varying vec3 vV; varying float vT; varying vec3 vW;
      void main() {
        float f = abs(dot(normalize(vN), normalize(vV)));
        float core = pow(f, 2.2);
        float len = smoothstep(0.0, 0.55, vT) * (0.55 + 0.45 * vT);
        float dust = 0.85 + 0.15 * sin(vW.y * 3.0 + vW.z * 2.0 + uTime * 0.6);
        gl_FragColor = vec4(uColor * core * len * dust * uIntensity, 1.0);
      }`,
  });
}

/** Radial falloff sprite for floor light pools / glows. */
export function radialTexture(): THREE.CanvasTexture {
  const [c, g] = makeCanvas(128, 128);
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = texFrom(c, true);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// ---------------------------------------------------------------- armour
function bake(g: THREE.BufferGeometry, pos: [number, number, number], rot: [number, number, number] = [0, 0, 0], scale: [number, number, number] = [1, 1, 1]) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale));
  const ng = g.index ? g.toNonIndexed() : g;
  if (ng !== g) g.dispose();
  for (const k of Object.keys(ng.attributes)) if (!['position', 'normal', 'uv'].includes(k)) ng.deleteAttribute(k);
  ng.applyMatrix4(m);
  return ng;
}

function concat(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const total = geos.reduce((s, g) => s + g.attributes.position.count, 0);
  const P = new Float32Array(total * 3), N = new Float32Array(total * 3);
  let o = 0;
  for (const g of geos) {
    if (!g.attributes.normal) g.computeVertexNormals();
    P.set(g.attributes.position.array as Float32Array, o * 3);
    N.set(g.attributes.normal.array as Float32Array, o * 3);
    o += g.attributes.position.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  out.computeBoundingSphere();
  return out;
}

/** Standing suit of plate armour holding a halberd. Base at y=0, ~3.3 tall, facing +z. */
export function armourGeo(): { steel: THREE.BufferGeometry; plume: THREE.BufferGeometry } {
  const parts: THREE.BufferGeometry[] = [];
  const seg = 7;
  for (const s of [-1, 1]) {
    parts.push(bake(new THREE.CylinderGeometry(0.13, 0.11, 0.75, seg), [s * 0.19, 0.5, 0])); // greave
    parts.push(bake(new THREE.SphereGeometry(0.15, seg, 4), [s * 0.19, 0.92, 0.03])); // knee
    parts.push(bake(new THREE.CylinderGeometry(0.16, 0.14, 0.62, seg), [s * 0.19, 1.28, 0])); // cuisse
    parts.push(bake(new THREE.BoxGeometry(0.22, 0.12, 0.42), [s * 0.19, 0.06, 0.07])); // sabaton
    parts.push(bake(new THREE.SphereGeometry(0.24, seg, 5), [s * 0.5, 2.38, 0], [0, 0, 0], [1.1, 0.8, 1.1])); // pauldron
    parts.push(bake(new THREE.CylinderGeometry(0.1, 0.09, 0.9, 6), [s * 0.56, 1.85, 0.02], [0, 0, s * 0.08])); // arm
    parts.push(bake(new THREE.SphereGeometry(0.12, 6, 4), [s * 0.52, 2.0, 0.05])); // couter
  }
  parts.push(bake(new THREE.SphereGeometry(0.11, 6, 4), [-0.6, 1.36, 0.05])); // left gauntlet
  parts.push(bake(new THREE.SphereGeometry(0.11, 6, 4), [0.55, 1.5, 0.12])); // right gauntlet (on halberd)
  // fauld (skirt) and cuirass
  parts.push(bake(lathe([[0.36, 0], [0.44, 0], [0.4, 0.15], [0.34, 0.3]], seg), [0, 1.48, 0]));
  parts.push(bake(lathe([[0, 0], [0.32, 0], [0.36, 0.12], [0.44, 0.45], [0.46, 0.7], [0.36, 0.86], [0.18, 0.92], [0, 0.92]], seg), [0, 1.76, 0], [0, 0, 0], [1, 1, 0.78]));
  parts.push(bake(new THREE.CylinderGeometry(0.12, 0.15, 0.12, seg), [0, 2.72, 0])); // gorget
  // helmet: great helm with visor slit
  parts.push(bake(lathe([[0, 0], [0.2, 0], [0.24, 0.08], [0.25, 0.3], [0.22, 0.42], [0.12, 0.5], [0, 0.52]], seg), [0, 2.76, 0]));
  parts.push(bake(new THREE.BoxGeometry(0.04, 0.4, 0.06), [0, 2.98, 0.24])); // nose ridge
  // halberd
  parts.push(bake(new THREE.CylinderGeometry(0.03, 0.03, 3.6, 6), [0.55, 1.8, 0.12]));
  parts.push(bake(new THREE.BoxGeometry(0.03, 0.42, 0.3), [0.55, 3.38, 0.25]));
  parts.push(bake(new THREE.ConeGeometry(0.05, 0.4, 6), [0.55, 3.8, 0.12]));
  const steel = concat(parts);
  const plume = concat([bake(new THREE.SphereGeometry(0.16, 6, 5), [0, 3.38, -0.05], [0.5, 0, 0], [0.7, 1.4, 1.6])]);
  return { steel, plume };
}

/** Robed marble statue (a crowned figure holding a sceptre), base at 0, ~3.6 tall. */
export function statueGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(bake(lathe([[0, 0], [0.75, 0], [0.7, 0.4], [0.55, 1.4], [0.48, 2.2], [0.56, 2.6], [0.42, 2.85], [0.16, 2.95], [0, 2.95]], 14), [0, 0, 0]));
  parts.push(bake(new THREE.SphereGeometry(0.26, 12, 8), [0, 3.18, 0.02]));
  parts.push(bake(lathe([[0.2, 0], [0.26, 0], [0.28, 0.18], [0.2, 0.12]], 10), [0, 3.36, 0.02])); // crown
  parts.push(bake(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), [0.45, 1.9, 0.35], [0.1, 0, -0.08]));
  parts.push(bake(new THREE.SphereGeometry(0.1, 8, 6), [0.55, 3.1, 0.47]));
  parts.push(bake(new THREE.SphereGeometry(0.15, 8, 6), [0.45, 1.75, 0.38])); // hand
  parts.push(bake(new THREE.SphereGeometry(0.14, 8, 6), [-0.3, 2.0, 0.42])); // other hand
  return concat(parts);
}
