// USA arena landmarks: stylised low-poly Statue of Liberty, Capitol, Golden Gate Bridge, skyline towers, city grid.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, boxUp, cone, cyl, extrude, lathe, mesh, sphere } from './kit';

/** Cylinder/cone spanning two points (radius r0 at a, r1 at b). */
export function limb(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, seg: number, m: THREE.Material): THREE.Mesh {
  const dir = b.clone().sub(a);
  const len = dir.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, seg).translate(0, len / 2, 0);
  const me = new THREE.Mesh(g, m);
  me.position.copy(a);
  me.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return me;
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------- Statue of Liberty
export interface StatueMats { stone: THREE.Material; rock: THREE.Material; copper: THREE.Material; gold: THREE.Material; flame: THREE.Material; window: THREE.Material }

/** Faces +z, base on y = 0 (water line). ~46 units tall. */
export function buildStatue(m: StatueMats): THREE.Group {
  const g = new THREE.Group();
  g.name = 'liberty';
  // Island and the 11-point star fort.
  g.add(mesh(cyl(19, 22, 1.6, 22), m.rock, [0, -0.6, 0]));
  const star: [number, number][] = [];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    const r = i % 2 === 0 ? 14 : 9.6;
    star.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  g.add(mesh(extrude(star, 3).rotateX(-Math.PI / 2).translate(0, 2.5, 0), m.stone));
  // Pedestal: plinth, tapered shaft, cornice, observation deck.
  g.add(mesh(boxUp(10.5, 2.6, 10.5), m.stone, [0, 4, 0]));
  g.add(mesh(cyl(4.4 * Math.SQRT2, 5.0 * Math.SQRT2, 9.5, 4).rotateY(Math.PI / 4), m.stone, [0, 6.6, 0]));
  g.add(mesh(boxUp(8.6, 1.0, 8.6), m.stone, [0, 16.1, 0]));
  g.add(mesh(boxUp(7.4, 0.8, 7.4), m.stone, [0, 17.1, 0]));
  // Lit loggia windows near the top of the pedestal.
  for (let s = 0; s < 4; s++) {
    const side = new THREE.Group();
    side.rotation.y = (s * Math.PI) / 2;
    for (let k = -1; k <= 1; k++) side.add(mesh(box(0.7, 1.6, 0.1), m.window, [k * 1.5, 13.6, 4.62]));
    g.add(side);
  }
  // Figure (statue base at y = 17.9).
  const f = new THREE.Group();
  f.position.y = 17.9;
  const robe = lathe([[0, 0], [2.9, 0], [3.0, 0.6], [2.7, 3], [2.35, 7], [2.15, 10.5], [2.3, 12.6], [2.05, 14.2], [1.45, 15.1], [0.75, 15.5], [0, 15.6]], 13);
  robe.scale(1, 1, 0.82);
  f.add(mesh(robe, m.copper));
  // Toga drape across the chest.
  const drape = mesh(box(4.6, 0.9, 0.5), m.copper, [0.1, 12.2, 1.75]);
  drape.rotation.z = -0.5;
  f.add(drape);
  f.add(mesh(cyl(0.5, 0.6, 1.0, 10), m.copper, [0, 15.4, 0]));
  f.add(mesh(sphere(1.0, 12, 10), m.copper, [0, 17.1, 0.1]));
  // Crown: band + seven rays.
  f.add(mesh(cyl(1.08, 1.12, 0.45, 14), m.copper, [0, 17.4, 0.1]));
  const crownC = v(0, 17.65, 0.1);
  for (let k = 0; k < 7; k++) {
    const phi = THREE.MathUtils.degToRad(-75 + k * 25);
    const dir = v(Math.sin(phi) * Math.cos(0.42), Math.sin(0.42), Math.cos(phi) * Math.cos(0.42));
    const a = crownC.clone().addScaledVector(dir, 0.95);
    f.add(limb(a, a.clone().addScaledVector(dir, 2.1), 0.2, 0.02, 4, m.copper));
  }
  // Raised right arm (her right = -x when facing +z) with the torch.
  const shoulderR = v(-1.55, 14.6, 0);
  const handR = v(-2.6, 22.3, 0.35);
  f.add(limb(shoulderR, handR, 0.62, 0.45, 8, m.copper));
  f.add(mesh(sphere(0.55, 8, 6), m.copper, [handR.x, handR.y, handR.z]));
  f.add(limb(handR.clone().setY(handR.y - 0.3), handR.clone().setY(handR.y + 1.5), 0.32, 0.38, 8, m.copper));
  f.add(mesh(lathe([[0, 0], [0.45, 0], [1.05, 0.7], [1.15, 0.95], [0, 0.95]], 12), m.gold, [handR.x, handR.y + 1.45, handR.z]));
  const flame = mesh(lathe([[0, 0], [0.85, 0.1], [0.8, 0.7], [0.45, 1.4], [0, 2.1]], 10), m.flame, [handR.x, handR.y + 2.35, handR.z]);
  flame.name = 'torch-flame';
  flame.userData.keep = true;
  f.add(flame);
  // Left arm cradling the tablet.
  const shoulderL = v(1.55, 14.5, 0.1);
  const elbowL = v(2.45, 11.8, 0.6);
  f.add(limb(shoulderL, elbowL, 0.55, 0.45, 8, m.copper));
  f.add(limb(elbowL, v(2.0, 12.9, 1.6), 0.42, 0.36, 8, m.copper));
  const tablet = mesh(box(1.5, 3.0, 0.45), m.copper, [2.35, 13.1, 1.45]);
  tablet.rotation.set(-0.25, 0.3, 0.22);
  f.add(tablet);
  g.add(f);
  return g;
}

