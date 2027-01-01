// Shadow Dungeon — a vaulted stone crypt lit by cold fire, with a colossal rune-carved gate
// holding a swirling blue portal behind black's side. Obsidian altar, glowing floor cracks,
// orbiting rune glyphs, hanging chains and violet ground fog.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ArenaDef } from './types';
import {
  archBlock, baseInstance, boxUp, buildEnvironment, cyl, dome, extrude, glow, keyLight, lathe, mat, mergeStatic, mesh, rng,
  type V3,
} from './kit';
import { ParticleSystem } from '../fx/Particles';
import { ashlarTextures, daisTopTextures, flagstoneTextures, GLYPH_COUNT, hazeGradient, radialGlow, runeAtlas, runeBand } from './shadow-tex';
import { archRing, archShape, flameBillboards, fogLayerMaterial, portalMaterial, runeBillboards, type FlameSpec, type RuneSpec } from './shadow-fx';

const FLOOR = -2.4;
/** Gate centre (z) and portal base height. */
const GZ = -24;
const GB = FLOOR + 0.9;
const PORTAL_HW = 4.5, PORTAL_RH = 9;
const ARCH_TOP = PORTAL_RH + PORTAL_HW;
/** Outer wall apothem (12-sided hall). Everything solid & tall stays outside the camera's
 *  reachable ball (orbit radius 22 around the board), so the default zoom range is safe. */
const WALL_A = 33;
const RIB_R = 11;
const PIER_R = WALL_A / Math.cos(Math.PI / 12) - 0.4;
const CROWN_R = PIER_R - RIB_R;
const CROWN_Y = FLOOR + 18.6 + RIB_R;
const GREAT_R = 25;

/** Box-projected UVs in world units (merged geometry is non-indexed). */
function boxUV(geo: THREE.BufferGeometry) {
  const p = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i + 2 < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    n.subVectors(c, b).cross(new THREE.Vector3().subVectors(a, b));
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    for (let k = 0; k < 3; k++) {
      const x = p.getX(i + k), y = p.getY(i + k), z = p.getZ(i + k);
      if (ay >= ax && ay >= az) uv.setXY(i + k, x, z);
      else if (ax >= az) uv.setXY(i + k, z, y);
      else uv.setXY(i + k, x, y);
    }
  }
  uv.needsUpdate = true;
}

