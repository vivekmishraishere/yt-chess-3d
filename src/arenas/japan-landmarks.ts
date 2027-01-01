// Japan arena landmark builders: torii, pagoda, shrine hall, lanterns, cherry trees, bridge, Fuji, tatami.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, boxUp, cyl, extrude, lathe, mesh, sphere, squareRoof, type V3 } from './kit';
import { canvasTex, faceted } from './japan-india-common';
import { Simplex } from '../render/textures/noise';

export interface JapanMats {
  vermilion: THREE.Material;
  lacquer: THREE.Material;
  darkWood: THREE.Material;
  plaster: THREE.Material;
  roofTile: THREE.Material;
  stone: THREE.Material;
  gold: THREE.Material;
  bronze: THREE.Material;
  bark: THREE.Material;
}

/** Cylinder limb between two points (for trees). */
export function limb(p0: THREE.Vector3, p1: THREE.Vector3, r0: number, r1: number, seg = 6): THREE.BufferGeometry {
  const dir = p1.clone().sub(p0);
  const len = dir.length();
  const g = new THREE.CylinderGeometry(r1, r0, len * 1.04, seg, 1, true);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  const mid = p0.clone().add(p1).multiplyScalar(0.5);
  g.applyMatrix4(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)));
  return g;
}

// ------------------------------------------------------------------- torii
/** Myōjin-style torii, base at y=0, facing ±z. ~16 units wide, ~14.5 tall. */
export function torii(m: JapanMats): THREE.Group {
  const g = new THREE.Group();
  const PX = 5.2, PH = 13;
  for (const sx of [-1, 1]) {
    g.add(mesh(cyl(0.52, 0.66, PH, 20), m.vermilion, [sx * PX, 0, 0]));
    g.add(mesh(cyl(0.8, 0.86, 1.5, 20), m.lacquer, [sx * PX, -0.3, 0]));
    g.add(mesh(cyl(0.95, 1.05, 0.3, 20), m.stone, [sx * PX, -0.45, 0]));
    // Daiwa (ring collar) under the kasagi.
    g.add(mesh(cyl(0.62, 0.62, 0.4, 20), m.lacquer, [sx * PX, PH - 0.6, 0]));
  }
  // Nuki (tie beam), passes through the pillars.
  g.add(mesh(box(14.4, 0.78, 0.52), m.vermilion, [0, 10.1, 0]));
  // Wedges where the nuki meets the pillars.
  for (const sx of [-1, 1]) g.add(mesh(box(0.22, 0.9, 0.7), m.lacquer, [sx * (PX + 0.75), 10.1, 0]));
  // Gakuzuka strut + plaque.
  g.add(mesh(boxUp(0.5, 1.6, 0.44), m.vermilion, [0, 10.45, 0]));
  g.add(mesh(box(1.25, 1.35, 0.2), m.lacquer, [0, 11.25, 0.3]));
  g.add(mesh(box(0.95, 1.05, 0.06), m.gold, [0, 11.25, 0.42]));
  // Shimaki (lower lintel, vermilion) and kasagi (upper, black), both with upswept ends.
  const curve = (x: number, L: number, lift: number) => lift * Math.pow(Math.abs(x) / L, 2.4);
  const beam = (L: number, base: number, th: number, lift: number, flare: number): [number, number][] => {
    const pts: [number, number][] = [];
    const N = 16;
    for (let i = 0; i <= N; i++) { const x = -L + (2 * L * i) / N; pts.push([x, base + curve(x, L, lift)]); }
    for (let i = N; i >= 0; i--) {
      const x = (-L + (2 * L * i) / N) * (1 + flare * Math.pow(Math.abs(-L + (2 * L * i) / N) / L, 6));
      pts.push([x, base + th + curve(x / (1 + flare), L, lift) * 1.05]);
    }
    return pts;
  };
  g.add(mesh(extrude(beam(7.6, PH - 0.45, 0.62, 0.55, 0.02), 0.85), m.vermilion));
  g.add(mesh(extrude(beam(8.6, PH + 0.17, 0.78, 0.95, 0.05), 1.15), m.lacquer));
  return g;
}

