// Egypt arena landmarks: Giza pyramids, Great Sphinx, obelisks, papyrus columns, pylon, palms, dunes.
import * as THREE from 'three';
import { Simplex } from '../render/textures/noise';
import { GeoBuilder, makeCanvas, smooth, texFrom, type Vec3 } from './egypt-royal-shared';
import { lathe, pyramid } from './kit';

// ------------------------------------------------------------------ textures

const glyphs: ((x: CanvasRenderingContext2D, cx: number, cy: number) => void)[] = [
  // ankh
  (x, cx, cy) => { x.lineWidth = 4; x.beginPath(); x.ellipse(cx, cy - 10, 7, 9, 0, 0, Math.PI * 2); x.moveTo(cx, cy - 1); x.lineTo(cx, cy + 20); x.moveTo(cx - 12, cy + 3); x.lineTo(cx + 12, cy + 3); x.stroke(); },
  // eye of horus
  (x, cx, cy) => { x.lineWidth = 3.5; x.beginPath(); x.ellipse(cx, cy, 15, 6, 0, 0, Math.PI * 2); x.stroke(); x.beginPath(); x.arc(cx, cy, 3.5, 0, Math.PI * 2); x.fill(); x.beginPath(); x.moveTo(cx - 4, cy + 6); x.lineTo(cx - 6, cy + 18); x.moveTo(cx + 4, cy + 6); x.quadraticCurveTo(cx + 12, cy + 20, cx + 2, cy + 18); x.stroke(); },
  // bird
  (x, cx, cy) => { x.beginPath(); x.moveTo(cx - 14, cy + 6); x.quadraticCurveTo(cx - 2, cy - 4, cx + 6, cy - 12); x.lineTo(cx + 12, cy - 14); x.lineTo(cx + 8, cy - 8); x.quadraticCurveTo(cx + 10, cy + 6, cx - 14, cy + 6); x.fill(); x.lineWidth = 2.5; x.beginPath(); x.moveTo(cx - 2, cy + 6); x.lineTo(cx - 4, cy + 16); x.moveTo(cx + 3, cy + 6); x.lineTo(cx + 3, cy + 16); x.stroke(); },
  // water zigzag
  (x, cx, cy) => { x.lineWidth = 3; for (let r = 0; r < 3; r++) { x.beginPath(); for (let k = 0; k <= 8; k++) x.lineTo(cx - 16 + k * 4, cy - 8 + r * 8 + (k % 2) * 4); x.stroke(); } },
  // sun disc with uraeus
  (x, cx, cy) => { x.beginPath(); x.arc(cx, cy, 10, 0, Math.PI * 2); x.fill(); x.lineWidth = 3; x.beginPath(); x.moveTo(cx - 16, cy + 12); x.lineTo(cx + 16, cy + 12); x.stroke(); },
  // feather
  (x, cx, cy) => { x.beginPath(); x.moveTo(cx, cy + 18); x.quadraticCurveTo(cx - 10, cy - 4, cx + 2, cy - 18); x.quadraticCurveTo(cx + 8, cy, cx, cy + 18); x.fill(); },
  // djed pillar
  (x, cx, cy) => { x.fillRect(cx - 4, cy - 16, 8, 34); for (let r = 0; r < 4; r++) x.fillRect(cx - 12, cy - 16 + r * 5, 24, 2.5); },
  // reed / seated figure (abstract)
  (x, cx, cy) => { x.beginPath(); x.arc(cx - 2, cy - 12, 5, 0, Math.PI * 2); x.fill(); x.beginPath(); x.moveTo(cx - 8, cy - 6); x.lineTo(cx + 4, cy - 6); x.lineTo(cx + 6, cy + 6); x.lineTo(cx + 14, cy + 6); x.lineTo(cx + 14, cy + 16); x.lineTo(cx - 8, cy + 16); x.fill(); },
  ];