// ------------------------------------------------------------------- Capitol
export interface CapitolMats { white: THREE.Material; dome: THREE.Material; window: THREE.Material; terrace: THREE.Material; lawn: THREE.Material; bronze: THREE.Material }

/** Faces +z, base at y = 0. ~48 units tall, ~130 wide. */
export function buildCapitol(m: CapitolMats): THREE.Group {
  const g = new THREE.Group();
  g.name = 'capitol';
  g.add(mesh(boxUp(150, 1, 90), m.lawn, [0, -0.5, 10]));
  g.add(mesh(boxUp(132, 3, 44), m.terrace, [0, 0, 0]));
  g.add(mesh(boxUp(30, 1.5, 10), m.terrace, [0, 0, 26])); // front steps
  const Y0 = 3;
  // Central block, connecting wings, end pavilions.
  g.add(mesh(boxUp(42, 12, 28), m.white, [0, Y0, 0]));
  g.add(mesh(boxUp(42.6, 1.2, 28.6), m.white, [0, Y0 + 12, 0]));
  for (const s of [-1, 1]) {
    g.add(mesh(boxUp(28, 10, 22), m.white, [s * 35, Y0, 0]));
    g.add(mesh(boxUp(28.4, 1, 22.4), m.white, [s * 35, Y0 + 10, 0]));
    g.add(mesh(boxUp(16, 11, 28), m.white, [s * 57, Y0, 0]));
    g.add(mesh(boxUp(16.4, 1, 28.4), m.white, [s * 57, Y0 + 11, 0]));
  }
  // Porticos with columns and pediments (front).
  const colGeo = cyl(0.55, 0.62, 9.2, 8);
  const portico = (cx: number, z: number, n: number, span: number, h: number) => {
    for (let i = 0; i < n; i++) g.add(mesh(colGeo, m.white, [cx - span / 2 + (i * span) / (n - 1), Y0 + 0.4, z]));
    g.add(mesh(boxUp(span + 2.4, 1.1, 4), m.white, [cx, Y0 + 9.6, z - 1]));
    const ped = extrude([[-(span + 2.4) / 2, 0], [(span + 2.4) / 2, 0], [0, h]], 3.6);
    g.add(mesh(ped, m.white, [cx, Y0 + 10.7, z - 1]));
  };
  portico(0, 15.5, 8, 18, 3.6);
  portico(-57, 15.5, 4, 9, 2.2);
  portico(57, 15.5, 4, 9, 2.2);
  // Lit windows on the front facade (two storeys).
  const winGeos: THREE.BufferGeometry[] = [];
  const addWin = (x: number, y: number, z: number) => winGeos.push(new THREE.BoxGeometry(1.1, 2.2, 0.15).translate(x, y, z));
  for (const s of [-1, 1]) {
    for (let i = 0; i < 9; i++) for (const y of [Y0 + 3, Y0 + 7]) addWin(s * (22.5 + i * 2.9), y, 11.05);
    for (let i = 0; i < 4; i++) for (const y of [Y0 + 3, Y0 + 7.5]) addWin(s * (51.5 + i * 3.6), y, 14.05);
  }
  for (let i = 0; i < 4; i++) for (const y of [Y0 + 3, Y0 + 7.5]) { addWin(-15 - i * 1.6 + 0.2, y, 14.05); addWin(15 + i * 1.6 - 0.2, y, 14.05); }
  const wg = mergeGeometries(winGeos, false)!;
  winGeos.forEach((w) => w.dispose());
  g.add(new THREE.Mesh(wg, m.window));
  // ---- dome
  const D0 = Y0 + 13.2;
  g.add(mesh(cyl(12.2, 12.6, 3.6, 28), m.white, [0, D0, 0]));
  g.add(mesh(cyl(9.3, 9.3, 7.6, 28), m.white, [0, D0 + 3.6, 0]));
  // Glowing drum windows behind the peristyle.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const w = mesh(box(1.4, 4.2, 0.2), m.window, [Math.sin(a) * 9.35, D0 + 7.2, Math.cos(a) * 9.35]);
    w.rotation.y = a;
    g.add(w);
  }
  const pCol = cyl(0.42, 0.48, 7.6, 7);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    g.add(mesh(pCol, m.white, [Math.sin(a) * 11.2, D0 + 3.6, Math.cos(a) * 11.2]));
  }
  g.add(mesh(cyl(11.9, 11.9, 1.3, 28), m.white, [0, D0 + 11.2, 0]));
  g.add(mesh(cyl(9.6, 9.8, 3.6, 28), m.white, [0, D0 + 12.5, 0]));
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * Math.PI * 2;
    const w = mesh(box(0.9, 1.8, 0.2), m.window, [Math.sin(a) * 9.62, D0 + 14.3, Math.cos(a) * 9.62]);
    w.rotation.y = a;
    g.add(w);
  }
  const DB = D0 + 16.1;
  const prof: [number, number][] = [];
  for (let i = 0; i <= 10; i++) {
    const t = (i / 10) * (Math.PI / 2);
    prof.push([9.2 * Math.cos(t) * (i === 10 ? 0 : 1), 11.5 * Math.sin(t)]);
  }
  prof[10] = [2.2, 11.3];
  prof.push([0, 11.3]);
  g.add(mesh(lathe(prof, 32), m.dome, [0, DB, 0]));
  // Ribs.
  const ribPts = prof.slice(0, 10).map(([r, y]) => new THREE.Vector2(r + 0.12, y));
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const pts = ribPts.map((p) => v(Math.sin(a) * p.x, DB + p.y, Math.cos(a) * p.x));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.16, 3), m.white));
  }
  // Lantern + Statue of Freedom.
  const L0 = DB + 11.2;
  g.add(mesh(cyl(2.3, 2.4, 3.2, 12), m.white, [0, L0, 0]));
  g.add(mesh(cyl(1.7, 1.7, 3.2, 12), m.window, [0, L0 + 0.1, 0]));
  g.add(mesh(lathe([[2.5, 0], [2.3, 0.6], [1.4, 1.9], [0.4, 2.5], [0, 2.6]], 12), m.dome, [0, L0 + 3.2, 0]));
  g.add(mesh(cyl(0.35, 0.45, 1.4, 8), m.white, [0, L0 + 5.6, 0]));
  g.add(mesh(cyl(0.3, 0.5, 2.0, 8), m.bronze, [0, L0 + 7.0, 0]));
  g.add(mesh(sphere(0.32, 8, 6), m.bronze, [0, L0 + 9.2, 0]));
  return g;
}

