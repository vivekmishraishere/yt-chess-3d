// India arena landmark builders: Taj Mahal, India Gate, Qutub Minar, Lotus Temple, garlands, diyas, textures.
import * as THREE from 'three';
import { archBlock, box, boxUp, cyl, dome, extrude, lathe, mesh, type V3 } from './kit';
import { canvasTex } from './japan-india-common';
import { Simplex } from '../render/textures/noise';

export interface IndiaMats {
  marble: THREE.Material;
  marbleShade: THREE.Material;
  recess: THREE.Material;
  sandstone: THREE.Material;
  redstone: THREE.Material;
  gold: THREE.Material;
  petalWhite: THREE.Material;
  water: THREE.Material;
}

// ------------------------------------------------------------------ Taj Mahal
function chamferedSquare(A: number, c: number): [number, number][] {
  return [[A - c, A], [-(A - c), A], [-A, A - c], [-A, -(A - c)], [-(A - c), -A], [A - c, -A], [A, -(A - c)], [A, A - c]];
}

/** Vertical prism from a 2D outline in the XZ plane, base at y=0. */
function prism(pts: [number, number][], h: number): THREE.BufferGeometry {
  return extrude(pts.map(([x, z]) => [x, -z] as [number, number]), h).rotateX(-Math.PI / 2).translate(0, h / 2, 0);
}

/** Small open pavilion (chhatri): base, pillars, dome, finial. */
export function chhatri(m: IndiaMats, r: number, segs: number, domeMat = m.marble): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(cyl(r * 1.15, r * 1.2, r * 0.22, 8), m.marble));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.add(mesh(cyl(r * 0.08, r * 0.08, r * 1.2, 6), m.marble, [Math.cos(a) * r * 0.9, r * 0.22, Math.sin(a) * r * 0.9]));
  }
  g.add(mesh(cyl(r * 1.22, r * 1.12, r * 0.22, 8), m.marble, [0, r * 1.42, 0]));
  g.add(mesh(lathe([[0, 0], [r * 1.0, 0], [r * 1.12, r * 0.4], [r * 1.02, r * 0.85], [r * 0.6, r * 1.35], [r * 0.18, r * 1.62], [0, r * 1.7]], segs), domeMat, [0, r * 1.64, 0]));
  g.add(mesh(lathe([[0, 0], [r * 0.12, 0], [r * 0.18, r * 0.15], [r * 0.06, r * 0.3], [r * 0.1, r * 0.42], [0, r * 0.75]], 8), m.gold, [0, r * 3.3, 0]));
  return g;
}

/** Arched niche with a dark recess behind it, facing +z, base at y=0. */
function niche(m: IndiaMats, w: number, h: number, d: number, ow: number, oh: number, frameMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(archBlock(w, h, d, ow, oh, 10), frameMat, [0, 0, d / 2]));
  g.add(mesh(box(ow, oh, 0.1), m.recess, [0, oh / 2, 0.02]));
  return g;
}