/** Carved hieroglyph column texture (colour + height) for obelisk faces. */
export function hieroglyphTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const W = 128, H = 1024;
  const [c, g] = makeCanvas(W, H);
  const [hc, h] = makeCanvas(W, H);
  const R = mulberry(17);
  // Granite base with speckles.
  g.fillStyle = '#b98266'; g.fillRect(0, 0, W, H);
  h.fillStyle = '#9a9a9a'; h.fillRect(0, 0, W, H);
  for (let i = 0; i < 2600; i++) {
    const x = R() * W, y = R() * H, s = 0.6 + R() * 1.6;
    const t = R();
    g.fillStyle = t < 0.4 ? 'rgba(70,40,32,0.5)' : t < 0.75 ? 'rgba(235,205,180,0.45)' : 'rgba(40,30,30,0.6)';
    g.fillRect(x, y, s, s);
  }
  // Weathering streaks.
  for (let i = 0; i < 26; i++) {
    const x = R() * W;
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, 'rgba(90,60,40,0)'); gr.addColorStop(1, 'rgba(90,60,40,0.18)');
    g.fillStyle = gr; g.fillRect(x, R() * H * 0.5, 1 + R() * 3, H);
  }
  // Column border lines.
  const carve = (draw: (ctx: CanvasRenderingContext2D) => void) => {
    g.save(); g.translate(1.2, 1.2); g.strokeStyle = 'rgba(255,230,205,0.5)'; g.fillStyle = 'rgba(255,230,205,0.5)'; draw(g); g.restore();
    g.save(); g.strokeStyle = 'rgba(60,30,22,0.9)'; g.fillStyle = 'rgba(60,30,22,0.9)'; draw(g); g.restore();
    h.save(); h.strokeStyle = '#2a2a2a'; h.fillStyle = '#2a2a2a'; draw(h); h.restore();
  };
  carve((x) => { x.lineWidth = 3; x.strokeRect(22, 40, W - 44, H - 60); });
  // Cartouche near the top.
  carve((x) => { x.lineWidth = 3; x.beginPath(); x.roundRect(36, 64, W - 72, 150, 26); x.stroke(); x.beginPath(); x.moveTo(36, 222); x.lineTo(W - 36, 222); x.stroke(); });
  let y = 92;
  for (let i = 0; i < 3; i++) { const gi = Math.floor(R() * glyphs.length); carve((x) => glyphs[gi](x, W / 2, y)); y += 44; }
  y = 270;
  while (y < H - 60) {
    const gi = Math.floor(R() * glyphs.length);
    carve((x) => glyphs[gi](x, W / 2, y));
    y += 46 + R() * 8;
  }
  const map = texFrom(c, true);
  const bump = texFrom(hc, false);
  map.repeat.set(4, 1); bump.repeat.set(4, 1);
  map.wrapT = bump.wrapT = THREE.ClampToEdgeWrapping;
  return { map, bump };
}

/** Feathery palm frond (alpha) texture. Frond runs along +v (v=0 base, v=1 tip). */
export function frondTexture(): THREE.CanvasTexture {
  const [c, g] = makeCanvas(128, 256);
  g.clearRect(0, 0, 128, 256);
  const R = mulberry(5);
  g.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    const t = i / 46;
    const y = 250 - t * 240;
    const len = 58 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.95)) + 6;
    for (const s of [-1, 1]) {
      const shade = 70 + Math.floor(R() * 60);
      g.strokeStyle = `rgb(${shade * 0.55 | 0},${shade + 40},${shade * 0.4 | 0})`;
      g.lineWidth = 3.2 - t * 1.5;
      g.beginPath();
      g.moveTo(64, y);
      g.quadraticCurveTo(64 + s * len * 0.5, y - 6, 64 + s * len, y - 16 - R() * 6);
      g.stroke();
    }
  }
  g.strokeStyle = '#6b6a32'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(64, 256); g.lineTo(64, 6); g.stroke();
  const t = texFrom(c, true);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Diamond-scaled palm bark. */