// --------------------------------------------------------- Golden Gate Bridge
export interface BridgeMats { orange: THREE.Material; deck: THREE.Material; hill: THREE.Material; concrete: THREE.Material }
export interface Bridge { group: THREE.Group; cable: THREE.LineSegments; lamps: number[]; deckY: number; half: number }

/** Spans along x, centred on origin, water line y = 0. */
export function buildGoldenGate(m: BridgeMats, cableColor: string): Bridge {
  const g = new THREE.Group();
  g.name = 'golden-gate';
  const TOW = 64, H = 74, D = 20, ANCH = 132, HW = 5.2;
  // Towers: two stepped legs + art-deco portal struts.
  for (const sx of [-1, 1]) {
    const tx = sx * TOW;
    g.add(mesh(boxUp(12, 6, 16), m.concrete, [tx, -1, 0])); // pier
    for (const sz of [-1, 1]) {
      const z = sz * HW;
      const secs: [number, number, number][] = [[3.4, 0, D + 10], [2.9, D + 10, D + 34], [2.5, D + 34, H]];
      for (const [w, y0, y1] of secs) g.add(mesh(boxUp(w, y1 - y0, w * 1.15), m.orange, [tx, 5 + y0 - 5, z]));
      g.add(mesh(boxUp(2.9, 1.2, 3.2), m.orange, [tx, H, z]));
    }
    for (const [y, h] of [[D - 3, 3], [D + 14, 2.6], [D + 30, 2.4], [D + 44, 2.2], [H - 3, 3]] as [number, number][]) {
      g.add(mesh(boxUp(2.2, h, HW * 2), m.orange, [tx, y, 0]));
      g.add(mesh(boxUp(2.6, 0.6, HW * 2 + 0.6), m.orange, [tx, y + h, 0]));
    }
  }
  // Deck with a dark truss underside.
  g.add(mesh(boxUp(ANCH * 2, 1.0, HW * 2 + 1), m.deck, [0, D, 0]));
  g.add(mesh(boxUp(ANCH * 2, 2.6, HW * 2 - 1), m.orange, [0, D - 2.6, 0]));
  // Approach piers and anchorages.
  for (const sx of [-1, 1]) {
    for (const x of [96, 116]) g.add(mesh(boxUp(4, D - 2.6, 6), m.concrete, [sx * x, -1, 0]));
    g.add(mesh(boxUp(14, D + 4, 16), m.concrete, [sx * ANCH, -1, 0]));
    // Headlands.
    const hill = lathe([[0, 46], [24, 40], [48, 26], [70, 12], [92, 2], [100, -2], [0, -2]], 14);
    hill.scale(1, 1, 0.8);
    g.add(mesh(hill, m.hill, [sx * (ANCH + 62), -1, 22]));
  }
  // Main cables (catenary-ish parabolas) and suspenders.
  const cableY = (x: number) => {
    const ax = Math.abs(x);
    if (ax <= TOW) return D + 3 + (H - D - 3) * Math.pow(ax / TOW, 2);
    const s = (ax - TOW) / (ANCH - TOW);
    return H + (D + 3 - H) * s - Math.sin(s * Math.PI) * 5;
  };
  const susp: number[] = [];
  for (const z of [-HW, HW]) {
    const pts: THREE.Vector3[] = [];
    for (let x = -ANCH; x <= ANCH + 0.01; x += 4) pts.push(v(x, cableY(x), z));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 132, 0.55, 5), m.orange));
    for (let x = -ANCH + 6; x < ANCH - 4; x += 3) {
      if (Math.abs(Math.abs(x) - TOW) < 2) continue;
      susp.push(x, cableY(x) - 0.3, z, x, D + 1, z);
    }
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(susp, 3));
  const cable = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ color: cableColor, transparent: true, opacity: 0.7 }));
  g.add(cable);
  const lamps: number[] = [];
  for (let x = -ANCH; x <= ANCH; x += 6) for (const z of [-HW, HW]) lamps.push(x, D + 2.2, z);
  return { group: g, cable, lamps, deckY: D + 1.2, half: ANCH };
}