export function tajMahal(m: IndiaMats, segs: number): THREE.Group {
  const g = new THREE.Group();
  // Plinth with blind arcade.
  const PL = 5;
  g.add(mesh(boxUp(58, PL, 58), m.marble));
  g.add(mesh(boxUp(58.8, 0.5, 58.8), m.marbleShade, [0, PL - 0.2, 0]));
  for (let s = 0; s < 4; s++) {
    const a = (s * Math.PI) / 2;
    for (let i = -6; i <= 6; i++) g.add(mesh(box(2.6, 3.1, 0.12), m.recess, [Math.sin(a) * 29.02 + Math.cos(a) * i * 4.2, 2.3, Math.cos(a) * 29.02 - Math.sin(a) * i * 4.2], a));
  }
  // Main chamfered-cube mausoleum.
  const A = 17, C = 5, HB = 22;
  const body = new THREE.Group();
  body.position.y = PL;
  body.add(mesh(prism(chamferedSquare(A, C), HB), m.marble));
  body.add(mesh(prism(chamferedSquare(A + 0.5, C + 0.2), 0.9), m.marbleShade, [0, HB - 0.2, 0]));
  for (let s = 0; s < 4; s++) {
    const a = (s * Math.PI) / 2;
    const face = new THREE.Group();
    face.rotation.y = a;
    // Pishtaq: big central iwan.
    const iw = niche(m, 13.5, 20.5, 1.3, 8.2, 15.5, m.marble);
    iw.position.z = A;
    face.add(iw);
    face.add(mesh(box(13.5, 0.5, 1.5), m.marbleShade, [0, 20.5, A + 0.7]));
    // Two stacked smaller arches each side.
    for (const sx of [-1, 1]) for (const y of [0.6, 11.2]) {
      const n = niche(m, 4.6, 9.6, 0.6, 3.0, 7.0, m.marble);
      n.position.set(sx * 9.4, y, A);
      face.add(n);
    }
    // Chamfer faces (rotated 45°).
    const ch = new THREE.Group();
    ch.rotation.y = Math.PI / 4;
    for (const y of [0.6, 11.2]) {
      const n = niche(m, 5.6, 9.6, 0.6, 3.4, 7.0, m.marble);
      n.position.set(0, y, (A - C / 2) * Math.SQRT2 - 0.1);
      ch.add(n);
    }
    face.add(ch);
    // Guldasta pinnacles at the iwan corners and octagon vertices.
    for (const sx of [-1, 1]) {
      face.add(mesh(cyl(0.32, 0.38, 6, 8), m.marble, [sx * 6.9, HB - 2, A + 1.1]));
      face.add(mesh(lathe([[0, 0], [0.5, 0], [0.55, 0.4], [0.2, 1.1], [0, 1.4]], 8), m.marble, [sx * 6.9, HB + 4, A + 1.1]));
      face.add(mesh(cyl(0.3, 0.36, 4.5, 8), m.marble, [sx * (A - C), HB - 1, A]));
    }
    body.add(face);
  }
  // Drum, main onion dome and finial.
  body.add(mesh(cyl(8.2, 8.4, 5.4, segs), m.marble, [0, HB, 0]));
  body.add(mesh(cyl(8.9, 8.9, 0.6, segs), m.marbleShade, [0, HB + 5.2, 0]));
  body.add(mesh(lathe([[0, 0], [8.5, 0], [9.9, 1.6], [10.9, 4.2], [10.8, 7.4], [9.6, 10.4], [7.4, 13.2], [4.8, 15.6], [2.5, 17.4], [1.1, 18.8], [0.4, 19.6], [0, 19.9]], segs), m.marble, [0, HB + 5.7, 0]));
  body.add(mesh(lathe([[0, 0], [0.55, 0], [0.85, 0.6], [0.4, 1.2], [0.75, 1.9], [0.3, 2.7], [0.55, 3.3], [0.15, 4.3], [0.28, 4.9], [0, 6.4]], 10), m.gold, [0, HB + 25.4, 0]));
  // Four corner chhatris.
  for (const [x, z] of [[-11.2, -11.2], [11.2, -11.2], [-11.2, 11.2], [11.2, 11.2]]) {
    const c = chhatri(m, 2.9, Math.max(10, segs - 8));
    c.position.set(x, HB, z);
    body.add(c);
  }
  g.add(body);
  // Minarets at the plinth corners.
  for (const [x, z] of [[-26, -26], [26, -26], [-26, 26], [26, 26]]) {
    const mn = new THREE.Group();
    mn.position.set(x, PL, z);
    mn.add(mesh(cyl(2.6, 2.8, 1.4, 12), m.marble));
    mn.add(mesh(cyl(1.45, 2.0, 37, 14), m.marble, [0, 1.4, 0]));
    for (const y of [11, 23, 34]) {
      mn.add(mesh(cyl(2.9, 1.6 + (38 - y) * 0.01, 1.2, 14), m.marbleShade, [0, y - 1.2, 0]));
      mn.add(mesh(cyl(2.95, 2.95, 0.7, 14, true), m.marble, [0, y, 0]));
    }
    const c = chhatri(m, 1.7, 10);
    c.position.y = 38.4;
    mn.add(c);
    g.add(mn);
  }
  // Red sandstone mosque & jawab flanking the tomb.
  for (const sx of [-1, 1]) {
    const w = new THREE.Group();
    w.position.set(sx * 46, 0, 0);
    w.add(mesh(boxUp(14, 2, 30), m.redstone));
    w.add(mesh(boxUp(12, 10, 26), m.redstone, [0, 2, 0]));
    for (const z of [-8, 0, 8]) {
      const n = niche(m, 5, 7.5, 0.4, 3.4, 6, m.redstone);
      n.position.set(-sx * 6, 2.4, z);
      n.rotation.y = -sx * Math.PI / 2;
      w.add(n);
    }
    for (const z of [-8, 0, 8]) {
      const r = z === 0 ? 3.6 : 2.6;
      w.add(mesh(cyl(r * 0.9, r * 0.9, 1.2, 16), m.marble, [0, 12, z]));
      w.add(mesh(lathe([[0, 0], [r, 0], [r * 1.12, r * 0.45], [r * 0.95, r * 1.0], [r * 0.5, r * 1.45], [0.15, r * 1.75], [0, r * 1.8]], 16), m.marble, [0, 13.2, z]));
    }
    for (const z of [-13, 13]) w.add(mesh(cyl(0.6, 0.7, 13, 8), m.marble, [-sx * 6, 0, z]));
    g.add(w);
  }
  return g;
}