// ------------------------------------------------------------------ pagoda
function pagodaRoof(w: number, R: number, top: number, peak = false): THREE.BufferGeometry {
  const pts: [number, number][] = [
    [w * 0.85, 0],
    [R * 0.97, 0.42],
    [R, 0.62],
    [R * 0.97, 0.78],
    [R * 0.8, 0.66],
    [w * 1.1, top * 0.85],
  ];
  if (peak) pts.push([w * 0.55, top * 1.25], [0.25, top * 1.7], [0, top * 1.72]);
  else pts.push([w * 0.7, top], [0, top]);
  return faceted(squareRoof(pts));
}

/** Five-storey pagoda, base at y=0. Returns group (~31 units tall incl. spire). */
export function pagoda(m: JapanMats): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(boxUp(11, 0.6, 11), m.stone, [0, 0, 0]));
  g.add(mesh(boxUp(9.6, 0.7, 9.6), m.stone, [0, 0.6, 0]));
  // Steps on the front.
  g.add(mesh(boxUp(3, 0.4, 1.2), m.stone, [0, 0, 5.9]));
  let y = 1.3;
  const storeys = 5;
  for (let i = 0; i < storeys; i++) {
    const w = 3.3 - i * 0.42;
    const bh = i === 0 ? 3.2 : 2.3 - i * 0.08;
    // Body: vermilion frame with plaster panels and dark doors.
    g.add(mesh(boxUp(w * 2, bh, w * 2), m.plaster, [0, y, 0]));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(mesh(boxUp(0.32, bh, 0.32), m.vermilion, [sx * (w - 0.1), y, sz * (w - 0.1)]));
    for (let side = 0; side < 4; side++) {
      const a = (side * Math.PI) / 2;
      const door = mesh(boxUp(w * 0.75, bh * 0.72, 0.1), side % 2 ? m.darkWood : m.vermilion, [Math.sin(a) * (w + 0.02), y, Math.cos(a) * (w + 0.02)], a);
      g.add(door);
      const beamM = mesh(boxUp(w * 2 + 0.1, 0.22, 0.12), m.vermilion, [Math.sin(a) * (w + 0.04), y + bh - 0.3, Math.cos(a) * (w + 0.04)], a);
      g.add(beamM);
    }
    // Railing balcony on the first storey.
    if (i === 0) g.add(mesh(boxUp(w * 2 + 1.2, 0.25, w * 2 + 1.2), m.darkWood, [0, y, 0]));
    y += bh;
    // Bracket band (tokyō) under the eaves.
    g.add(mesh(boxUp(w * 2 + 0.7, 0.45, w * 2 + 0.7), m.vermilion, [0, y, 0]));
    g.add(mesh(boxUp(w * 2 + 1.1, 0.18, w * 2 + 1.1), m.plaster, [0, y + 0.45, 0]));
    const R = w + 2.3 - i * 0.12;
    const last = i === storeys - 1;
    g.add(mesh(pagodaRoof(w + 0.4, R, 1.0, last), m.roofTile, [0, y + 0.5, 0]));
    // Wind-bell gold tips at the eave corners.
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(mesh(sphere(0.13, 6, 4), m.gold, [sx * R * 0.99, y + 0.95, sz * R * 0.99]));
    y += last ? 2.0 : 1.35;
  }
  // Sōrin spire: roban base, bowl, nine rings, flame and jewel.
  const sy = y - 0.3;
  g.add(mesh(boxUp(1.1, 0.4, 1.1), m.bronze, [0, sy, 0]));
  g.add(mesh(sphere(0.55, 12, 6).scale(1, 0.6, 1), m.bronze, [0, sy + 0.6, 0]));
  g.add(mesh(cyl(0.11, 0.13, 7.4, 8), m.bronze, [0, sy + 0.5, 0]));
  for (let k = 0; k < 9; k++) g.add(mesh(cyl(0.48 - k * 0.015, 0.48 - k * 0.015, 0.1, 14), m.bronze, [0, sy + 1.4 + k * 0.48, 0]));
  g.add(mesh(lathe([[0, 0], [0.32, 0.25], [0.4, 0.6], [0.2, 1.0], [0, 1.25]], 10), m.gold, [0, sy + 5.9, 0]));
  g.add(mesh(sphere(0.2, 10, 8), m.gold, [0, sy + 7.5, 0]));
  return g;
}