export function barkTexture(): THREE.CanvasTexture {
  const [c, g] = makeCanvas(64, 256);
  g.fillStyle = '#6e5538'; g.fillRect(0, 0, 64, 256);
  for (let r = 0; r < 16; r++) {
    for (let k = 0; k < 3; k++) {
      const x = k * 22 + (r % 2) * 11 - 4;
      const y = r * 16;
      const gr = g.createLinearGradient(0, y, 0, y + 16);
      gr.addColorStop(0, '#9b7c55'); gr.addColorStop(0.7, '#6a4e31'); gr.addColorStop(1, '#3b2a18');
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(x, y + 16); g.lineTo(x + 11, y); g.lineTo(x + 22, y + 16); g.closePath(); g.fill();
    }
  }
  return texFrom(c, true, [1, 3]);
}

/** Faded painted bands for the papyrus column capitals (lathe UV v runs bottom→top). */
export function columnPaintTexture(): THREE.CanvasTexture {
  const [c, g] = makeCanvas(64, 512);
  const base = g.createLinearGradient(0, 512, 0, 0);
  base.addColorStop(0, '#c9a36d'); base.addColorStop(1, '#dcbf8c');
  g.fillStyle = base; g.fillRect(0, 0, 64, 512);
  const band = (y: number, h: number, col: string) => { g.fillStyle = col; g.fillRect(0, y, 64, h); };
  // canvas y=0 is the TOP of the texture (v=1)
  band(118, 8, '#2d4f8a'); band(128, 5, '#b9472c'); band(135, 8, '#2f6b55'); band(145, 4, '#d8b25a');
  band(162, 8, '#2d4f8a'); band(172, 5, '#b9472c');
  // lotus petals on the capital
  for (let k = 0; k < 4; k++) {
    g.fillStyle = k % 2 ? 'rgba(47,107,85,0.75)' : 'rgba(45,79,138,0.75)';
    g.beginPath(); g.moveTo(k * 16 + 8, 112); g.quadraticCurveTo(k * 16 - 2, 60, k * 16 + 8, 18); g.quadraticCurveTo(k * 16 + 18, 60, k * 16 + 8, 112); g.fill();
  }
  // weathering
  const R = mulberry(9);
  for (let i = 0; i < 900; i++) { g.fillStyle = R() < 0.5 ? 'rgba(220,190,140,0.35)' : 'rgba(110,80,50,0.25)'; g.fillRect(R() * 64, R() * 512, 1 + R() * 3, 1 + R() * 3); }
  return texFrom(c, true);
}