// ----------------------------------------------------------------- India Gate
export function indiaGate(m: IndiaMats): THREE.Group {
  const g = new THREE.Group();
  const S = m.sandstone;
  g.add(mesh(boxUp(36, 1.2, 17), m.redstone));
  g.add(mesh(boxUp(31, 1.0, 13), S, [0, 1.2, 0]));
  g.add(mesh(archBlock(24, 21, 8.4, 9.4, 16.5, 14), S, [0, 2.2, 0]));
  // Inner arch soffit shadow + carved side recesses.
  g.add(mesh(box(9.3, 0.2, 8.2), m.recess, [0, 2.25, 0]));
  for (const sx of [-1, 1]) {
    g.add(mesh(box(0.12, 7.8, 4.2), m.recess, [sx * 12.04, 6.4, 0]));
    g.add(mesh(box(0.14, 0.6, 5.2), S, [sx * 12.08, 10.6, 0]));
    for (const sz of [-1, 1]) {
      g.add(mesh(box(4.4, 6.2, 0.12), m.marbleShade, [sx * 8.4, 13.6, sz * 4.24]));
      g.add(mesh(box(0.5, 18, 0.6), S, [sx * 11.9, 11.2, sz * 4.0]));
      // Wreath medallion.
      g.add(mesh(new THREE.TorusGeometry(0.9, 0.18, 6, 16), S, [sx * 8.4, 18.6, sz * 4.32]));
    }
  }
  // Cornices, attic with inscription band, stepped top and the shallow bowl.
  g.add(mesh(boxUp(25.6, 0.9, 9.2), S, [0, 22.2, 0]));
  g.add(mesh(boxUp(23.6, 3.4, 7.9), S, [0, 23.1, 0]));
  for (const sz of [-1, 1]) g.add(mesh(box(13, 1.1, 0.1), m.recess, [0, 24.8, sz * 3.97]));
  g.add(mesh(boxUp(25, 0.8, 8.9), S, [0, 26.5, 0]));
  g.add(mesh(boxUp(19.5, 1.7, 6.8), S, [0, 27.3, 0]));
  g.add(mesh(boxUp(15, 1.5, 5.4), S, [0, 29.0, 0]));
  g.add(mesh(boxUp(10.5, 1.3, 4.2), S, [0, 30.5, 0]));
  g.add(mesh(lathe([[0, 0], [1.8, 0], [2.7, 0.35], [3.5, 1.0], [3.7, 1.35], [3.3, 1.3], [2.4, 0.95], [0, 0.85]], 20), S, [0, 31.8, 0]));
  return g;
}