// -------------------------------------------------------------- shrine hall
export function shrineHall(m: JapanMats): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(boxUp(22, 1.2, 13), m.stone));
  g.add(mesh(boxUp(6, 0.6, 2), m.stone, [0, 0, 7.2]));
  g.add(mesh(boxUp(18, 0.4, 10), m.darkWood, [0, 1.2, 0]));
  g.add(mesh(boxUp(16, 4.6, 8), m.plaster, [0, 1.6, 0]));
  // Vermilion posts & beams.
  for (let i = 0; i <= 6; i++) {
    const x = -8 + (16 * i) / 6;
    for (const z of [-4.1, 4.1]) g.add(mesh(cyl(0.22, 0.24, 4.6, 10), m.vermilion, [x, 1.6, z]));
  }
  for (const z of [-4.15, 4.15]) {
    g.add(mesh(boxUp(16.6, 0.4, 0.3), m.vermilion, [0, 5.4, z]));
    g.add(mesh(boxUp(16.6, 0.25, 0.3), m.vermilion, [0, 2.4, z]));
  }
  // Latticed front doors (dark).
  for (let i = 0; i < 6; i++) g.add(mesh(boxUp(2.2, 2.8, 0.08), m.darkWood, [-6.67 + i * 2.67, 2.65, 4.08]));
  // Big hip roof.
  const roof = faceted(squareRoof([[4.2, 0], [7.6, 0.5], [8, 0.85], [7.6, 1.05], [6.2, 1.0], [3.2, 3.6], [1.6, 4.3], [0, 4.4]]));
  roof.scale(1.55, 1, 1);
  g.add(mesh(roof, m.roofTile, [0, 6.0, 0]));
  // Ridge with upturned ends + gold finials.
  g.add(mesh(box(11, 0.5, 0.7), m.roofTile, [0, 10.4, 0]));
  for (const sx of [-1, 1]) {
    const fin = mesh(box(0.6, 1.2, 0.5), m.roofTile, [sx * 5.6, 10.8, 0]);
    fin.rotation.z = sx * -0.35;
    g.add(fin);
    g.add(mesh(sphere(0.22, 8, 6), m.gold, [sx * 5.9, 11.5, 0]));
  }
  // Hanging bell rope / gold ornament on the front.
  g.add(mesh(box(2.4, 0.8, 0.12), m.gold, [0, 6.35, 4.3]));
  return g;
}

// ------------------------------------------------------------- garden wall
/** Tsuiji wall segment along +x, centred, base at y=0. */
export function wallSegment(m: JapanMats, len: number): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(boxUp(len, 0.5, 0.8), m.stone));
  g.add(mesh(boxUp(len, 2.0, 0.6), m.plaster, [0, 0.5, 0]));
  // Three horizontal lines (sujibei) in vermilion-ish wood.
  g.add(mesh(boxUp(len, 0.18, 0.64), m.darkWood, [0, 2.45, 0]));
  const cap = extrude([[-0.75, 0], [0.75, 0], [0.3, 0.4], [-0.3, 0.4]], len).rotateY(Math.PI / 2);
  g.add(mesh(cap, m.roofTile, [0, 2.6, 0]));
  return g;
}