/** Painted sunk-relief for the pylon towers: winged sun, striding pharaoh, glyph columns. */
export function reliefTexture(): THREE.CanvasTexture {
  const S = 512;
  const [c, g] = makeCanvas(S, S);
  const R = mulberry(23);
  const bg = g.createLinearGradient(0, 0, 0, S);
  bg.addColorStop(0, '#e2c592'); bg.addColorStop(1, '#c9a46c');
  g.fillStyle = bg; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 5000; i++) { g.fillStyle = R() < 0.5 ? 'rgba(120,90,55,0.18)' : 'rgba(250,230,190,0.2)'; g.fillRect(R() * S, R() * S, 1 + R() * 2.5, 1 + R() * 2.5); }
  // Masonry courses.
  g.strokeStyle = 'rgba(110,80,48,0.28)'; g.lineWidth = 1.5;
  for (let y = 18; y < S; y += 26) { g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke(); }
  const carve = (draw: (ctx: CanvasRenderingContext2D) => void, fill?: string) => {
    g.save(); g.translate(1.5, 1.5); g.strokeStyle = 'rgba(255,240,210,0.6)'; g.fillStyle = 'rgba(255,240,210,0.35)'; draw(g); g.restore();
    g.save(); g.strokeStyle = 'rgba(70,45,25,0.85)'; g.fillStyle = fill ?? 'rgba(90,60,35,0.35)'; draw(g); g.restore();
  };
  // Winged sun disc band.
  carve((x) => { x.lineWidth = 3; x.beginPath(); x.arc(S / 2, 52, 18, 0, Math.PI * 2); x.fill(); x.stroke();
    for (const sd of [-1, 1]) { x.beginPath(); x.moveTo(S / 2 + sd * 20, 46); x.quadraticCurveTo(S / 2 + sd * 120, 20, S / 2 + sd * 200, 44); x.lineTo(S / 2 + sd * 190, 62); x.quadraticCurveTo(S / 2 + sd * 110, 56, S / 2 + sd * 20, 62); x.closePath(); x.fill(); x.stroke();
      for (let k = 1; k < 7; k++) { x.beginPath(); x.moveTo(S / 2 + sd * (20 + k * 25), 50 - k * 1.5); x.lineTo(S / 2 + sd * (20 + k * 25), 60); x.stroke(); } } }, 'rgba(176,120,40,0.55)');
  carve((x) => { x.lineWidth = 3; x.strokeRect(20, 92, S - 40, S - 110); });
  // Striding king raising a mace (large sunk relief), lightly painted.
  const fig = (x: CanvasRenderingContext2D) => {
    x.lineWidth = 3.5; x.lineJoin = 'round';
    const cx = 250, top = 130;
    x.beginPath(); // crown
    x.moveTo(cx - 14, top + 70); x.quadraticCurveTo(cx - 22, top + 20, cx - 6, top); x.quadraticCurveTo(cx + 6, top + 4, cx + 8, top + 30); x.quadraticCurveTo(cx + 20, top + 50, cx + 16, top + 70); x.closePath(); x.fill(); x.stroke();
    x.beginPath(); x.ellipse(cx, top + 88, 18, 22, 0, 0, Math.PI * 2); x.fill(); x.stroke(); // head
    x.beginPath(); x.moveTo(cx + 16, top + 86); x.lineTo(cx + 26, top + 94); x.lineTo(cx + 16, top + 98); x.stroke(); // nose
    x.beginPath(); // torso
    x.moveTo(cx - 44, top + 116); x.lineTo(cx + 40, top + 116); x.lineTo(cx + 18, top + 200); x.lineTo(cx - 18, top + 200); x.closePath(); x.fill(); x.stroke();
    x.beginPath(); x.moveTo(cx - 40, top + 120); x.lineTo(cx - 80, top + 60); x.lineTo(cx - 92, top + 10); x.stroke(); // raised arm
    x.beginPath(); x.arc(cx - 96, top - 2, 14, 0, Math.PI * 2); x.fill(); x.stroke(); // mace
    x.beginPath(); x.moveTo(cx + 36, top + 122); x.lineTo(cx + 96, top + 170); x.lineTo(cx + 120, top + 168); x.stroke(); // forward arm
    x.beginPath(); // kilt
    x.moveTo(cx - 22, top + 200); x.lineTo(cx + 22, top + 200); x.lineTo(cx + 44, top + 262); x.lineTo(cx - 34, top + 262); x.closePath(); x.fill(); x.stroke();
    x.beginPath(); x.moveTo(cx - 20, top + 262); x.lineTo(cx - 44, top + 356); x.lineTo(cx - 64, top + 360); x.moveTo(cx + 22, top + 262); x.lineTo(cx + 58, top + 352); x.lineTo(cx + 82, top + 356); x.stroke(); // legs
  };
  carve(fig, 'rgba(120,80,40,0.25)');
  // Faded paint washes.
  g.globalAlpha = 0.28;
  g.fillStyle = '#e9e4d2'; g.beginPath(); g.moveTo(236, 200); g.quadraticCurveTo(228, 150, 244, 130); g.quadraticCurveTo(256, 134, 258, 160); g.quadraticCurveTo(270, 180, 266, 200); g.fill();
  g.fillStyle = '#a5502c'; g.fillRect(208, 246, 84, 84);
  g.fillStyle = '#f2ecd8'; g.beginPath(); g.moveTo(228, 330); g.lineTo(272, 330); g.lineTo(294, 392); g.lineTo(216, 392); g.fill();
  g.globalAlpha = 1;
  // Glyph columns either side.
  for (const colX of [64, 420, 460]) {
    carve((x) => { x.lineWidth = 2; x.beginPath(); x.moveTo(colX - 22, 110); x.lineTo(colX - 22, S - 30); x.moveTo(colX + 22, 110); x.lineTo(colX + 22, S - 30); x.stroke(); });
    for (let y = 132; y < S - 40; y += 44) { const gi = Math.floor(R() * glyphs.length); carve((x) => glyphs[gi](x, colX, y)); }
  }
  const t = texFrom(c, true);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