// ----------------------------------------------------------------- Qutub Minar
function flutedStorey(rb: number, rt: number, h: number, kind: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rt, rb, h, 48, 3, true).translate(0, h / 2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const a = Math.atan2(z, x);
    const ph = (a / (Math.PI * 2)) * 16;
    const t = ph - Math.floor(ph);
    const round = Math.sin(t * Math.PI);
    const ang = 1 - Math.abs(t * 2 - 1);
    const f = kind === 0 ? (Math.floor(ph) % 2 ? round : ang) : kind === 1 ? round : ang;
    const k = 1 + f * 0.075;
    p.setX(i, x * k); p.setZ(i, z * k);
  }
  g.computeVertexNormals();
  return g;
}

export function qutubMinar(m: IndiaMats, band: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(cyl(7, 7.6, 1.2, 24), m.redstone));
  const storeys: [number, number, number, number, THREE.Material][] = [
    [4.7, 3.9, 14, 0, m.redstone], [3.7, 3.15, 10.5, 1, m.redstone], [3.0, 2.55, 8.5, 2, m.redstone],
    [2.45, 2.15, 6.5, 1, band], [2.05, 1.85, 5.5, 2, band],
  ];
  let y = 1.2;
  for (const [rb, rt, h, kind, mt] of storeys) {
    g.add(mesh(flutedStorey(rb, rt, h, kind), mt, [0, y, 0]));
    // Inscription bands.
    for (const f of [0.28, 0.62]) {
      const r = rb + (rt - rb) * f;
      g.add(mesh(cyl(r * 1.06, r * 1.06, 0.35, 24), band, [0, y + h * f, 0]));
    }
    y += h;
    // Corbelled balcony.
    g.add(mesh(cyl(rt + 1.15, rt * 1.02, 1.3, 24), m.redstone, [0, y - 1.3, 0]));
    g.add(mesh(cyl(rt + 1.2, rt + 1.2, 0.25, 24), band, [0, y, 0]));
    g.add(mesh(cyl(rt + 1.15, rt + 1.15, 0.7, 24, true), m.redstone, [0, y + 0.25, 0]));
  }
  g.add(mesh(cyl(1.5, 1.7, 1.6, 12), band, [0, y, 0]));
  g.add(mesh(dome(1.6, 12, 6), band, [0, y + 1.6, 0]));
  g.add(mesh(cyl(0.12, 0.12, 1.6, 6), m.gold, [0, y + 3.0, 0]));
  return g;
}

// --------------------------------------------------------------- Lotus Temple
function petalGeometry(H: number, W: number, lean: number, cup: number): THREE.BufferGeometry {
  const nu = 8, nv = 12;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= nv; j++) {
    const v = j / nv;
    const w = W * Math.pow(Math.sin(Math.PI * (0.16 + 0.84 * v)), 0.85);
    for (let i = 0; i <= nu; i++) {
      const u = (i / nu) * 2 - 1;
      const x = u * w * 0.5;
      const y = H * v;
      const z = cup * (1 - u * u) * (w / W) - lean * v * v;
      pos.push(x, y, z); uv.push(i / nu, v);
    }
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function lotusTemple(m: IndiaMats): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(cyl(30, 32, 1.6, 40), m.marbleShade));
  g.add(mesh(new THREE.RingGeometry(19, 28, 40, 1).rotateX(-Math.PI / 2), m.water, [0, 1.62, 0]));
  g.add(mesh(cyl(18.5, 19, 2.6, 36), m.marble, [0, 1.6, 0]));
  const tiers: { R0: number; H: number; W: number; lean: number; cup: number; tilt: number; off: number; y: number }[] = [
    { R0: 3.2, H: 17, W: 7.0, lean: 3.6, cup: 1.4, tilt: -0.05, off: 0, y: 4.2 },
    { R0: 7.6, H: 11.5, W: 8.4, lean: 1.4, cup: 1.6, tilt: 0.1, off: Math.PI / 9, y: 4.2 },
    { R0: 12.6, H: 7.2, W: 8.8, lean: -2.2, cup: 1.4, tilt: 0.42, off: 0, y: 4.0 },
  ];
  for (const t of tiers) {
    const pg = petalGeometry(t.H, t.W, t.lean, t.cup);
    for (let i = 0; i < 9; i++) {
      const a = t.off + (i / 9) * Math.PI * 2;
      const p = new THREE.Mesh(pg, m.petalWhite);
      p.position.set(Math.sin(a) * t.R0, t.y, Math.cos(a) * t.R0);
      p.rotation.set(0, a, 0);
      p.rotateX(t.tilt);
      g.add(p);
    }
  }
  return g;
}