// ------------------------------------------------------------ stone lantern
/** Kasuga-style stone lantern (tōrō). Adds stone parts to `stoneGrp`, glowing core to `glowGrp`. */
export function stoneLantern(m: JapanMats, glowMat: THREE.Material, pos: V3, rotY: number, s: number, stoneGrp: THREE.Group, glowGrp: THREE.Group) {
  const g = new THREE.Group();
  g.position.set(...pos); g.rotation.y = rotY; g.scale.setScalar(s);
  g.add(mesh(cyl(0.7, 0.82, 0.3, 6), m.stone));
  g.add(mesh(cyl(0.55, 0.7, 0.18, 6), m.stone, [0, 0.3, 0]));
  g.add(mesh(cyl(0.2, 0.24, 1.3, 8), m.stone, [0, 0.48, 0]));
  g.add(mesh(cyl(0.6, 0.32, 0.32, 6), m.stone, [0, 1.75, 0]));
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    g.add(mesh(boxUp(0.12, 0.62, 0.12), m.stone, [Math.cos(a) * 0.42, 2.07, Math.sin(a) * 0.42], -a));
  }
  g.add(mesh(lathe([[0.15, 0], [0.9, 0.02], [1.0, 0.16], [0.62, 0.3], [0.22, 0.56], [0, 0.6]], 6).rotateY(Math.PI / 6), m.stone, [0, 2.69, 0]));
  g.add(mesh(sphere(0.17, 8, 6), m.stone, [0, 3.38, 0]));
  g.add(mesh(cyl(0.1, 0.12, 0.12, 8), m.stone, [0, 3.22, 0]));
  stoneGrp.add(g);
  const core = mesh(cyl(0.36, 0.36, 0.56, 6), glowMat, [0, 2.09, 0]);
  const gg = new THREE.Group();
  gg.position.copy(g.position); gg.rotation.copy(g.rotation); gg.scale.copy(g.scale);
  gg.add(core);
  glowGrp.add(gg);
}

/** Andon paper floor lamp on a post (platform corners). */
export function andon(m: JapanMats, paper: THREE.Material, pos: V3, stoneGrp: THREE.Group, glowGrp: THREE.Group) {
  const g = new THREE.Group();
  g.position.set(...pos);
  g.add(mesh(boxUp(0.5, 0.12, 0.5), m.lacquer));
  g.add(mesh(boxUp(0.14, 1.5, 0.14), m.lacquer, [0, 0.1, 0]));
  // Frame of the lamp box.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(mesh(boxUp(0.06, 0.95, 0.06), m.lacquer, [sx * 0.31, 1.55, sz * 0.31]));
  g.add(mesh(boxUp(0.72, 0.06, 0.72), m.lacquer, [0, 1.52, 0]));
  g.add(mesh(boxUp(0.72, 0.06, 0.72), m.lacquer, [0, 2.48, 0]));
  g.add(mesh(faceted(squareRoof([[0.5, 0], [0.55, 0.06], [0.2, 0.28], [0, 0.3]])), m.lacquer, [0, 2.54, 0]));
  stoneGrp.add(g);
  const pg = new THREE.Group();
  pg.position.copy(g.position);
  pg.add(mesh(boxUp(0.58, 0.9, 0.58), paper, [0, 1.57, 0]));
  glowGrp.add(pg);
}

// ------------------------------------------------------------ cherry trees
export interface TreeOut { trunks: THREE.Group; blossoms: { p: V3; r: V3; s: V3 }[]; colors: string[] }

const SAKURA = ['#f9c4d4', '#f4abc4', '#fbd9e4', '#ee9bb7', '#ffe6ee', '#f6b6cb'];