// --------------------------------------------------------------- skyscrapers
export interface TowerMats { office: THREE.Material; glass: THREE.Material; steel: THREE.Material; crownW: THREE.Material; crownR: THREE.Material; crownB: THREE.Material }

/** World-scaled UVs for window textures: 1 window ≈ 1×1.15 units; roofs map to the texture's roof band. */
export function towerBox(w: number, h: number, d: number, x: number, y0: number, z: number, r: () => number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const U = 1 / 32, V = 1 / (64 * 1.15);
  const ou = Math.floor(r() * 32) / 32, ov = Math.floor(r() * 64) / 64;
  for (let face = 0; face < 6; face++) {
    for (let k = 0; k < 4; k++) {
      const i = face * 4 + k;
      if (face === 2 || face === 3) { uv.setXY(i, 0.5 + uv.getX(i) * 0.01, 0.997); continue; }
      const fw = face < 2 ? d : w;
      uv.setXY(i, uv.getX(i) * fw * U + ou, uv.getY(i) * h * V + ov);
    }
  }
  g.translate(x, y0 + h / 2, z);
  return g;
}

/** Empire-State-like stepped art-deco tower with a lit tricolour crown and mast. Base y = 0. */
export function buildEmpire(m: TowerMats, r: () => number): { group: THREE.Group; top: THREE.Vector3 } {
  const g = new THREE.Group();
  const geos = [
    towerBox(30, 18, 24, 0, 0, 0, r),
    towerBox(24, 22, 19, 0, 18, 0, r),
    towerBox(17, 46, 14, 0, 40, 0, r),
    towerBox(13, 6, 11, 0, 86, 0, r),
  ];
  const og = mergeGeometries(geos, false)!;
  geos.forEach((x) => x.dispose());
  g.add(new THREE.Mesh(og, m.office));
  // Crown tiers lit red / white / blue.
  g.add(mesh(boxUp(10.6, 3.2, 8.6), m.crownR, [0, 92, 0]));
  g.add(mesh(boxUp(8.2, 3.2, 6.6), m.crownW, [0, 95.2, 0]));
  g.add(mesh(boxUp(6, 3.2, 4.8), m.crownB, [0, 98.4, 0]));
  g.add(mesh(cyl(1.6, 2.2, 7, 8), m.steel, [0, 101.6, 0]));
  g.add(mesh(cyl(0.35, 0.8, 13, 6), m.steel, [0, 108.6, 0]));
  return { group: g, top: v(0, 121.8, 0) };
}