// ------------------------------------------------------------ garlands (torans)
/** Marigold swag between two points: catenary-ish sag plus hanging strands. */
export function garland(a: THREE.Vector3, b: THREE.Vector3, sag: number, R: () => number, out: { p: V3; s: V3; r: V3 }[], cols: string[], density = 1, hanging = true) {
  const len = a.distanceTo(b);
  const n = Math.round((len / 0.22) * density);
  const pal = ['#ff8c00', '#ff8c00', '#ffb000', '#ffc21a', '#ff7a00', '#e8541a'];
  const at = (t: number) => a.clone().lerp(b, t).add(new THREE.Vector3(0, -sag * 4 * t * (1 - t), 0));
  const bead = (p: THREE.Vector3, s: number, sec: number) => {
    out.push({ p: [p.x, p.y, p.z], s: [s, s * 0.85, s], r: [R() * 3, R() * 3, R() * 3] });
    cols.push(sec % 4 === 3 ? (R() < 0.5 ? '#c4161c' : '#2f7d2a') : pal[(sec % 2) * 2 + Math.floor(R() * 2) + (sec % 3 === 2 ? 1 : 0)]);
  };
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    bead(at(t), 0.16 + R() * 0.04, Math.floor(t * 14));
  }
  if (!hanging) return;
  const strands = Math.max(3, Math.round(len / 2.2));
  for (let k = 1; k < strands; k++) {
    const t = k / strands;
    const top = at(t);
    const L = 0.9 + (k % 2) * 0.5;
    const nb = Math.round((L / 0.2) * density);
    for (let i = 1; i <= nb; i++) bead(top.clone().add(new THREE.Vector3(0, -i * (L / nb), 0)), 0.14 + R() * 0.03, k + (i > nb - 2 ? 3 : 0));
  }
}

/** Carved sandstone post with a small chhatri lamp on top, base at y=0, total height ~h. */
export function toranPost(m: IndiaMats, h: number): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(boxUp(1.1, 0.5, 1.1), m.redstone));
  g.add(mesh(boxUp(0.8, 0.3, 0.8), m.marble, [0, 0.5, 0]));
  g.add(mesh(cyl(0.26, 0.32, h - 1.9, 8), m.redstone, [0, 0.8, 0]));
  g.add(mesh(cyl(0.36, 0.36, 0.14, 8), m.marble, [0, 1.6, 0]));
  g.add(mesh(cyl(0.48, 0.28, 0.4, 8), m.marble, [0, h - 1.1, 0]));
  const c = chhatri(m, 0.42, 10, m.marble);
  c.position.y = h - 0.7;
  g.add(c);
  return g;
}