/** Procedural cherry tree: trunks into `out.trunks` (bark material), blossom cluster transforms into out. */
export function cherryTree(m: JapanMats, base: THREE.Vector3, height: number, R: () => number, out: TreeOut, clusterScale = 1) {
  const up = new THREE.Vector3(0, 1, 0);
  const lean = new THREE.Vector3((R() - 0.5) * 0.6, 1, (R() - 0.5) * 0.6).normalize();
  const t1 = base.clone().addScaledVector(lean, height * 0.42);
  out.trunks.add(new THREE.Mesh(limb(base.clone().add(new THREE.Vector3(0, -0.2, 0)), t1, 0.38 * height / 6, 0.26 * height / 6, 7), m.bark));
  // Root flare.
  out.trunks.add(new THREE.Mesh(limb(base.clone().add(new THREE.Vector3(0, -0.2, 0)), base.clone().add(new THREE.Vector3(0, 0.5, 0)), 0.6 * height / 6, 0.36 * height / 6, 7), m.bark));
  const nb = 3 + Math.floor(R() * 2);
  const a0 = R() * Math.PI * 2;
  const addCluster = (p: THREE.Vector3, sc: number) => {
    const s = sc * clusterScale * (0.8 + R() * 0.5);
    out.blossoms.push({ p: [p.x, p.y, p.z], r: [R() * 3, R() * 3, R() * 3], s: [s * (1 + R() * 0.3), s * (0.6 + R() * 0.2), s * (1 + R() * 0.3)] });
    out.colors.push(SAKURA[Math.floor(R() * SAKURA.length)]);
  };
  for (let b = 0; b < nb; b++) {
    const a = a0 + (b / nb) * Math.PI * 2 + (R() - 0.5) * 0.6;
    const spread = 0.55 + R() * 0.35;
    const d = new THREE.Vector3(Math.cos(a) * spread, 0.75 + R() * 0.35, Math.sin(a) * spread).normalize();
    const L = height * (0.3 + R() * 0.12);
    const b1 = t1.clone().addScaledVector(d, L);
    out.trunks.add(new THREE.Mesh(limb(t1, b1, 0.22 * height / 6, 0.12 * height / 6, 6), m.bark));
    // Twigs splitting off the branch end.
    const nt = 2 + Math.floor(R() * 2);
    for (let k = 0; k < nt; k++) {
      const ta = a + (k - (nt - 1) / 2) * 0.9 + (R() - 0.5) * 0.4;
      const td = new THREE.Vector3(Math.cos(ta) * 0.9, 0.35 + R() * 0.5, Math.sin(ta) * 0.9).normalize();
      const tl = height * (0.18 + R() * 0.1);
      const tip = b1.clone().addScaledVector(td, tl);
      out.trunks.add(new THREE.Mesh(limb(b1, tip, 0.1 * height / 6, 0.04 * height / 6, 5), m.bark));
      addCluster(tip.clone().lerp(b1, 0.25).add(up.clone().multiplyScalar(0.15)), height * 0.24);
      // Drooping cluster under the tip.
      if (R() < 0.45) addCluster(tip.clone().add(new THREE.Vector3(td.x * 0.3, -height * 0.1, td.z * 0.3)), height * 0.14);
    }
    addCluster(b1.clone().add(new THREE.Vector3(0, height * 0.06, 0)), height * 0.2);
  }
  addCluster(t1.clone().add(new THREE.Vector3(0, height * 0.45, 0)), height * 0.24);
}

/** Lumpy blossom-cluster geometry (consistent per-position jitter so faces stay closed). */
export function blossomGeometry(seed = 11, amp = 0.26, detail = 1): THREE.BufferGeometry {
  const src = new THREE.IcosahedronGeometry(1, detail);
  src.deleteAttribute('normal');
  const g = mergeVertices(src);
  src.dispose();
  const n = new Simplex(seed);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + n.noise(x * 2.1 + z * 1.3, y * 2.3 - z) * amp + n.noise(x * 5 + 3, z * 5 - y * 2) * amp * 0.35;
    p.setXYZ(i, x * k, y * k * (y < 0 ? 0.75 : 1), z * k);
  }
  g.computeVertexNormals();
  return g;
}