/** Tapered, twisted square tower (One-WTC-like) with a spire. Base y = 0. */
export function buildTwisted(m: TowerMats): { group: THREE.Group; top: THREE.Vector3 } {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(towerBox(19, 20, 19, 0, 0, 0, Math.random), m.glass));
  const H = 92, b = 9.5, t = 4.6;
  const B = [v(-b, 20, -b), v(b, 20, -b), v(b, 20, b), v(-b, 20, b)];
  const T = [v(0, 20 + H, -t * Math.SQRT2), v(t * Math.SQRT2, 20 + H, 0), v(0, 20 + H, t * Math.SQRT2), v(-t * Math.SQRT2, 20 + H, 0)];
  const pos: number[] = [], uvs: number[] = [];
  const tri = (a: THREE.Vector3, bb: THREE.Vector3, c: THREE.Vector3, ua: number[], ub: number[], uc: number[]) => {
    pos.push(a.x, a.y, a.z, bb.x, bb.y, bb.z, c.x, c.y, c.z);
    uvs.push(...ua, ...ub, ...uc);
  };
  const VS = H / (64 * 1.15);
  for (let i = 0; i < 4; i++) {
    const b0 = B[i], b1 = B[(i + 1) % 4], t0 = T[i], t1 = T[(i + 1) % 4];
    // Base edge -> top corner above its midpoint, then top edge -> shared base corner.
    tri(b0, t0, b1, [0, 0], [0.3, VS], [0.6, 0]);
    tri(t0, t1, b1, [0.3, VS], [0.75, VS], [0.6, 0]);
  }
  for (const k of [[0, 1, 2], [0, 2, 3]]) { const [a, bb, c] = k.map((i) => T[i]); tri(a, c, bb, [0.5, 0.997], [0.5, 0.997], [0.5, 0.997]); }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  sg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  sg.computeVertexNormals();
  g.add(new THREE.Mesh(sg, m.glass));
  g.add(mesh(cyl(0.3, 0.9, 30, 6), m.steel, [0, 20 + H, 0]));
  return { group: g, top: v(0, 20 + H + 30, 0) };
}