// --------------------------------------------------------------- textures
/** White-marble platform top with a pietra-dura border (whole platform = one texture). */
export function marbleInlayTexture(halfSize: number, boardHalf: number): THREE.CanvasTexture {
  const n = new Simplex(31);
  return canvasTex(1024, 1024, (g, W) => {
    const px = W / (halfSize * 2);
    const img = g.createImageData(W, W);
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const u = x / px, v = y / px;
      const turb = n.turbulence(u * 0.35, v * 0.35, 4);
      const vein = Math.pow(1 - Math.abs(Math.sin((u * 0.8 + v * 0.5) * 1.6 + turb * 6)), 14);
      const cl = n.fbm(u * 0.4 + 7, v * 0.4, 3) * 0.04;
      const k = (y * W + x) * 4;
      img.data[k] = 244 - vein * 40 + cl * 255;
      img.data[k + 1] = 238 - vein * 42 + cl * 255;
      img.data[k + 2] = 226 - vein * 40 + cl * 255;
      img.data[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const c = W / 2;
    const P = (d: number) => d * px;
    // Frames around the inlay band.
    const band0 = boardHalf + 0.55, band1 = halfSize - 0.45;
    const sq = (d: number, col: string, lw: number) => { g.strokeStyle = col; g.lineWidth = lw; g.strokeRect(c - P(d), c - P(d), P(d * 2), P(d * 2)); };
    sq(band0, '#1b1a1e', 3); sq(band1, '#1b1a1e', 3);
    sq(band0 - 0.12, '#c99a2e', 2); sq(band1 + 0.12, '#c99a2e', 2);
    sq(halfSize - 0.12, '#7a2a1a', P(0.16));
    // Repeating floral motifs along the band.
    const mid = (band0 + band1) / 2;
    const bw = band1 - band0;
    const flower = (x: number, y: number, s: number, rot: number) => {
      g.save(); g.translate(x, y); g.rotate(rot);
      // stem + leaves (malachite)
      g.strokeStyle = '#2f7d4a'; g.lineWidth = s * 0.08;
      g.beginPath(); g.moveTo(0, s * 0.5); g.lineTo(0, -s * 0.05); g.stroke();
      g.fillStyle = '#2f8a50';
      for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(sx * s * 0.2, s * 0.25, s * 0.18, s * 0.07, sx * 0.6, 0, Math.PI * 2); g.fill(); }
      // petals (carnelian / lapis alternating)
      const cols = ['#b8321e', '#24489c', '#d6862a'];
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i - 2) * 0.45;
        g.fillStyle = cols[i % 3];
        g.beginPath(); g.ellipse(Math.cos(a) * s * 0.2, -s * 0.1 + Math.sin(a) * s * 0.2, s * 0.16, s * 0.07, a, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = '#e9b93a'; g.beginPath(); g.arc(0, -s * 0.12, s * 0.07, 0, Math.PI * 2); g.fill();
      g.restore();
    };
    const count = 9;
    for (let side = 0; side < 4; side++) {
      for (let i = 0; i < count; i++) {
        const t = -1 + (2 * (i + 0.5)) / count;
        const along = t * (band1 - 0.3);
        const ox = side % 2 === 0 ? along : (side === 1 ? mid : -mid);
        const oy = side % 2 === 0 ? (side === 0 ? mid : -mid) : along;
        const rot = [0, -Math.PI / 2, Math.PI, Math.PI / 2][side];
        flower(c + P(ox), c + P(oy), P(bw * 0.9), rot);
      }
    }
    // Corner medallions (eight-pointed star).
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const x = c + P(sx * mid), y = c + P(sy * mid), r = P(bw * 0.48);
      g.fillStyle = '#24489c';
      for (let k = 0; k < 2; k++) {
        g.save(); g.translate(x, y); g.rotate(k * Math.PI / 4);
        g.fillRect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4);
        g.restore();
      }
      g.fillStyle = '#e9b93a'; g.beginPath(); g.arc(x, y, r * 0.45, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#b8321e'; g.beginPath(); g.arc(x, y, r * 0.22, 0, Math.PI * 2); g.fill();
    }
  });
}