/** Speckled flower texture for blossom clusters (multiplied by instance colour). */
export function blossomTexture(): THREE.CanvasTexture {
  const t = canvasTex(256, 256, (g, W) => {
    g.fillStyle = '#efc4d0'; g.fillRect(0, 0, W, W);
    let s = 3;
    const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const cols = ['#ffffff', '#ffeef3', '#fbd3df', '#f2a9bf', '#e48aa6', '#a85a74'];
    for (let i = 0; i < 2600; i++) {
      const x = r() * W, y = r() * W;
      const c = cols[Math.min(cols.length - 1, Math.floor(Math.pow(r(), 1.4) * cols.length))];
      g.fillStyle = c;
      const rad = 1.4 + r() * 2.6;
      g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 2);
  return t;
}

/** Niwaki-style pruned black pine: trunk limbs into out.trunks, cloud-pad transforms into pads. */
export function pine(m: JapanMats, base: THREE.Vector3, h: number, R: () => number, trunks: THREE.Group, pads: { p: V3; r: V3; s: V3 }[]) {
  let p = base.clone().add(new THREE.Vector3(0, -0.2, 0));
  const segs = 3;
  let dir = new THREE.Vector3((R() - 0.5) * 0.8, 1, (R() - 0.5) * 0.8).normalize();
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < segs; i++) {
    const q = p.clone().addScaledVector(dir, h / segs);
    trunks.add(new THREE.Mesh(limb(p, q, 0.32 * (1 - i * 0.25) * h / 6, 0.32 * (1 - (i + 1) * 0.25) * h / 6, 6), m.bark));
    pts.push(q);
    p = q;
    dir = new THREE.Vector3(dir.x + (R() - 0.5) * 0.9, 1, dir.z + (R() - 0.5) * 0.9).normalize();
  }
  pads.push({ p: [p.x, p.y + 0.2, p.z], r: [0, R() * 6, 0], s: [h * 0.24, h * 0.1, h * 0.22] });
  for (let i = 0; i < 5; i++) {
    const a = R() * Math.PI * 2;
    const from = pts[Math.min(pts.length - 1, Math.floor(R() * pts.length))].clone();
    const L = h * (0.22 + R() * 0.18);
    const to = from.clone().add(new THREE.Vector3(Math.cos(a) * L, R() * 0.4, Math.sin(a) * L));
    trunks.add(new THREE.Mesh(limb(from, to, 0.08 * h / 6, 0.05 * h / 6, 5), m.bark));
    const ps = h * (0.14 + R() * 0.08);
    pads.push({ p: [to.x, to.y + ps * 0.25, to.z], r: [0, R() * 6, 0], s: [ps * 1.25, ps * 0.42, ps] });
  }
}

// --------------------------------------------------------------- red bridge
/** Taiko-bashi arched bridge spanning x ∈ [-L/2, L/2], base at y=0. */
export function archBridge(m: JapanMats, L: number, rise: number, width: number): THREE.Group {
  const g = new THREE.Group();
  const arcY = (x: number) => rise * (1 - Math.pow((2 * x) / L, 2));
  const band = (y0: number, th: number): [number, number][] => {
    const pts: [number, number][] = [];
    const N = 18;
    for (let i = 0; i <= N; i++) { const x = -L / 2 + (L * i) / N; pts.push([x, arcY(x) + y0]); }
    for (let i = N; i >= 0; i--) { const x = -L / 2 + (L * i) / N; pts.push([x, arcY(x) + y0 + th]); }
    return pts;
  };
  g.add(mesh(extrude(band(-0.1, 0.28), width), m.darkWood));
  g.add(mesh(extrude(band(-0.32, 0.22), width + 0.1), m.vermilion));
  for (const sz of [-1, 1]) {
    g.add(mesh(extrude(band(0.95, 0.12), 0.12), m.vermilion, [0, 0, sz * (width / 2 - 0.06)]));
    g.add(mesh(extrude(band(0.5, 0.08), 0.08), m.vermilion, [0, 0, sz * (width / 2 - 0.06)]));
    const posts = 7;
    for (let i = 0; i < posts; i++) {
      const x = -L / 2 + 0.3 + ((L - 0.6) * i) / (posts - 1);
      const end = i === 0 || i === posts - 1;
      g.add(mesh(boxUp(0.16, end ? 1.35 : 1.1, 0.16), m.vermilion, [x, arcY(x) + 0.1, sz * (width / 2 - 0.06)]));
      if (end) g.add(mesh(lathe([[0, 0], [0.13, 0.05], [0.12, 0.18], [0.03, 0.34], [0, 0.4]], 8), m.gold, [x, arcY(x) + 1.45, sz * (width / 2 - 0.06)]));
    }
  }
  // Supporting legs into the water.
  for (const x of [-L * 0.3, 0, L * 0.3]) for (const sz of [-1, 1]) g.add(mesh(cyl(0.1, 0.1, arcY(x), 6), m.darkWood, [x, -0.2, sz * (width / 2 - 0.25)]));
  return g;
}

// ---------------------------------------------------------------- koi fish
export function koiGeometry(): THREE.BufferGeometry {
  const body = new THREE.SphereGeometry(1, 10, 6).scale(0.11, 0.05, 0.32);
  const tail = new THREE.ConeGeometry(0.1, 0.22, 4).rotateX(-Math.PI / 2).scale(1, 0.25, 1).translate(0, 0, -0.38);
  const fins = new THREE.BoxGeometry(0.34, 0.01, 0.08).translate(0, 0, 0.08);
  const parts = [body, tail, fins].map((x) => { const n = x.index ? x.toNonIndexed() : x; n.deleteAttribute('uv'); return n; });
  const g = mergeGeometries(parts, false)!;
  g.computeVertexNormals();
  return g;
}

// -------------------------------------------------------------------- Fuji
/** Vertex-coloured Mt Fuji (unlit, no fog), concave profile, jagged snow line, fake sun shading. */
export function fuji(R: number, H: number, sunAz: THREE.Vector3, colors: { base: string; mid: string; snow: string; snowShade: string; haze: string; rim: string }): THREE.Mesh {
  const rows = 28, seg = 48;
  const prof: [number, number][] = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows; // 0 base .. 1 top
    const r = R * (1 - Math.pow(t, 0.62) * 0.93);
    prof.push([r, H * t]);
  }
  prof.push([R * 0.05, H * 0.985], [0, H * 0.97]);
  const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const cBase = new THREE.Color(colors.base), cMid = new THREE.Color(colors.mid), cSnow = new THREE.Color(colors.snow);
  const cSnowS = new THREE.Color(colors.snowShade), cHaze = new THREE.Color(colors.haze), cRim = new THREE.Color(colors.rim);
  const L = sunAz.clone().setY(0).normalize();
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const t = y / H;
    const a = Math.atan2(z, x);
    const snowLine = 0.6 + 0.07 * Math.sin(a * 9) + 0.05 * Math.sin(a * 23 + 1.3) + 0.04 * Math.sin(a * 41);
    const nrm = new THREE.Vector3(x, 0, z).normalize();
    const ndl = nrm.dot(L); // +1 = facing the sun (away from viewer)
    const lit = Math.max(0, ndl);
    if (t > snowLine) tmp.copy(cSnowS).lerp(cSnow, Math.pow(lit, 0.7) * 0.9 + 0.1);
    else tmp.copy(cBase).lerp(cMid, Math.min(1, t / 0.6));
    // Warm rim where the slope turns toward the sun.
    const rim = Math.max(0, 1 - Math.abs(ndl) * 2.2) * 0.35;
    tmp.lerp(cRim, rim * (t > snowLine ? 1 : 0.5));
    // Haze at the foot.
    tmp.lerp(cHaze, Math.pow(1 - Math.min(1, t / 0.45), 2) * 0.85);
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  const me = new THREE.Mesh(g, m);
  me.userData.keep = true;
  return me;
}