function mulberry(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------------- terrain

export interface Terrain { height(x: number, z: number): number }

const SN = new Simplex(31);

/** Ground height: flat plaza around the board, rolling dunes beyond, flattened pads for landmarks. */
export function makeTerrain(ground: number, pads: { x: number; z: number; r: number; h?: number }[]): Terrain {
  return {
    height(x, z) {
      const r = Math.hypot(x, z);
      const wx = x + SN.fbm(x * 0.006, z * 0.006, 2) * 40;
      const wz = z + SN.fbm(z * 0.006 + 7, x * 0.006, 2) * 40;
      const ridge = 1 - Math.abs(Math.sin((wx * 0.8 + wz * 0.6) * 0.035));
      const ridge2 = 1 - Math.abs(Math.sin((wx * -0.5 + wz * 0.9) * 0.022 + 1.3));
      let d = Math.pow(ridge, 2.2) * 6.5 + Math.pow(ridge2, 2) * 5 + SN.fbm(x * 0.02, z * 0.02, 3) * 1.6;
      d *= smooth(17, 46, r) * (0.8 + smooth(60, 160, r) * 0.9);
      // Wind-blown sand drifts creeping over the plaza pavers (kept off the dais).
      const drift = smooth(-0.05, 0.4, SN.fbm(x * 0.06 + 3, z * 0.06 - 5, 3)) * 0.5 * smooth(10, 15, Math.max(Math.abs(x), Math.abs(z)));
      let h = ground - 0.12 + d + drift;
      for (const p of pads) {
        const k = 1 - smooth(p.r * 0.7, p.r, Math.hypot(x - p.x, z - p.z));
        h = h * (1 - k) + (p.h ?? ground - 0.1) * k;
      }
      return h;
    },
  };
}

/** Displaced dune plane, denser near the centre; vertex colours shade crests and troughs. */
export function duneMesh(t: Terrain, material: THREE.Material, extent: number, seg: number): THREE.Mesh {
  const n = seg + 1;
  const pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2);
  const map = (u: number) => Math.sign(u) * Math.pow(Math.abs(u), 2) * extent;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = map(i / seg * 2 - 1), z = map(j / seg * 2 - 1);
      const y = t.height(x, z);
      const k = j * n + i;
      pos.set([x, y, z], k * 3);
      uv.set([x, z], k * 2);
    }
  }
  const idx: number[] = [];
  for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) {
    const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Colour: lighter on sun-facing slopes & crests, warmer/darker in hollows.
  const nrm = g.attributes.normal;
  const sun = new THREE.Vector3(0.7, 0.55, -0.45).normalize();
  for (let k = 0; k < n * n; k++) {
    const x = pos[k * 3], y = pos[k * 3 + 1], z = pos[k * 3 + 2];
    const lit = nrm.getX(k) * sun.x + nrm.getY(k) * sun.y + nrm.getZ(k) * sun.z;
    const hgt = Math.min(1, Math.max(0, (y + 1.6) / 10));
    const v = SN.noise(x * 0.05, z * 0.05) * 0.06;
    const r = 0.93 + hgt * 0.08 + lit * 0.05 + v;
    col.set([r, r * (0.97 - (1 - hgt) * 0.04), r * (0.92 - (1 - hgt) * 0.08)], k * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, material);
  m.name = 'dunes';
  m.receiveShadow = true;
  return m;
}

// ------------------------------------------------------------------ pyramids

/** Stepped (eroded) pyramid built from stacked courses; optional pale casing cap. */
export function tierPyramid(b: GeoBuilder, stone: THREE.Material, cap: THREE.Material | null, pos: Vec3, base: number, height: number,
  tiers: number, rotY: number, R: () => number, capFrom = 1) {
  b.at(pos, rotY);
  const th = height / tiers;
  const stop = Math.min(tiers, Math.floor(tiers * capFrom));
  for (let i = 0; i < stop; i++) {
    const w = base * (1 - (i + 0.62) / tiers) * (1 + (R() - 0.5) * 0.02);
    const d = base * (1 - (i + 0.62) / tiers) * (1 + (R() - 0.5) * 0.02);
    b.add(new THREE.BoxGeometry(w, th, d), stone, [(R() - 0.5) * 0.2, i * th + th / 2, (R() - 0.5) * 0.2], [0, 0, 0], [1, 1, 1], 0.25);
  }
  if (cap && stop < tiers) {
    const capBase = base * (1 - stop / tiers) * 1.01;
    b.add(pyramid(capBase, height - stop * th), cap, [0, stop * th - 0.05, 0], [0, 0, 0], [1, 1, 1], 0.25);
  } else if (stop < tiers) {
    b.add(pyramid(base * (1 - stop / tiers), height - stop * th), stone, [0, stop * th, 0], [0, 0, 0], [1, 1, 1], 0.25);
  }
  b.at();
}

// -------------------------------------------------------------------- sphinx

/** Recumbent lion with nemes-headed human face; authored ~20 units long, head toward +x, base at y=0. */
export function sphinx(b: GeoBuilder, stone: THREE.Material, dark: THREE.Material, pos: Vec3, rotY: number, scale: number, plinth = true) {
  b.at(pos, rotY, scale);
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
  const y0 = plinth ? 0.7 : 0;
  if (plinth) b.add(box(22, 0.7, 8.4), stone, [0.4, 0.35, 0], [0, 0, 0], [1, 1, 1], 0.5);
  // Body: side profile extruded across the width (depth = z).
  const prof = new THREE.Shape([
    [-9.6, 0], [-9.8, 1.4], [-9.2, 2.7], [-8.0, 3.4], [-6.0, 3.55], [-3.0, 3.3], [-0.5, 3.4], [1.6, 3.8], [3.0, 4.0],
    [3.9, 3.5], [4.3, 2.2], [4.4, 0],
  ].map(([x, y]) => new THREE.Vector2(x, y)));
  const body = new THREE.ExtrudeGeometry(prof, { depth: 4.2, bevelEnabled: true, bevelThickness: 0.35, bevelSize: 0.35, bevelSegments: 2, curveSegments: 4 });
  body.translate(0, 0, -2.1);
  b.add(body, stone, [0, y0, 0], [0, 0, 0], [1, 1, 1], 0.5);
  // Haunches and shoulders (rounded flanks).
  const hs = new THREE.SphereGeometry(1, 10, 6);
  for (const s of [-1, 1]) {
    b.add(hs.clone(), stone, [-6.6, y0 + 1.75, s * 2.15], [0, 0, 0], [2.9, 1.75, 0.95], 0.5);
    b.add(hs.clone(), stone, [2.3, y0 + 2.2, s * 2.0], [0, 0, 0], [1.6, 1.9, 0.75], 0.5);
    // Forelegs + long forward paws.
    b.add(box(6.6, 1.05, 1.25), stone, [7.1, y0 + 0.52, s * 1.45], [0, 0, 0], [1, 1, 1], 0.5);
    b.add(hs.clone(), stone, [10.35, y0 + 0.5, s * 1.45], [0, 0, 0], [0.55, 0.52, 0.66], 0.5);
    // Rear leg folded along the side.
    b.add(box(4.2, 0.7, 0.8), stone, [-5.0, y0 + 0.35, s * 2.55], [0, 0, 0], [1, 1, 1], 0.5);
  }
  hs.dispose();
  // Tail curled along the right flank.
  b.add(new THREE.TorusGeometry(1.3, 0.16, 5, 10, Math.PI * 0.9), stone, [-8.2, y0 + 0.6, 2.62], [0, 0, Math.PI * 0.05], [1.6, 0.6, 1], 0.5);
  // Neck & chest.
  b.add(box(2.0, 2.0, 2.3), stone, [3.6, y0 + 4.2, 0], [0, 0, 0.12], [1, 1, 1], 0.5);
  // Head: face block.
  const hy = y0 + 5.9;
  b.add(box(1.5, 2.1, 1.7), stone, [4.35, hy, 0], [0, 0, 0], [1, 1, 1], 0.5);
  b.add(box(0.45, 0.5, 0.42), stone, [5.12, hy - 0.05, 0], [0, 0, 0], [1, 1, 1], 0.5); // nose
  b.add(box(0.3, 0.22, 0.95), dark, [5.08, hy - 0.62, 0], [0, 0, 0], [1, 1, 1], 0.5); // mouth shadow
  for (const s of [-1, 1]) b.add(box(0.2, 0.2, 0.42), dark, [5.08, hy + 0.38, s * 0.42], [0, 0, 0], [1, 1, 1], 0.5); // eyes
  // Nemes headdress: front silhouette (z,y) extruded along x, wide flaps falling to the shoulders.
  const nemes = new THREE.Shape([
    [-1.0, 1.55], [1.0, 1.55], [1.25, 1.1], [1.35, 0.4], [2.15, -1.7], [1.25, -1.9], [1.0, -0.9],
    [-1.0, -0.9], [-1.25, -1.9], [-2.15, -1.7], [-1.35, 0.4], [-1.25, 1.1],
  ].map(([z, y]) => new THREE.Vector2(z, y)));
  const ng = new THREE.ExtrudeGeometry(nemes, { depth: 2.6, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.12, bevelSegments: 1, curveSegments: 4 });
  ng.translate(0, 0, -1.3);
  b.add(ng, stone, [3.3, hy, 0], [0, Math.PI / 2, 0], [1, 1, 1], 0.5);
  // Nemes stripes (thin dark bands across the flaps) and the lappets hanging in front of the chest.
  const halfW = (y: number) => (y > 0.4 ? 1.25 + (1.1 - Math.min(1.1, y)) * 0.14 : 1.35 + (0.4 - y) / 2.1 * 0.8);
  for (const ly of [0.9, 0.35, -0.2, -0.75, -1.3]) {
    const hw = halfW(ly) + 0.1;
    if (ly < -0.9) {
      // Only the flaps exist below the face: two short stripes.
      for (const s of [-1, 1]) b.add(box(2.75, 0.09, hw - 1.0), dark, [3.3, hy + ly, s * (1.0 + (hw - 1.0) / 2)], [0, 0, 0], [1, 1, 1], 0.5);
    } else b.add(box(2.75, 0.09, hw * 2), dark, [3.3, hy + ly, 0], [0, 0, 0], [1, 1, 1], 0.5);
  }
  for (const s of [-1, 1]) b.add(box(0.5, 1.9, 0.6), stone, [4.75, hy - 1.95, s * 1.05], [0, 0, 0.1], [1, 1, 1], 0.5);
  // Uraeus stub on the brow.
  b.add(box(0.3, 0.45, 0.3), stone, [5.0, hy + 1.2, 0], [0, 0, 0], [1, 1, 1], 0.5);
  b.at();
}

// ------------------------------------------------------------------ obelisks

export function obelisk(b: GeoBuilder, shaft: THREE.Material, tip: THREE.Material, base: THREE.Material, pos: Vec3, h: number, w: number) {
  b.at(pos, 0);
  b.add(new THREE.BoxGeometry(w * 2.3, 0.5, w * 2.3), base, [0, 0.25, 0], [0, 0, 0], [1, 1, 1], 0.5);
  b.add(new THREE.BoxGeometry(w * 1.9, 0.45, w * 1.9), base, [0, 0.72, 0], [0, 0, 0], [1, 1, 1], 0.5);
  const sh = new THREE.CylinderGeometry(w * 0.68 * Math.SQRT2 / 2, w * Math.SQRT2 / 2, h, 4, 1, true).rotateY(Math.PI / 4);
  // Re-map UVs so u spans each face once (texture repeat.x = 4).
  b.add(sh, shaft, [0, 0.95 + h / 2, 0], [0, 0, 0], [1, 1, 1], 'keep');
  const tw = w * 0.68;
  b.add(pyramid(tw, tw * 1.1), tip, [0, 0.95 + h, 0], [0, 0, 0], [1, 1, 1], 1);
  b.at();
}

// ------------------------------------------------------------------- columns

/** Papyrus-bundle column with open (campaniform) capital. Height ~7.4, radius ~0.7. */
export function papyrusColumnGeo(seg: number): THREE.LatheGeometry {
  return lathe([
    [0, 0], [0.95, 0], [0.95, 0.3], [0.7, 0.42], [0.66, 0.6], [0.62, 4.6], [0.6, 5.2],
    [0.64, 5.3], [0.6, 5.42], [0.64, 5.52], [0.58, 5.62], [0.75, 6.0], [1.05, 6.55], [1.2, 6.95],
    [1.05, 7.0], [0.75, 7.05], [0.75, 7.4], [0, 7.4],
  ], seg);
}

export function brokenColumnGeo(seg: number, h: number): THREE.LatheGeometry {
  return lathe([[0, 0], [0.95, 0], [0.95, 0.3], [0.7, 0.42], [0.66, 0.6], [0.63, h - 0.15], [0.55, h], [0.2, h + 0.08], [0, h + 0.02]], seg);
}

// ------------------------------------------------------------------- palms

export interface PalmPlacement { x: number; y: number; z: number; h: number; rot: number; lean: number }

export function palmTrunkGeo(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.15, 0.24, 1, 6, 5, true).translate(0, 0.5, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    p.setX(i, p.getX(i) + y * y * 0.11);
  }
  g.computeVertexNormals();
  return g;
}