/** Red sandstone side panel with white-marble outlined arches and stars (Mughal style). */
export function sandstonePanelTexture(): THREE.CanvasTexture {
  const n = new Simplex(41);
  const t = canvasTex(512, 64, (g, W, H) => {
    const img = g.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const v = n.fbm(x * 0.03, y * 0.08, 3) * 18 + n.noise(x * 0.5, y * 0.5) * 6;
      const k = (y * W + x) * 4;
      img.data[k] = 168 + v; img.data[k + 1] = 82 + v * 0.6; img.data[k + 2] = 56 + v * 0.4; img.data[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    g.strokeStyle = '#f1e8d8'; g.lineWidth = 2.2;
    g.strokeRect(2, 3, W - 4, H - 6);
    const cells = 4, cw = W / cells;
    for (let i = 0; i < cells; i++) {
      const x0 = i * cw;
      g.strokeRect(x0 + 6, 9, cw - 12, H - 18);
      // Pointed arch.
      const cx = x0 + cw / 2, top = 14, base = H - 12, hw = cw * 0.18;
      g.beginPath();
      g.moveTo(cx - hw, base); g.lineTo(cx - hw, top + 18);
      g.quadraticCurveTo(cx - hw, top + 4, cx, top);
      g.quadraticCurveTo(cx + hw, top + 4, cx + hw, top + 18);
      g.lineTo(cx + hw, base); g.stroke();
      // Stars either side.
      for (const sx of [-1, 1]) {
        const sxp = cx + sx * cw * 0.32, syp = H / 2;
        g.save(); g.translate(sxp, syp);
        for (let k = 0; k < 2; k++) { g.rotate(Math.PI / 4); g.strokeRect(-5, -5, 10, 10); }
        g.restore();
      }
    }
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** Circular rangoli decal. */
export function rangoliTexture(seed: number): THREE.CanvasTexture {
  return canvasTex(512, 512, (g, W) => {
    g.clearRect(0, 0, W, W);
    const c = W / 2;
    const ring = (n: number, r: number, len: number, wid: number, col: string, rot = 0) => {
      g.fillStyle = col;
      for (let i = 0; i < n; i++) {
        const a = rot + (i / n) * Math.PI * 2;
        g.save(); g.translate(c + Math.cos(a) * r, c + Math.sin(a) * r); g.rotate(a);
        g.beginPath(); g.ellipse(0, 0, len, wid, 0, 0, Math.PI * 2); g.fill();
        g.restore();
      }
    };
    const pals = [
      ['#d6246e', '#ff8c00', '#ffd23f', '#1fa774', '#2563eb'],
      ['#7c3aed', '#ff6b00', '#ffd23f', '#e11d48', '#0ea5e9'],
    ][seed % 2];
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath(); g.arc(c, c, W * 0.49, 0, Math.PI * 2); g.fill();
    g.fillStyle = pals[4]; g.beginPath(); g.arc(c, c, W * 0.47, 0, Math.PI * 2); g.fill();
    ring(24, W * 0.4, 30, 14, pals[0]);
    ring(24, W * 0.4, 14, 5, '#ffffff');
    ring(16, W * 0.3, 32, 16, pals[1], Math.PI / 16);
    ring(16, W * 0.3, 16, 6, pals[2], Math.PI / 16);
    ring(12, W * 0.19, 26, 13, pals[2]);
    ring(12, W * 0.19, 10, 4, pals[0]);
    g.fillStyle = pals[3]; g.beginPath(); g.arc(c, c, W * 0.11, 0, Math.PI * 2); g.fill();
    ring(8, W * 0.06, 14, 7, '#ffffff');
    g.fillStyle = pals[1]; g.beginPath(); g.arc(c, c, W * 0.03, 0, Math.PI * 2); g.fill();
    ring(48, W * 0.46, 4, 4, '#ffffff');
  });
}

/** Cypress tree geometry (narrow flame shape), base at y=0, ~1 unit tall scaled by instance. */
export function cypressGeometry(): THREE.BufferGeometry {
  return lathe([[0, 0], [0.09, 0.02], [0.16, 0.14], [0.17, 0.35], [0.14, 0.6], [0.08, 0.85], [0, 1]], 8);
}

/** Small diya (clay lamp) geometry. */
export function diyaGeometry(): THREE.BufferGeometry {
  return lathe([[0, 0], [0.09, 0], [0.15, 0.04], [0.18, 0.09], [0.13, 0.08], [0, 0.07]], 10);
}