// ------------------------------------------------------------------ tatami
/** Tatami floor texture: 4×4 blocks, each two mats alternating orientation, with dark heri borders. */
export function tatamiTexture(): THREE.CanvasTexture {
  const n = new Simplex(5);
  const t = canvasTex(1024, 1024, (g, W) => {
    const blocks = 4, bs = W / blocks;
    const drawMat = (x: number, y: number, w: number, h: number, horiz: boolean, seed: number) => {
      const grad = horiz ? g.createLinearGradient(x, y, x + w, y) : g.createLinearGradient(x, y, x, y + h);
      const tint = seed % 2 ? ['#cfc48e', '#c4b77d'] : ['#c8bd83', '#d3c895'];
      grad.addColorStop(0, tint[0]); grad.addColorStop(1, tint[1]);
      g.fillStyle = grad; g.fillRect(x, y, w, h);
      // Weave lines run across the mat's short axis.
      g.strokeStyle = 'rgba(90,80,40,0.22)'; g.lineWidth = 1;
      if (horiz) for (let k = x; k < x + w; k += 3.2) { g.beginPath(); g.moveTo(k, y); g.lineTo(k, y + h); g.stroke(); }
      else for (let k = y; k < y + h; k += 3.2) { g.beginPath(); g.moveTo(x, k); g.lineTo(x + w, k); g.stroke(); }
      // Heri: dark cloth borders on the long edges.
      g.fillStyle = '#1d1a24';
      const hb = 7;
      if (horiz) { g.fillRect(x, y, w, hb); g.fillRect(x, y + h - hb, w, hb); }
      else { g.fillRect(x, y, hb, h); g.fillRect(x + w - hb, y, hb, h); }
      g.fillStyle = 'rgba(200,170,90,0.35)';
      if (horiz) { g.fillRect(x, y + 3, w, 1); g.fillRect(x, y + h - 4, w, 1); }
      else { g.fillRect(x + 3, y, 1, h); g.fillRect(x + w - 4, y, 1, h); }
    };
    for (let by = 0; by < blocks; by++) for (let bx = 0; bx < blocks; bx++) {
      const x = bx * bs, y = by * bs;
      const horiz = (bx + by) % 2 === 0;
      if (horiz) { drawMat(x, y, bs, bs / 2, true, bx + by); drawMat(x, y + bs / 2, bs, bs / 2, true, bx + by + 1); }
      else { drawMat(x, y, bs / 2, bs, false, bx); drawMat(x + bs / 2, y, bs / 2, bs, false, bx + 1); }
    }
    // Subtle wear.
    const img = g.getImageData(0, 0, W, W);
    for (let i = 0; i < img.data.length; i += 4) {
      const p = i / 4, px = p % W, py = Math.floor(p / W);
      const v = n.noise(px * 0.01, py * 0.01) * 10;
      img.data[i] += v; img.data[i + 1] += v; img.data[i + 2] += v * 0.6;
    }
    g.putImageData(img, 0, 0);
  });
  return t;
}