/** Crown: drooping fronds radiating from origin (crown base). */
export function palmCrownGeo(R: () => number): THREE.BufferGeometry {
  const geos: THREE.BufferGeometry[] = [];
  const fronds = 10;
  for (let f = 0; f < fronds; f++) {
    const segs = 5;
    const L = 2.3 + R() * 0.8;
    const lift = f < 2 ? 0.9 : 0.35 + R() * 0.25;
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const x = t * L;
      const y = lift * t * L * 0.9 - t * t * L * 0.95;
      const w = 0.62 * Math.sin(Math.PI * Math.min(1, 0.12 + t)) + 0.05;
      const fold = 0.12 * w;
      pos.push(x, y + fold, -w, x, y - fold * 0.3, 0, x, y + fold, w);
      uv.push(0, t, 0.5, t, 1, t);
    }
    for (let s = 0; s < segs; s++) {
      const a = s * 3;
      idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const a = (f / fronds) * Math.PI * 2 + R() * 0.3;
    g.rotateZ(f < 2 ? 0.5 : 0);
    g.rotateY(a);
    geos.push(g.toNonIndexed());
    g.dispose();
  }
  const total = geos.reduce((s, g) => s + g.attributes.position.count, 0);
  const P = new Float32Array(total * 3), U = new Float32Array(total * 2);
  let o = 0;
  for (const g of geos) {
    P.set(g.attributes.position.array as Float32Array, o * 3);
    U.set(g.attributes.uv.array as Float32Array, o * 2);
    o += g.attributes.position.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  out.computeVertexNormals();
  // Bias normals upward so the double-sided fronds catch light from above on both faces.
  const n = out.attributes.normal;
  for (let i = 0; i < n.count; i++) {
    const v = new THREE.Vector3(n.getX(i), Math.abs(n.getY(i)) + 0.8, n.getZ(i)).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return out;
}