/** Chrysler-like tower: shaft + terraced, lit sunburst crown + needle. Base y = 0. */
export function buildDeco(m: TowerMats, r: () => number): { group: THREE.Group; top: THREE.Vector3 } {
  const g = new THREE.Group();
  const geos = [towerBox(20, 30, 20, 0, 0, 0, r), towerBox(14, 44, 14, 0, 30, 0, r)];
  const og = mergeGeometries(geos, false)!;
  geos.forEach((x) => x.dispose());
  g.add(new THREE.Mesh(og, m.office));
  // Terraced crown (square lathe) in steel, with glowing arches (smaller glow lathe inset).
  const tiers: [number, number][] = [];
  let y = 0, rr = 7.2;
  for (let i = 0; i < 6; i++) {
    tiers.push([rr, y], [rr * 0.93, y + 1.6], [rr * 0.82, y + 2.6]);
    y += 2.6; rr *= 0.8;
  }
  tiers.push([0.6, y], [0, y]);
  const crown = lathe(tiers, 4).rotateY(Math.PI / 4);
  g.add(mesh(crown, m.steel, [0, 74, 0]));
  const glowC = lathe(tiers.map(([a, b]) => [a * 0.97, b] as [number, number]), 4).rotateY(Math.PI / 4);
  glowC.scale(1.035, 1, 1.035);
  const gm = mesh(glowC, m.crownW, [0, 73.8, 0]);
  gm.scale.set(1, 0.98, 1);
  g.add(gm);
  g.add(mesh(cone(0.5, 16, 6), m.steel, [0, 74 + y, 0]));
  return { group: g, top: v(0, 74 + y + 16, 0) };
}

// ------------------------------------------------------------- water tower
export function waterTowerGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    cyl(1.6, 1.6, 2.8, 10, false).translate(0, 2.2, 0),
    cone(1.85, 1.3, 10).translate(0, 5.0, 0),
    cyl(1.75, 1.75, 0.2, 10).translate(0, 2.1, 0),
  ];
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) parts.push(cyl(0.08, 0.08, 2.2, 4).translate(x, 0, z));
  const ni = parts.map((p) => (p.index ? p.toNonIndexed() : p));
  const out = mergeGeometries(ni, false)!;
  parts.forEach((p) => p.dispose());
  ni.forEach((p) => p.dispose());
  return out;
}