/** Concentric raked-gravel ring decal (transparent lines). */
export function rakeRingTexture(): THREE.CanvasTexture {
  return canvasTex(512, 512, (g, W) => {
    g.clearRect(0, 0, W, W);
    const c = W / 2;
    for (let r = 40; r < c - 4; r += 13) {
      g.strokeStyle = 'rgba(70,64,56,0.38)'; g.lineWidth = 3.5;
      g.beginPath(); g.arc(c, c, r, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = 'rgba(255,250,240,0.32)'; g.lineWidth = 2;
      g.beginPath(); g.arc(c, c, r + 4, 0, Math.PI * 2); g.stroke();
    }
  });
}

/** Petal-carpet decal: a soft blotch of scattered pink petals. */
export function petalCarpetTexture(): THREE.CanvasTexture {
  return canvasTex(256, 256, (g, W) => {
    g.clearRect(0, 0, W, W);
    let s = 7;
    const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < 900; i++) {
      const a = r() * Math.PI * 2, d = Math.pow(r(), 0.7) * W * 0.48;
      const x = W / 2 + Math.cos(a) * d, y = W / 2 + Math.sin(a) * d;
      const fade = 1 - d / (W * 0.5);
      g.fillStyle = `rgba(${245 + Math.floor(r() * 10)},${170 + Math.floor(r() * 50)},${195 + Math.floor(r() * 30)},${(0.55 + r() * 0.45) * fade})`;
      g.beginPath(); g.ellipse(x, y, 2.2 + r() * 2, 1.4 + r() * 1.2, r() * 3, 0, Math.PI * 2); g.fill();
    }
  });
}