/** Cylinder rod geometry between two points. */
function rod(from: V3, to: V3, r: number, seg = 6): THREE.BufferGeometry {
  const A = new THREE.Vector3(...from), B = new THREE.Vector3(...to);
  const dir = new THREE.Vector3().subVectors(B, A);
  const len = dir.length();
  const g = new THREE.CylinderGeometry(r, r, len, seg, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
  return g;
}

/** Facing-the-centre yaw for an object placed at angle `a` on a ring (local +z → origin). */
const faceIn = (a: number) => Math.atan2(-Math.cos(a), -Math.sin(a));

export const shadow: ArenaDef = {
  id: 'shadow',
  name: 'Shadow Dungeon',
  tagline: 'Cold fire, iron chains and a gate that hums with the void.',
  exposure: 1.12,
  bloom: { strength: 0.6, radius: 0.62, threshold: 0.85 },
  vignette: 0.62,
  ui: {
    accent: '#5fe3ff', accent2: '#8f6bff', panel: 'rgba(9,9,26,0.8)', panelBorder: 'rgba(95,227,255,0.32)',
    text: '#e6edff', muted: '#97a3cf', font: '"Inter", system-ui, sans-serif', titleFont: '"Uncial Antiqua", "Cinzel", serif',
    backdrop: 'radial-gradient(ellipse at 50% 32%, #2d4bd0 0%, #1e1a66 26%, #0c0b24 60%, #040309 100%)',
  },
  board: {
    light: { style: 'marble', color: '#d3d7e3', color2: '#8f95aa', scale: 0.85 },
    dark: { style: 'marble', color: '#17142f', color2: '#3b3378', scale: 0.85 },
    frame: { style: 'marble', color: '#100e1f', color2: '#3a3176', scale: 0.7 },
    frameRoughness: 0.28,
    frameMetalness: 0.15,
    inlay: '#8fb8ff',
    roughness: 0.24,
    clearcoat: 0.7,
    ledGrid: '#1b4fc4',
    coord: 'rgba(170,205,255,0.9)',
    marker: '#46f0ff',
    lastMove: '#7d6bff',
  },
  captureFx: {
    sprite: 'ember', colors: ['#5fd8ff', '#3a7bff', '#a8ecff', '#8a6bff'], size: [0.05, 0.13], additive: true,
    burstCount: 120, speed: 3.4, gravity: 0.9, spin: 4, life: [0.9, 1.9], upward: 0.75, drag: 1.7, sway: 0.25, swayFreq: 3,
  },
  build(ctx) {
    const q = ctx.quality;
    const root = new THREE.Group();
    root.name = 'arena-shadow';
    const R = rng(1337);
    const hi = q.textureSize >= 1024;

    // ---------------------------------------------------------------- materials
    const wallT = ashlarTextures(hi ? 512 : 256, 4, [60, 58, 76]);
    for (const t of [wallT.map, wallT.bump]) t.repeat.set(0.14, 0.14);
    const wallMat = new THREE.MeshStandardMaterial({ map: wallT.map, bumpMap: wallT.bump, bumpScale: 2, roughness: 0.86, envMapIntensity: 0.6 });
    const gateMat = new THREE.MeshStandardMaterial({ map: wallT.map, bumpMap: wallT.bump, bumpScale: 2.5, roughness: 0.7, color: '#aab3dc', envMapIntensity: 0.8 });
    const darkStone = mat('#000', { pattern: { style: 'stone', color: '#2b2a36', color2: '#14131b', scale: 1.1 }, tile: 3, roughness: 0.8, envMapIntensity: 0.6 });
    const obsidian = mat('#0d0c17', { roughness: 0.16, metalness: 0.15, envMapIntensity: 1.5 });
    const iron = mat('#2a2b33', { metalness: 0.9, roughness: 0.42, envMapIntensity: 1.1 });
    const rubbleMat = mat('#34323f', { roughness: 0.92, flat: true, envMapIntensity: 0.5 });
    const edgeGlow = glow('#2f6bff', 1.5);
    const rimGlow = glow('#5fd2ff', 3.2);
    const coalGlow = glow('#1f5cff', 2.2);
    const gemGlow = glow('#8fe9ff', 4);
    const voidMat = new THREE.MeshBasicMaterial({ color: '#020207' });

    const statics = new THREE.Group();
    statics.name = 'dungeon';
    const add = (g: THREE.BufferGeometry, m: THREE.Material, p: V3 = [0, 0, 0], ry = 0, s?: V3, parent: THREE.Object3D = statics) => {
      const o = mesh(g, m, p, ry, s);
      parent.add(o);
      return o;
    };

    // -------------------------------------------------------------------- floor
    const fl = flagstoneTextures(hi ? 1024 : 512, 8);
    const floorRep = 84 / 8;
    for (const t of [fl.map, fl.bump, fl.rough!, fl.emissive!]) t.repeat.set(floorRep, floorRep);
    const floorMat = new THREE.MeshStandardMaterial({
      map: fl.map, bumpMap: fl.bump, bumpScale: 1.6, roughnessMap: fl.rough!, roughness: 1, metalness: 0,
      emissiveMap: fl.emissive!, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.8, envMapIntensity: 1.0,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(84, 84).rotateX(-Math.PI / 2), floorMat);
    floor.position.y = FLOOR;
    floor.receiveShadow = true;
    floor.name = 'floor';
    root.add(floor);

    // ---------------------------------------------------- obsidian altar (dais)
    const A1 = 7.0, A2 = 8.35, A3 = 9.7;
    const cr = (a: number) => a / Math.cos(Math.PI / 8);
    add(cyl(cr(A1), cr(A1) + 0.06, 0.62, 8, true).rotateY(Math.PI / 8), obsidian, [0, -1.0, 0]);
    add(cyl(cr(A2), cr(A2) + 0.06, 0.7, 8).rotateY(Math.PI / 8), obsidian, [0, -1.7, 0]);
    add(cyl(cr(A3), cr(A3) + 0.1, 0.7, 8).rotateY(Math.PI / 8), obsidian, [0, FLOOR, 0]);
    // Glowing seams along each tier's top edge.
    for (const [a, top] of [[A1, -0.38], [A2, -1.0], [A3, -1.7]] as const) {
      add(cyl(cr(a) + 0.025, cr(a) + 0.025, 0.045, 8, true).rotateY(Math.PI / 8), edgeGlow, [0, top - 0.09, 0]);
    }
    // Textured top (rune channels) as an explicit octagon fan with planar UVs.
    const span = cr(A1) * 2;
    const dt = daisTopTextures(hi ? 1024 : 512, span, A1);
    const topPos: number[] = [0, 0, 0], topUv: number[] = [0.5, 0.5], topIdx: number[] = [];
    for (let i = 0; i < 8; i++) {
      const t = Math.PI / 8 + (i * Math.PI) / 4;
      const x = Math.cos(t) * cr(A1), z = Math.sin(t) * cr(A1);
      topPos.push(x, 0, z); topUv.push(0.5 + x / span, 0.5 - z / span);
      topIdx.push(0, 1 + ((i + 1) % 8), 1 + i);
    }
    const topGeo = new THREE.BufferGeometry();
    topGeo.setAttribute('position', new THREE.Float32BufferAttribute(topPos, 3));
    topGeo.setAttribute('uv', new THREE.Float32BufferAttribute(topUv, 2));
    topGeo.setIndex(topIdx);
    topGeo.computeVertexNormals();
    const daisTopMat = new THREE.MeshStandardMaterial({
      map: dt.map, emissiveMap: dt.emissive, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 1.6,
      roughness: 0.14, metalness: 0.1, envMapIntensity: 1.4,
    });
    const daisTop = new THREE.Mesh(topGeo, daisTopMat);
    daisTop.position.y = -0.381;
    daisTop.receiveShadow = true;
    daisTop.name = 'dais-top';
    root.add(daisTop);

    // ------------------------------------------------------------ hall of bays
    const flames: FlameSpec[] = [];
    const violet = new THREE.Color('#8a63ff'), cyan = new THREE.Color('#3fa9ff');
    const haloSpots: { p: THREE.Vector3; ry: number }[] = [];
    const alcoveSpots: { p: THREE.Vector3; ry: number; k: number }[] = [];
    const cupGeo = lathe([[0, 0], [0.12, 0], [0.28, 0.22], [0.3, 0.3], [0.22, 0.3], [0, 0.18]], 10);
    for (let k = 0; k < 12; k++) {
      const th = -Math.PI / 2 + (k * Math.PI) / 6;
      const bay = new THREE.Group();
      bay.position.set(Math.cos(th) * WALL_A, FLOOR, Math.sin(th) * WALL_A);
      bay.rotation.y = faceIn(th);
      add(archBlock(17.8, 18, 1.6, 8.5, 13, 12), wallMat, [0, 0, 0], 0, undefined, bay);
      add(boxUp(8.9, 13.2, 0.6), wallMat, [0, 0, -1.3], 0, undefined, bay);
      add(boxUp(17.8, 8, 1.6), wallMat, [0, 18, 0], 0, undefined, bay);
      add(boxUp(18, 0.55, 2.2), darkStone, [0, 17.6, 0.15], 0, undefined, bay);
      add(boxUp(18, 0.7, 2.2), darkStone, [0, 0, 0.15], 0, undefined, bay);
      statics.add(bay);
      bay.updateMatrixWorld(true);
      alcoveSpots.push({ p: new THREE.Vector3(0, 6.4, -0.95).applyMatrix4(bay.matrixWorld), ry: faceIn(th), k });

      // Engaged pillar at the bay corner + vault rib springing toward the centre.
      const ph = th + Math.PI / 12;
      const pil = new THREE.Group();
      pil.position.set(Math.cos(ph) * PIER_R, FLOOR, Math.sin(ph) * PIER_R);
      pil.rotation.y = faceIn(ph);
      add(boxUp(3.8, 1.6, 3.8), darkStone, [0, 0, 0], 0, undefined, pil);
      add(cyl(1.5, 1.62, 16.2, 12), wallMat, [0, 1.6, 0], 0, undefined, pil);
      add(boxUp(3.1, 0.4, 3.1), darkStone, [0, 17.4, 0], 0, undefined, pil);
      add(boxUp(3.9, 0.8, 3.9), darkStone, [0, 17.8, 0], 0, undefined, pil);
      for (const y of [6.0, 13.0]) add(cyl(1.66, 1.66, 0.3, 12), iron, [0, y, 0], 0, undefined, pil);
      add(new THREE.TorusGeometry(RIB_R, 0.5, 5, 14, Math.PI / 2).rotateY(Math.PI / 2).translate(0, 0, RIB_R), darkStone, [0, 18.6, 0], 0, undefined, pil);
      // Sconce with violet witch-fire.
      add(boxUp(0.22, 0.22, 1.1), iron, [0, 6.6, 1.6], 0, undefined, pil);
      add(cupGeo, iron, [0, 6.72, 2.2], 0, undefined, pil);
      statics.add(pil);
      pil.updateMatrixWorld(true);
      const fp = new THREE.Vector3(0, 6.98, 2.2).applyMatrix4(pil.matrixWorld);
      flames.push({ pos: fp, w: 0.55, h: 1.0, color: violet, seed: R() * 10 });
      haloSpots.push({ p: new THREE.Vector3(0, 7.2, 1.75).applyMatrix4(pil.matrixWorld), ry: faceIn(ph) });
    }
    // Crown ring where the vault ribs meet, lost in darkness above.
    add(new THREE.TorusGeometry(CROWN_R, 0.6, 5, 48).rotateX(Math.PI / 2), darkStone, [0, CROWN_Y, 0]);

    // ------------------------------------------------- free-standing great pillars
    const runeStripTex = runeBand(512, 64, 6, 21, true);
    const stripMat = new THREE.MeshBasicMaterial({
      map: runeStripTex, color: new THREE.Color('#58c8ff').multiplyScalar(1.6), transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false,
    });
    const innerPillars: THREE.Vector3[] = [];
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      const g = new THREE.Group();
      g.position.set(Math.cos(a) * GREAT_R, FLOOR, Math.sin(a) * GREAT_R);
      g.rotation.y = faceIn(a);
      innerPillars.push(g.position.clone());
      add(boxUp(3.2, 1.3, 3.2), darkStone, [0, 0, 0], 0, undefined, g);
      add(boxUp(2.8, 0.5, 2.8), darkStone, [0, 1.3, 0], 0, undefined, g);
      add(cyl(1.25, 1.25, 15.5, 8).rotateY(Math.PI / 8), wallMat, [0, 1.8, 0], 0, undefined, g);
      for (const y of [4.5, 12.5]) add(cyl(1.38, 1.38, 0.32, 8).rotateY(Math.PI / 8), iron, [0, y, 0], 0, undefined, g);
      add(boxUp(3.0, 0.5, 3.0), darkStone, [0, 17.3, 0], 0, undefined, g);
      add(boxUp(3.7, 0.9, 3.7), darkStone, [0, 17.8, 0], 0, undefined, g);
      add(new THREE.PlaneGeometry(0.65, 6.5), stripMat, [0, 8.5, 1.18], 0, undefined, g);
      statics.add(g);
    }

    // ----------------------------------------------------------- the great gate
    const gate = new THREE.Group();
    gate.position.set(0, 0, GZ);
    add(boxUp(21.5, 0.3, 8.4), darkStone, [0, FLOOR, 1.3], 0, undefined, gate);
    add(boxUp(20, 0.3, 7), darkStone, [0, FLOOR + 0.3, 0.7], 0, undefined, gate);
    add(boxUp(18.5, 0.3, 5.6), darkStone, [0, FLOOR + 0.6, 0.1], 0, undefined, gate);
    const bandTex = runeBand(1024, 128, 11, 7);
    const bandMat = new THREE.MeshBasicMaterial({
      map: bandTex, color: new THREE.Color('#5ed6ff').multiplyScalar(2.2), transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false,
    });
    for (const sx of [-1, 1]) {
      const x0 = sx * (PORTAL_HW + 1.65);
      add(boxUp(3.9, 1.0, 3.9), darkStone, [x0, GB, 0], 0, undefined, gate);
      let y = GB + 1.0;
      for (const h of [2.5, 2.3, 2.6, 2.4, 2.3, 2.4]) {
        const w = 3.0 + (R() - 0.5) * 0.3, d = 3.0 + (R() - 0.5) * 0.3;
        add(boxUp(w, h - 0.07, d), gateMat, [x0 + (R() - 0.5) * 0.12, y, (R() - 0.5) * 0.12], (R() - 0.5) * 0.05, undefined, gate);
        y += h;
      }
      add(new THREE.PlaneGeometry(0.62, 9), stripMat, [x0, GB + 7.4, 1.62], 0, undefined, gate);
    }
    add(archBlock(PORTAL_HW * 2 + 0.4, ARCH_TOP + 1.5, 2.4, PORTAL_HW * 2, ARCH_TOP, 24), gateMat, [0, GB, 0], 0, undefined, gate);
    const LT = GB + ARCH_TOP + 1.5;
    add(boxUp(17, 2.6, 3.8), gateMat, [0, LT, 0], 0, undefined, gate);
    add(boxUp(18, 0.5, 4.3), darkStone, [0, LT + 2.6, 0], 0, undefined, gate);
    add(boxUp(11, 1.2, 3.2), gateMat, [0, LT + 3.1, 0], 0, undefined, gate);
    add(extrude([[-3.8, 0], [3.8, 0], [2.4, 1.9], [0, 4.0], [-2.4, 1.9]], 2.4), gateMat, [0, LT + 4.3, 0], 0, undefined, gate);
    add(new THREE.PlaneGeometry(14.4, 1.75), bandMat, [0, LT + 1.3, 1.92], 0, undefined, gate);
    add(new THREE.TorusGeometry(1.0, 0.09, 6, 32), rimGlow, [0, LT + 5.95, 1.25], 0, undefined, gate);
    add(new THREE.OctahedronGeometry(0.52), gemGlow, [0, LT + 5.95, 1.3], 0, [1, 1.4, 0.5], gate);
    add(archRing(PORTAL_HW, PORTAL_RH, 0.2, 0.12), rimGlow, [0, GB, 1.22], 0, undefined, gate);
    add(new THREE.ShapeGeometry(archShape(PORTAL_HW + 0.05, PORTAL_RH), 16), voidMat, [0, GB, -0.9], 0, undefined, gate);
    statics.add(gate);

    // Portal flank braziers (tall iron stands).
    const bowlGeo = lathe([[0, 0], [0.35, 0.02], [0.75, 0.25], [0.95, 0.55], [1.0, 0.64], [0.9, 0.62], [0.7, 0.38], [0, 0.32]], 16);
    const coalGeo = dome(0.8, 12, 4);
    for (const sx of [-1, 1]) {
      const x = sx * 10.6, z = GZ + 4.6;
      add(cyl(0.32, 0.55, 2.6, 8), iron, [x, FLOOR, z]);
      add(cyl(0.7, 0.7, 0.25, 8), iron, [x, FLOOR, z]);
      add(bowlGeo, iron, [x, FLOOR + 2.6, z], 0, [0.8, 0.8, 0.8]);
      add(coalGeo, coalGlow, [x, FLOOR + 2.83, z], 0, [0.8, 0.25, 0.8]);
      flames.push({ pos: new THREE.Vector3(x, FLOOR + 2.9, z), w: 1.2, h: 2.0, color: cyan, seed: R() * 10 });
    }

    // Big tripod braziers left and right of the board (these carry point lights).
    const brazierX = 12.2;
    for (const sx of [-1, 1]) {
      const x = sx * brazierX;
      for (let l = 0; l < 3; l++) {
        const a = (l / 3) * Math.PI * 2 + 0.4;
        statics.add(mesh(rod([x + Math.cos(a) * 0.95, FLOOR, Math.sin(a) * 0.95], [x + Math.cos(a) * 0.38, FLOOR + 2.75, Math.sin(a) * 0.38], 0.075, 6), iron));
      }
      add(new THREE.TorusGeometry(0.62, 0.05, 4, 14).rotateX(Math.PI / 2), iron, [x, FLOOR + 1.05, 0]);
      add(bowlGeo, iron, [x, FLOOR + 2.65, 0]);
      add(coalGeo, coalGlow, [x, FLOOR + 2.94, 0], 0, [1, 0.28, 1]);
      flames.push({ pos: new THREE.Vector3(x, FLOOR + 3.0, 0), w: 1.6, h: 2.7, color: cyan, seed: R() * 10 });
    }

    // Ruined column with fallen drums.
    const ruin = new THREE.Group();
    ruin.position.set(19.5, FLOOR, 16.5);
    add(boxUp(3.3, 1.2, 3.3), darkStone, [0, 0, 0], 0.3, undefined, ruin);
    add(cyl(1.1, 1.1, 4.2, 8), wallMat, [0, 1.2, 0], 0.2, undefined, ruin);
    add(new THREE.ConeGeometry(1.1, 1.6, 5).translate(0, 0.8, 0), wallMat, [0.1, 5.4, 0], 0.7, [1, 1, 0.8], ruin);
    statics.add(ruin);
    for (const [x, z, ry, rz] of [[23.2, 12.4, 0.5, 0], [15.8, 21.4, 2.1, 0], [24.4, 17.8, 1.2, 0.28]] as const) {
      const d = mesh(new THREE.CylinderGeometry(1.1, 1.1, 2.0, 8), wallMat, [x, FLOOR + 1.05 + (rz ? 0.25 : 0), z], ry);
      d.rotation.z = Math.PI / 2 + rz;
      statics.add(d);
    }

    const merged = mergeStatic(statics, { receiveShadow: true });
    merged.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && (m.material === wallMat || m.material === gateMat || m.material === darkStone)) boxUV(m.geometry);
    });
    root.add(merged);

    // Soft violet light halos on the piers behind each sconce (one merged additive mesh).
    const haloTex = radialGlow(128, 2.0);
    const haloGeos = haloSpots.map(({ p, ry }) => new THREE.PlaneGeometry(4.2, 5.2).rotateY(ry).translate(p.x, p.y, p.z));
    const halos = new THREE.Mesh(mergeGeometries(haloGeos), new THREE.MeshBasicMaterial({
      map: haloTex, color: new THREE.Color('#7a55ff').multiplyScalar(1.0), transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false, toneMapped: false,
    }));
    haloGeos.forEach((g) => g.dispose());
    halos.name = 'sconce-halos';
    root.add(halos);
    // Faint light seeping up from the back of each alcove, so the arcade reads in silhouette.
    const seepTex = hazeGradient(64, 128);
    const seepGeos = alcoveSpots.map(({ p, ry }) => new THREE.PlaneGeometry(8.6, 12.8).rotateY(ry).translate(p.x, p.y, p.z));
    const seepCols: number[] = [];
    alcoveSpots.forEach(({ k }) => {
      const c = new THREE.Color(k % 2 ? '#5a3dff' : '#2f5cff').multiplyScalar(0.55);
      for (let i = 0; i < 4; i++) seepCols.push(c.r, c.g, c.b);
    });
    const seepGeo = mergeGeometries(seepGeos);
    seepGeo.setAttribute('color', new THREE.Float32BufferAttribute(seepCols, 3));
    seepGeos.forEach((g) => g.dispose());
    const seep = new THREE.Mesh(seepGeo, new THREE.MeshBasicMaterial({
      map: seepTex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    seep.name = 'alcove-glow';
    root.add(seep);

    // ------------------------------------------------------------ portal surface
    const portalMat = portalMaterial({ halfW: PORTAL_HW, rectH: PORTAL_RH });
    const portal = new THREE.Mesh(new THREE.ShapeGeometry(archShape(PORTAL_HW, PORTAL_RH), 32), portalMat);
    portal.position.set(0, GB, GZ + 0.25);
    portal.renderOrder = 5;
    portal.name = 'portal';
    root.add(portal);

    // Light spill: floor pool + vertical haze in front of the gate.
    const glowTex = radialGlow(256, 1.8);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(30, 26).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
      map: glowTex, color: new THREE.Color('#2a62ff').multiplyScalar(0.55), transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false, toneMapped: false, fog: false,
    }));
    pool.position.set(0, FLOOR + 0.03, GZ + 11);
    pool.renderOrder = 2;
    root.add(pool);
    const hazeTex = hazeGradient();
    const haze = new THREE.Mesh(new THREE.PlaneGeometry(19, 11), new THREE.MeshBasicMaterial({
      map: hazeTex, color: new THREE.Color('#3a6cff').multiplyScalar(0.35), transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide,
    }));
    haze.position.set(0, GB + 5.5, GZ + 3.4);
    haze.renderOrder = 3;
    root.add(haze);

    // ------------------------------------------------------------------- chains
    const linkGeo = new THREE.TorusGeometry(0.16, 0.045, 4, 7);
    const linkXf: { p: THREE.Vector3; q: THREE.Quaternion; s: number }[] = [];
    const Y = new THREE.Vector3(0, 1, 0);
    const chainAlong = (pts: THREE.Vector3[], spacing = 0.4, scale = 1) => {
      let carry = 0, idx = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const seg = a.distanceTo(b);
        const dir = new THREE.Vector3().subVectors(b, a).normalize();
        let t = carry;
        while (t < seg) {
          const p = a.clone().addScaledVector(dir, t);
          const qa = new THREE.Quaternion().setFromUnitVectors(Y, dir);
          const qt = new THREE.Quaternion().setFromAxisAngle(Y, (idx++ % 2) * Math.PI / 2);
          linkXf.push({ p, q: qa.multiply(qt), s: scale });
          t += spacing * scale;
        }
        carry = t - seg;
      }
    };
    const catenary = (a: THREE.Vector3, b: THREE.Vector3, sag: number) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 40; i++) {
        const s = i / 40;
        pts.push(new THREE.Vector3().lerpVectors(a, b, s).add(new THREE.Vector3(0, -sag * Math.pow(Math.sin(Math.PI * s), 1.15), 0)));
      }
      return pts;
    };
    // Heavy chains draped from each great pillar to the two neighbouring wall piers
    // (all outside the camera's reach).
    innerPillars.forEach((pp, i) => {
      const a0 = Math.PI / 4 + (i * Math.PI) / 2;
      for (const da of [-Math.PI / 6, Math.PI / 6]) {
        const ap = a0 + da;
        const wall = new THREE.Vector3(Math.cos(ap) * (PIER_R - 1.7), FLOOR + 15.2, Math.sin(ap) * (PIER_R - 1.7));
        const start = pp.clone().setY(FLOOR + 16.6);
        start.addScaledVector(new THREE.Vector3().subVectors(wall, start).setY(0).normalize(), 1.3);
        chainAlong(catenary(start, wall, 3.6), 0.42, 1.35);
      }
    });
    // Chains hanging from the vault ring into the gloom.
    const hangCount = Math.round(10 * Math.max(0.6, q.detail));
    const hangAngles: number[] = [];
    for (let i = 0; i < hangCount; i++) {
      hangAngles.push(-Math.PI / 2 + 0.5 + (i / (hangCount - 1)) * (Math.PI * 2 - 1.0) + (R() - 0.5) * 0.12);
    }
    for (const a of hangAngles) {
      const r = CROWN_R;
      const len = 9 + R() * 7;
      const top = CROWN_Y;
      chainAlong([new THREE.Vector3(Math.cos(a) * r, top, Math.sin(a) * r), new THREE.Vector3(Math.cos(a) * r, top - len, Math.sin(a) * r)], 0.4, 1.0);
      linkXf.push({ p: new THREE.Vector3(Math.cos(a) * r, top - len - 0.35, Math.sin(a) * r), q: new THREE.Quaternion(), s: 2.4 });
    }
    const chains = new THREE.InstancedMesh(linkGeo, iron, linkXf.length);
    {
      const m4 = new THREE.Matrix4(), sv = new THREE.Vector3();
      linkXf.forEach((l, i) => {
        sv.set(l.s, l.s * 1.5, l.s);
        chains.setMatrixAt(i, m4.compose(l.p, l.q, sv));
      });
      chains.instanceMatrix.needsUpdate = true;
    }
    chains.name = 'chains';
    root.add(chains);

    // ------------------------------------------------------------------- rubble
    const rocks: { p: V3; r: V3; s: V3 }[] = [];
    const rock = (x: number, z: number, s: number) => {
      rocks.push({ p: [x, FLOOR + s * 0.3, z], r: [R() * 6, R() * 6, R() * 6], s: [s * (0.8 + R() * 0.5), s * (0.5 + R() * 0.3), s * (0.8 + R() * 0.5)] });
    };
    for (let k = 0; k < 12; k++) {
      const ph = -Math.PI / 2 + (k * Math.PI) / 6 + Math.PI / 12;
      const pr = PIER_R - 2.6;
      const n = Math.round((3 + R() * 4) * Math.max(0.5, q.detail));
      for (let i = 0; i < n; i++) {
        const a = ph + (R() - 0.5) * 0.16, rr = pr - R() * 2.2;
        rock(Math.cos(a) * rr, Math.sin(a) * rr, 0.18 + R() * 0.5);
      }
    }
    const scatter = Math.round(70 * Math.max(0.5, q.detail));
    for (let i = 0; i < scatter; i++) {
      const a = R() * Math.PI * 2, rr = 10.5 + Math.pow(R(), 0.7) * 20;
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      if (Math.abs(x) < 12 && z < GZ + 7) continue; // keep the gate steps clear
      if (Math.abs(Math.abs(x) - brazierX) < 1.4 && Math.abs(z) < 1.4) continue;
      rock(x, z, 0.08 + Math.pow(R(), 2.5) * 0.45);
    }
    for (let i = 0; i < 16; i++) {
      const a = R() * Math.PI * 2, rr = 1.5 + R() * 3.5;
      rock(19.5 + Math.cos(a) * rr, 16.5 + Math.sin(a) * rr, 0.15 + R() * 0.55);
    }
    const rubble = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), rubbleMat, rocks.length);
    {
      const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), e = new THREE.Euler();
      rocks.forEach((t, i) => {
        qq.setFromEuler(e.set(...t.r));
        rubble.setMatrixAt(i, m4.compose(new THREE.Vector3(...t.p), qq, new THREE.Vector3(...t.s)));
      });
      rubble.instanceMatrix.needsUpdate = true;
    }
    rubble.receiveShadow = true;
    rubble.name = 'rubble';
    root.add(rubble);

    // ----------------------------------------------------------- floating runes
    const atlas = runeAtlas(128);
    const runeCols = [new THREE.Color('#59d8ff'), new THREE.Color('#8f74ff'), new THREE.Color('#4d84ff'), new THREE.Color('#a8f0ff')];
    const orbit: RuneSpec[] = [];
    const nOrbit = Math.round(18 * Math.max(0.6, q.detail));
    for (let i = 0; i < nOrbit; i++) {
      orbit.push({
        radius: 10.6 + R() * 3.8, angle: (i / nOrbit) * Math.PI * 2 + R() * 0.3, speed: (0.035 + R() * 0.05) * (i % 3 === 0 ? -1 : 1),
        y: 1.2 + R() * 5.5, bob: 0.2 + R() * 0.35, phase: R() * 6.28, size: 0.26 + R() * 0.18,
        glyph: Math.floor(R() * GLYPH_COUNT), color: runeCols[i % runeCols.length],
      });
    }
    const runes = runeBillboards(orbit, atlas.texture, atlas.cols, atlas.rows);
    root.add(runes);
    // A ring of glyphs circling the gate (orbit plane turned vertical).
    const gateRing: RuneSpec[] = [];
    for (let i = 0; i < 12; i++) {
      gateRing.push({
        radius: 8.2, angle: (i / 12) * Math.PI * 2, speed: 0.1, y: 0, bob: 0.08, phase: R() * 6.28, size: 0.42,
        glyph: i % GLYPH_COUNT, color: runeCols[i % 2 === 0 ? 0 : 3],
      });
    }
    const gateRunes = runeBillboards(gateRing, atlas.texture, atlas.cols, atlas.rows);
    gateRunes.position.set(0, GB + 8.6, GZ + 2.7);
    gateRunes.rotation.x = Math.PI / 2;
    (gateRunes.material as THREE.ShaderMaterial).uniforms.uIntensity.value = 2.0;
    root.add(gateRunes);

    // ------------------------------------------------------------------- flames
    const flameMesh = flameBillboards(flames);
    root.add(flameMesh);

    // ------------------------------------------------------------------ fog
    const portalPos = new THREE.Vector3(0, GB, GZ);
    const fogLayers: THREE.ShaderMaterial[] = [];
    const layerDefs: [number, number, string, string, [number, number]][] = [
      [FLOOR + 0.3, 0.6, '#1d1a48', '#3b2c86', [0.012, 0.007]],
      [FLOOR + 0.95, 0.42, '#1a2152', '#35308a', [-0.009, 0.011]],
      [FLOOR + 1.75, 0.26, '#221a4f', '#46339a', [0.006, -0.012]],
    ];
    layerDefs.forEach(([y, op, ca, cb, drift], i) => {
      const m = fogLayerMaterial({ colA: ca, colB: cb, glow: '#2a5cff', opacity: op, seed: i * 3.7, drift, portal: portalPos });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(84, 84).rotateX(-Math.PI / 2), m);
      p.position.y = y;
      p.renderOrder = 4 + i * 0.1;
      p.name = 'fog-layer';
      root.add(p);
      fogLayers.push(m);
    });

    // ------------------------------------------------------------------ lights
    const key = keyLight(q, '#d6e2ff', 2.7, [-4, 12, 7]);
    root.add(key, key.target);
    root.add(new THREE.HemisphereLight('#5b68c0', '#140f28', 0.9));
    // Portal spill: a wide spot from the gate mouth onto the floor & steps. (A point light here
    // leaves a hard mirror highlight on the glossy board, so it is aimed down and away from it.)
    const portalLight = new THREE.SpotLight('#4a7dff', 300, 46, 0.36, 0.7, 1.2);
    portalLight.position.set(0, GB + 9, GZ + 1.5);
    portalLight.target.position.set(0, FLOOR, GZ + 7);
    root.add(portalLight, portalLight.target);
    const brazierLights = [-1, 1].map((sx) => {
      const l = new THREE.PointLight('#4fb2ff', 24, 22, 1.5);
      l.position.set(sx * brazierX, FLOOR + 4.3, 0);
      root.add(l);
      return l;
    });

    // --------------------------------------------------------------- particles
    const ps = q.particleScale;
    const dust = new ParticleSystem({
      sprite: 'dot', colors: ['#8fb4ff', '#b49bff', '#cfe0ff'], size: [0.03, 0.065], additive: true, opacity: 0.45,
      count: Math.round(160 * ps), volume: { min: [-26, FLOOR, -26], max: [26, 14, 26] },
      velocity: [0.03, 0.025, 0.015], velocityJitter: 0.05, sway: 0.08, swayFreq: 0.35, twinkle: true,
    }, 'ambient');
    const runeMotes = new ParticleSystem({
      sprite: 'rune', colors: ['#59d8ff', '#8f74ff', '#a8f0ff'], size: [0.09, 0.17], additive: true, opacity: 0.6,
      count: Math.round(24 * ps), volume: { min: [-22, 1.8, -22], max: [22, 12, 22] },
      velocity: [0, 0.14, 0], velocityJitter: 0.05, spin: 0.35, sway: 0.12, swayFreq: 0.3, twinkle: true,
    }, 'ambient');
    const sparks = new ParticleSystem({
      sprite: 'spark', colors: ['#9feaff', '#5fa0ff', '#b39bff', '#ffffff'], size: [0.04, 0.1], additive: true,
      count: Math.round(90 * ps), volume: { min: [-PORTAL_HW, GB + 0.3, GZ + 0.6], max: [PORTAL_HW, GB + 12.5, GZ + 5] },
      velocity: [0, 0.12, -0.5], velocityJitter: 0.15, sway: 0.2, swayFreq: 1.2, twinkle: true,
    }, 'ambient');
    const embers = [-1, 1].map((sx) => new ParticleSystem({
      sprite: 'ember', colors: ['#6fd0ff', '#3a8bff', '#bfefff'], size: [0.04, 0.09], additive: true,
      count: Math.round(40 * ps), volume: { min: [sx * brazierX - 0.5, FLOOR + 3.2, -0.5], max: [sx * brazierX + 0.5, FLOOR + 8.5, 0.5] },
      velocity: [0, 1.0, 0], velocityJitter: 0.25, sway: 0.3, swayFreq: 2,
    }, 'ambient'));
    const systems = [dust, runeMotes, sparks, ...embers];
    for (const s of systems) root.add(s.points);

    // ------------------------------------------------------------- environment
    const environment = buildEnvironment(ctx.pmrem,
      { top: '#07071a', horizon: '#1d1a48', bottom: '#06050d', softness: 0.5 },
      [
        { color: '#4d8dff', intensity: 3, position: [0, 5, -18], size: [10, 14] },
        { color: '#dfe8ff', intensity: 4, position: [-5, 14, 8], size: [6, 4] },
        { color: '#7a5cff', intensity: 2.2, position: [15, 4, 3], size: [4, 7] },
        { color: '#5fc8ff', intensity: 2.2, position: [-14, 2.5, 0], size: [3, 3] },
        { color: '#5fc8ff', intensity: 2.2, position: [14, 2.5, -3], size: [3, 3] },
        { color: '#9fb4ff', intensity: 1.2, position: [0, 6, 16], size: [10, 4] },
      ]);

    return baseInstance({
      root, environment,
      background: new THREE.Color('#05040c'),
      fog: new THREE.FogExp2('#0d0b22', 0.017),
      keyLight: key,
      update(dt, time) {
        for (const s of systems) s.update(dt, time);
        portalMat.uniforms.uTime.value = time;
        portalMat.uniforms.uIntensity.value = 1 + Math.sin(time * 1.3) * 0.06 + Math.sin(time * 0.37) * 0.05;
        for (const m of fogLayers) m.uniforms.uTime.value = time;
        (runes.material as THREE.ShaderMaterial).uniforms.uTime.value = time;
        (gateRunes.material as THREE.ShaderMaterial).uniforms.uTime.value = time;
        (flameMesh.material as THREE.ShaderMaterial).uniforms.uTime.value = time;
        const pulse = 0.5 + 0.5 * Math.sin(time * 1.1);
        daisTopMat.emissiveIntensity = 0.55 + pulse * 0.35;
        floorMat.emissiveIntensity = 0.75 + 0.25 * Math.sin(time * 0.7 + 1);
        bandMat.color.setRGB(0.12, 0.62, 1).multiplyScalar(1.8 + pulse * 0.9);
        stripMat.color.setRGB(0.1, 0.55, 1).multiplyScalar(1.2 + (0.5 + 0.5 * Math.sin(time * 1.1 + 1.5)) * 0.8);
        portalLight.intensity = 300 * (1 + Math.sin(time * 1.3) * 0.08);
        brazierLights.forEach((l, i) => {
          const f = 0.82 + Math.sin(time * 9.7 + i * 2) * 0.07 + Math.sin(time * 21.3 + i) * 0.05 + Math.sin(time * 4.1 + i * 3) * 0.08;
          l.intensity = 24 * f;
        });
      },
      onDispose() { for (const s of systems) s.dispose(); },
    });
  },
};
