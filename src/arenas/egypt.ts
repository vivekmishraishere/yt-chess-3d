// Egypt — a sandstone dais on the Giza plateau: hazy afternoon sun, pyramids, the Great Sphinx, obelisks,
// ruined papyrus colonnades, a palm oasis and drifting sand.
import * as THREE from 'three';
import type { ArenaDef } from './types';
import { baseInstance, buildEnvironment, keyLight, lathe, mat, rng, skyDome } from './kit';
import { ParticleSystem } from '../fx/Particles';
import { ClothStrips, GeoBuilder, makeCanvas, texFrom, type Vec3 } from './egypt-royal-shared';
import {
  barkTexture, brokenColumnGeo, reliefTexture, columnPaintTexture, duneMesh, frondTexture, hieroglyphTextures, makeTerrain,
  obelisk, palmCrownGeo, palmTrunkGeo, papyrusColumnGeo, sphinx, tierPyramid,
} from './egypt-landmarks';

const G = -1.6; // desert floor / plaza level
const SUN = new THREE.Vector3(0.72, 0.5, -0.48).normalize();

export const egypt: ArenaDef = {
  id: 'egypt',
  name: 'Egypt',
  tagline: 'Sun-baked sandstone beneath the pyramids of Giza.',
  exposure: 0.8,
  bloom: { strength: 0.22, radius: 0.5, threshold: 1.15 },
  vignette: 0.42,
  heatHaze: true,
  ui: {
    accent: '#e8b84c', accent2: '#2a52b0', panel: 'rgba(30,22,12,0.78)', panelBorder: 'rgba(232,184,76,0.42)',
    text: '#fbf0d8', muted: '#d9c39a', font: '"Inter", system-ui, sans-serif', titleFont: '"Cinzel Decorative", "Cinzel", Georgia, serif',
    backdrop: 'linear-gradient(180deg, #7fa6cf 0%, #e9cf9d 48%, #c99550 72%, #6b4420 100%)',
  },
  board: {
    light: { style: 'marble', color: '#efe2c4', color2: '#cdb487', scale: 0.9 },
    dark: { style: 'marble', color: '#8a3818', color2: '#4e1b08', scale: 0.9 },
    frame: { style: 'marble', color: '#1b3a8e', color2: '#d8b04e', scale: 0.8 },
    frameRoughness: 0.3,
    frameMetalness: 0.05,
    inlay: '#e8bb4f',
    roughness: 0.55,
    clearcoat: 0.08,
    coord: 'rgba(246,214,130,0.95)',
    marker: '#2fd8c8',
    lastMove: '#f2c14e',
  },
  captureFx: {
    sprite: 'dot', colors: ['#c99a58', '#a8783e', '#e6c88e', '#8a6232'], size: [0.05, 0.13],
    burstCount: 160, speed: 3.8, gravity: -6.5, drag: 1.5, life: [1.0, 2.1], upward: 0.75, spin: 2, sway: 0.35, swayFreq: 1.4,
  },
  build(ctx) {
    const q = ctx.quality;
    const root = new THREE.Group();
    root.name = 'arena-egypt';
    const R = rng(1977);
    const disposables: { dispose(): void }[] = [];

    // ---------------------------------------------------------------- materials
    const sandstone = mat('#000', { pattern: { style: 'sand', color: '#dfc08a', color2: '#b8935e', scale: 0.5 }, tile: 5, roughness: 0.88 });
    const paleStone = mat('#000', { pattern: { style: 'marble', color: '#eedfbd', color2: '#cdb48a', scale: 0.5 }, tile: 5, roughness: 0.7 });
    const pavers = mat('#000', { pattern: { style: 'tile', color: '#d6b680', color2: '#b08f60', scale: 0.5 }, tile: 8, roughness: 0.9 });
    const pyrStone = mat('#000', { pattern: { style: 'sand', color: '#dfbd88', color2: '#a98654', scale: 1 }, tile: 9, roughness: 0.95 });
    const casing = mat('#000', { pattern: { style: 'stone', color: '#f3ead6', color2: '#d8c8a6', scale: 2 }, tile: 7, roughness: 0.6 });
    const sphinxStone = mat('#000', { pattern: { style: 'sand', color: '#d8b37e', color2: '#a98250', scale: 0.7 }, tile: 4, roughness: 0.9 });
    const shade = mat('#5e432a', { roughness: 0.95 });
    const gold = mat('#f0c25c', { metalness: 1, roughness: 0.38 });
    const lapis = mat('#000', { pattern: { style: 'marble', color: '#1d3c94', color2: '#d8b04e', scale: 1 }, tile: 2, roughness: 0.3 });
    const glyph = hieroglyphTextures();
    const granite = new THREE.MeshStandardMaterial({ map: glyph.map, bumpMap: glyph.bump, bumpScale: 2.5, roughness: 0.62 });
    const colPaint = columnPaintTexture();
    const columnMat = new THREE.MeshStandardMaterial({ map: colPaint, roughness: 0.88 });
    const bark = barkTexture();
    const trunkMat = new THREE.MeshStandardMaterial({ map: bark, roughness: 0.95 });
    const frond = frondTexture();
    const frondMat = new THREE.MeshStandardMaterial({ map: frond, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75, color: '#e8f0c8' });
    const sand = mat('#000', { pattern: { style: 'sand', color: '#e4bb7e', color2: '#c4935a', scale: 0.55 }, tile: 9, roughness: 0.97 });
    sand.vertexColors = true;
    sand.bumpScale = 1.2;
    const water = new THREE.MeshStandardMaterial({ color: '#1f6a70', roughness: 0.06, metalness: 0.35, envMapIntensity: 1.3 });
    const terracotta = mat('#a65a33', { roughness: 0.8 });
    const gateDark = mat('#2a1d12', { roughness: 1 });
    const relief = reliefTexture();
    const reliefMat = new THREE.MeshStandardMaterial({ map: relief, roughness: 0.9 });
    disposables.push(glyph.map, glyph.bump, colPaint, bark, frond, relief);

    const b = new GeoBuilder();

    // ------------------------------------------------------------------- terrain
    const KHUFU: Vec3 = [58, 0, -225], KHAFRE: Vec3 = [-22, 0, -262], MENKAURE: Vec3 = [-100, 0, -286];
    const POOL = { x: 27, z: 25 };
    const terrain = makeTerrain(G, [
      { x: KHUFU[0], z: KHUFU[2], r: 85, h: G - 0.4 },
      { x: KHAFRE[0], z: KHAFRE[2], r: 80, h: G + 5 },
      { x: MENKAURE[0], z: MENKAURE[2], r: 45, h: G + 2 },
      { x: -42, z: -62, r: 34, h: G - 0.2 }, // sphinx enclosure
      { x: POOL.x, z: POOL.z, r: 15 },
      { x: 0, z: 64, r: 30 }, // pylon
      { x: -150, z: -30, r: 34, h: G + 1 }, // step pyramid
    ]);
    const dunes = duneMesh(terrain, sand, 330, Math.round(96 * Math.max(0.7, q.detail)));
    root.add(dunes);

    // --------------------------------------------------------------- dais & plaza
    // Three sandstone steps up to the board; lapis & gold band on the top course.
    b.add(new THREE.BoxGeometry(40, 0.3, 40), pavers, [0, G - 0.15, 0], [0, 0, 0], [1, 1, 1], 1);
    b.add(new THREE.BoxGeometry(16, 0.42, 16), sandstone, [0, G + 0.21, 0]);
    b.add(new THREE.BoxGeometry(13.6, 0.4, 13.6), sandstone, [0, -0.98, 0]);
    b.add(new THREE.BoxGeometry(11.4, 0.4, 11.4), paleStone, [0, -0.59, 0]);
    b.add(new THREE.BoxGeometry(11.5, 0.12, 11.5), lapis, [0, -0.66, 0]);
    for (const y of [-0.595, -0.725]) b.add(new THREE.BoxGeometry(11.52, 0.025, 11.52), gold, [0, y, 0]);
    // Inlaid gold border on the dais top around the board (top stays below the board base).
    for (const [x, z, w, d] of [[0, 5.35, 10.7, 0.12], [0, -5.35, 10.7, 0.12], [5.35, 0, 0.12, 10.7], [-5.35, 0, 0.12, 10.7]]) {
      b.add(new THREE.BoxGeometry(w, 0.02, d), gold, [x, -0.392, z]);
    }
    // NOTE on layout: the orbit camera sweeps a shell of radius 7.5–22 above ~12° elevation, so everything
    // tall stands beyond radius ~23; inside that only low pieces (dais, stumps, guardians, blocks).
    // Guardian sphinxes on low plinths, facing the board along the White/Black axis.
    for (const [x, z, r] of [[-5.8, 11.6, Math.PI / 2], [5.8, 11.6, Math.PI / 2], [-5.8, -11.6, -Math.PI / 2], [5.8, -11.6, -Math.PI / 2]] as const) {
      b.add(new THREE.BoxGeometry(5.0, 0.55, 2.2), paleStone, [x, G + 0.27, z], [0, r, 0]);
      b.add(new THREE.BoxGeometry(5.2, 0.08, 2.4), lapis, [x, G + 0.5, z], [0, r, 0]);
      sphinx(b, sphinxStone, shade, [x, G + 0.54, z], r, 0.2, false);
    }

    // ------------------------------------------------------------------ obelisks
    // Two pairs on the main axis: one framing the pyramids (behind Black), one framing the pylon (behind White).
    for (const [x, z] of [[-8.6, -22.4], [8.6, -22.4], [-8.6, 22.4], [8.6, 22.4]]) {
      obelisk(b, granite, gold, sandstone, [x, G, z], 11.5, 1.15);
    }

    // ------------------------------------------------------- papyrus colonnades
    const colSeg = Math.max(9, Math.round(q.latheSegments * 0.45));
    const colGeo = papyrusColumnGeo(colSeg);
    const rows: { x: number; zs: number[]; intact: boolean[] }[] = [
      { x: -25, zs: [-15, -9, -3, 3, 9, 15], intact: [true, true, false, true, true, false] },
      { x: -30.5, zs: [-15, -9, -3, 3, 9, 15], intact: [true, false, true, true, false, true] },
      { x: 25, zs: [-18, -12, -6], intact: [true, true, false] },
      { x: 30.5, zs: [-18, -12, -6], intact: [true, false, true] },
    ];
    for (const row of rows) {
      row.zs.forEach((z, i) => {
        if (row.intact[i]) b.add(colGeo.clone(), columnMat, [row.x, G, z], [0, R() * 6, 0], [1, 1, 1], 'keep');
        else {
          const h = 1.2 + R() * 3.2;
          b.add(brokenColumnGeo(colSeg, h), sandstone, [row.x, G, z], [0, R() * 6, 0], [1, 1, 1], 1);
          // Fallen drums nearby.
          const a = R() * Math.PI * 2;
          b.add(new THREE.CylinderGeometry(0.63, 0.63, 1.3, colSeg), sandstone,
            [row.x + Math.cos(a) * 2.2, G + 0.5, z + Math.sin(a) * 2.2], [Math.PI / 2, a, 0.15], [1, 1, 1], 1);
        }
      });
      // Architraves across consecutive intact columns.
      for (let i = 0; i + 1 < row.zs.length; i++) {
        if (row.intact[i] && row.intact[i + 1]) {
          const z = (row.zs[i] + row.zs[i + 1]) / 2;
          b.add(new THREE.BoxGeometry(1.7, 0.9, Math.abs(row.zs[i + 1] - row.zs[i]) + 1.7), sandstone, [row.x, G + 7.85, z]);
          b.add(new THREE.BoxGeometry(2.0, 0.35, Math.abs(row.zs[i + 1] - row.zs[i]) + 2.0), sandstone, [row.x, G + 8.45, z]);
        }
      }
    }
    // Lintels bridging the paired rows.
    b.add(new THREE.BoxGeometry(7.2, 0.9, 1.7), sandstone, [-27.75, G + 7.85, -15]);
    b.add(new THREE.BoxGeometry(7.2, 0.9, 1.7), sandstone, [27.75, G + 7.85, -18]);
    // Low broken stumps and drums in the near ring (kept under the camera's orbit).
    for (const [x, z, h] of [[-15.5, -9, 2.2], [-17, 5, 1.3], [15.5, -9.5, 1.7], [17.5, 6, 2.6], [-12, 16, 1.0], [13, -16.5, 1.4]]) {
      b.add(brokenColumnGeo(colSeg, h), sandstone, [x, G, z], [0, R() * 6, 0], [1, 1, 1], 1);
      const a = R() * Math.PI * 2;
      b.add(new THREE.CylinderGeometry(0.63, 0.63, 1.3, colSeg), sandstone,
        [x + Math.cos(a) * 2.0, G + 0.5, z + Math.sin(a) * 2.0], [Math.PI / 2, a, 0.1], [1, 1, 1], 1);
    }
    colGeo.dispose();
    // Scattered blocks.
    for (let i = 0; i < 9; i++) {
      const a = R() * Math.PI * 2, r = 13 + R() * 14;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.hypot(x - POOL.x, z - POOL.z) < 10) continue;
      const s = 0.6 + R() * 0.9;
      b.add(new THREE.BoxGeometry(1.6 * s, 0.9 * s, 1.1 * s), sandstone, [x, terrain.height(x, z) + 0.3 * s, z], [R() * 0.2, R() * 3, R() * 0.15]);
    }
    // Amphorae near the colonnade.
    const jar = () => lathe([[0, 0], [0.12, 0], [0.32, 0.25], [0.42, 0.6], [0.36, 0.95], [0.16, 1.15], [0.13, 1.35], [0.18, 1.42], [0, 1.42]], 12);
    for (const [x, z, s] of [[-12.6, -10.5, 1], [-13.4, -11.2, 0.8], [-12.2, -12, 0.9], [13.2, -13.6, 1], [12.4, -14.4, 0.75]]) {
      b.add(jar(), terracotta, [x, G, z], [0, R() * 3, R() * 0.1], [s, s, s], 'keep');
    }

    // ------------------------------------------------------------------- pyramids
    const tiers = Math.round(30 * Math.max(0.6, q.detail));
    tierPyramid(b, pyrStone, casing, [KHUFU[0], G - 0.6, KHUFU[2]], 92, 60, tiers, 0.06, R, 0.87);
    tierPyramid(b, pyrStone, null, [KHAFRE[0], G + 4.7, KHAFRE[2]], 86, 56, tiers, 0.06, R);
    tierPyramid(b, pyrStone, null, [MENKAURE[0], G + 1.7, MENKAURE[2]], 44, 28, Math.round(tiers * 0.7), 0.06, R);
    for (let i = 0; i < 3; i++) tierPyramid(b, pyrStone, null, [138, G - 0.4, -190 - i * 22], 17, 11, 8, 0, R);
    // Djoser's step pyramid on the far western horizon.
    b.at([-150, G + 0.6, -30], 0.3);
    for (let i = 0; i < 6; i++) b.add(new THREE.BoxGeometry(46 - i * 6.6, 4.2, 38 - i * 5.6), pyrStone, [0, i * 4 + 2.1, 0], [0, 0, 0], [1, 1, 1], 0.25);
    b.at();

    // -------------------------------------------------------------------- sphinx
    sphinx(b, sphinxStone, shade, [-42, G - 0.2, -62], -0.35, 1.9, true);

    // --------------------------------------------------------------------- pylon
    // Temple gateway behind White's side (seen from Black's view): battered towers, cavetto cornice, gate.
    b.at([0, G, 64], Math.PI);
    for (const s of [-1, 1]) {
      const tower = new THREE.CylinderGeometry(7.2 * Math.SQRT1_2, 9 * Math.SQRT1_2, 19, 4, 1).rotateY(Math.PI / 4).scale(1.55, 1, 0.5);
      b.add(tower, sandstone, [s * 10.5, 9.5, 0], [0, 0, 0], [1, 1, 1], 0.3);
      b.add(new THREE.BoxGeometry(16.6, 0.9, 6.0), paleStone, [s * 10.5, 19.3, 0], [0, 0, 0], [1, 1, 1], 0.3);
      b.add(new THREE.BoxGeometry(16.0, 0.5, 5.6), sandstone, [s * 10.5, 18.75, 0], [0, 0, 0], [1, 1, 1], 0.3);
      // Recessed flag-pole niches with poles.
      for (const k of [-1, 1]) {
        b.add(new THREE.CylinderGeometry(0.18, 0.24, 26, 6).translate(0, 13, 0), gold, [s * 10.5 + k * 3.2, 0, -5.4], [0, 0, 0], [1, 1, 1], 0.3);
      }
    }
    // Sunk-relief panels on the board-facing side of each tower (follow the battered face).
    for (const s of [-1, 1]) {
      const hw = (y: number) => 6.98 - 1.4 * (y / 19), dz = (y: number) => 2.25 - 0.45 * (y / 19) + 0.04;
      const y0 = 0.3, y1 = 18.4;
      const quad = new THREE.BufferGeometry();
      quad.setAttribute('position', new THREE.Float32BufferAttribute([
        s * 10.5 - hw(y0), y0, dz(y0), s * 10.5 + hw(y0), y0, dz(y0), s * 10.5 + hw(y1), y1, dz(y1),
        s * 10.5 - hw(y0), y0, dz(y0), s * 10.5 + hw(y1), y1, dz(y1), s * 10.5 - hw(y1), y1, dz(y1)], 3));
      const u0 = 0.5 - (hw(y0) / hw(y0)) * 0.5, u1 = 0.5 + 0.5, ut = (hw(y1) / hw(y0)) * 0.5;
      quad.setAttribute('uv', new THREE.Float32BufferAttribute([
        s > 0 ? u0 : u1, 0, s > 0 ? u1 : u0, 0, s > 0 ? 0.5 + ut : 0.5 - ut, 1,
        s > 0 ? u0 : u1, 0, s > 0 ? 0.5 + ut : 0.5 - ut, 1, s > 0 ? 0.5 - ut : 0.5 + ut, 1], 2));
      quad.computeVertexNormals();
      b.add(quad, reliefMat, [0, 0, 0], [0, 0, 0], [1, 1, 1], 'keep');
    }
    b.add(new THREE.BoxGeometry(5.6, 13, 5), sandstone, [0, 6.5, 0], [0, 0, 0], [1, 1, 1], 0.3);
    b.add(new THREE.BoxGeometry(6.6, 1.2, 5.6), paleStone, [0, 13.4, 0], [0, 0, 0], [1, 1, 1], 0.3);
    b.add(new THREE.BoxGeometry(3.2, 9, 5.2), gateDark, [0, 4.5, 0], [0, 0, 0], [1, 1, 1], 0.3);
    b.add(new THREE.CircleGeometry(1.4, 16).scale(2.2, 0.8, 1), gold, [0, 11.5, -2.55], [0, Math.PI, 0], [1, 1, 1], 0.3);
    b.at();

    // ---------------------------------------------------------------------- oasis
    b.add(new THREE.CircleGeometry(7.2, 40).rotateX(-Math.PI / 2), water, [POOL.x, G - 0.08, POOL.z], [0, 0, 0], [1, 1, 1], 0.2);
    b.add(new THREE.TorusGeometry(7.4, 0.35, 6, 40).rotateX(Math.PI / 2).scale(1, 0.6, 1), paleStone, [POOL.x, G - 0.05, POOL.z], [0, 0, 0], [1, 1, 1], 1);

    const statics = b.build('egypt-statics', { receiveShadow: true });
    root.add(statics);

    // ---------------------------------------------------------------- pennants
    const flagCanvas = makeCanvas(64, 32);
    {
      const g = flagCanvas[1];
      const cols = ['#b3262a', '#e9e2cf', '#1f4fa8', '#e2b54a'];
      cols.forEach((c, i) => { g.fillStyle = c; g.fillRect(i * 16, 0, 16, 32); });
    }
    const flagTex = texFrom(flagCanvas[0], true);
    flagTex.wrapS = flagTex.wrapT = THREE.ClampToEdgeWrapping;
    disposables.push(flagTex);
    const flagMat = new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.85 });
    const strips: ConstructorParameters<typeof ClothStrips>[0] = [];
    let fi = 0;
    for (const s of [-1, 1]) for (const k of [-1, 1]) {
      const x = -(s * 10.5 + k * 3.2); // pylon is rotated by PI
      const ci = fi % 4;
      strips.push({ origin: [x, G + 24.6, 64 + 5.4], across: [0, 1, 0], along: [-0.95, 0, 0.3], width: 1.1, length: 5.5,
        uv: [ci / 4 + 0.02, 0, (ci + 1) / 4 - 0.02, 1], phase: fi * 1.3, amp: 0.35 });
      fi++;
    }
    const pennants = new ClothStrips(strips, flagMat, 1, 8);
    root.add(pennants.mesh);

    // --------------------------------------------------------------------- palms
    const palmSpots: { x: number; z: number }[] = [];
    const ring = (cx: number, cz: number, n: number, r0: number, r1: number) => {
      for (let i = 0; i < n; i++) { const a = R() * Math.PI * 2, r = r0 + R() * (r1 - r0); palmSpots.push({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r }); }
    };
    ring(POOL.x, POOL.z, 9, 8.5, 13);
    ring(-32, 8, 6, 2, 12);
    ring(-14, 30, 4, 1, 6);
    ring(18, 54, 3, 0, 5); ring(-18, 54, 3, 0, 5);
    ring(56, -28, 4, 0, 8);
    ring(-46, -42, 3, 0, 6);
    const nPalms = Math.round(palmSpots.length * Math.max(0.55, q.detail));
    const trunkGeo = palmTrunkGeo();
    const crownGeo = palmCrownGeo(R);
    const trunkT: { p: Vec3; r?: Vec3; s?: Vec3 }[] = [];
    const crownBase: { p: THREE.Vector3; rot: number; s: number; phase: number }[] = [];
    for (let i = 0; i < nPalms; i++) {
      const { x, z } = palmSpots[i];
      if (Math.hypot(x, z) < 26.5) continue; // crowns (~3 wide) must stay outside the orbit shell
      const y = terrain.height(x, z) - 0.1;
      const h = 6.5 + R() * 5;
      const sx = 0.85 + R() * 0.4;
      const rot = R() * Math.PI * 2;
      trunkT.push({ p: [x, y, z], r: [0, rot, 0], s: [sx, h, sx] });
      const top = new THREE.Vector3(0.11 * sx, h, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), rot).add(new THREE.Vector3(x, y, z));
      crownBase.push({ p: top, rot: R() * Math.PI * 2, s: 0.95 + R() * 0.45, phase: R() * 6 });
    }
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, trunkT.length);
    const crowns = new THREE.InstancedMesh(crownGeo, frondMat, crownBase.length);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), P = new THREE.Vector3();
    trunkT.forEach((t, i) => { M.compose(P.set(...t.p), Q.setFromEuler(E.set(...t.r!)), S.set(...t.s!)); trunks.setMatrixAt(i, M); });
    const placeCrowns = (time: number) => {
      crownBase.forEach((c, i) => {
        const sway = Math.sin(time * 0.9 + c.phase) * 0.05;
        M.compose(c.p, Q.setFromEuler(E.set(sway, c.rot + sway * 0.6, sway * 0.7)), S.set(c.s, c.s, c.s));
        crowns.setMatrixAt(i, M);
      });
      crowns.instanceMatrix.needsUpdate = true;
    };
    placeCrowns(0);
    trunks.instanceMatrix.needsUpdate = true;
    trunks.computeBoundingSphere(); crowns.computeBoundingSphere();
    trunks.frustumCulled = crowns.frustumCulled = false;
    root.add(trunks, crowns);

    // ------------------------------------------------------------------- sky & light
    const skyOpts = {
      top: '#5288c8', horizon: '#f0d8aa', bottom: '#e6c896', sunDir: SUN, sunColor: '#fff2d2', sunSize: 0.018, sunGlow: 1.0, softness: 0.5,
    };
    root.add(skyDome(skyOpts));
    // Faint haze band hugging the horizon (sells heat & distance).
    const hazeC = makeCanvas(4, 128);
    {
      const g = hazeC[1];
      const gr = g.createLinearGradient(0, 0, 0, 128);
      gr.addColorStop(0, 'rgba(255,240,215,0)'); gr.addColorStop(0.55, 'rgba(250,228,190,0.32)'); gr.addColorStop(1, 'rgba(240,215,170,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
    }
    const hazeTex = texFrom(hazeC[0], true);
    disposables.push(hazeTex);
    const haze = new THREE.Mesh(new THREE.CylinderGeometry(385, 385, 70, 48, 1, true).translate(0, 10, 0),
      new THREE.MeshBasicMaterial({ map: hazeTex, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false, color: '#ffffff' }));
    haze.renderOrder = -5;
    root.add(haze);

    const key = keyLight(q, '#fff0d4', 2.9, [SUN.x * 10, SUN.y * 10, SUN.z * 10]);
    root.add(key, key.target);
    root.add(new THREE.HemisphereLight('#bcd5f2', '#b88a52', 0.58));
    const fill = new THREE.DirectionalLight('#ffd9a8', 0.45);
    fill.position.set(-8, 4, 10);
    root.add(fill);

    // ------------------------------------------------------------------ particles
    const sandDrift = new ParticleSystem({
      sprite: 'dot', colors: ['#d8b27a', '#e9cf9c', '#c49a62'], size: [0.022, 0.055], opacity: 0.8,
      count: Math.round(900 * q.particleScale), volume: { min: [-26, G, -26], max: [26, 1.2, 26] },
      velocity: [2.4, 0.02, 0.7], velocityJitter: 0.6, sway: 0.25, swayFreq: 1.7,
    }, 'ambient');
    const dust = new ParticleSystem({
      sprite: 'dot', colors: ['#f0d8aa', '#e2c08a'], size: [0.9, 2.2], opacity: 0.07,
      count: Math.round(70 * q.particleScale), volume: { min: [-40, G, -40], max: [40, 3, 40] },
      velocity: [1.3, 0.04, 0.4], velocityJitter: 0.3, sway: 0.2, swayFreq: 0.3,
    }, 'ambient');
    const motes = new ParticleSystem({
      sprite: 'dot', colors: ['#fff1cf', '#ffe2a6'], size: [0.03, 0.06], opacity: 0.45, additive: true, twinkle: true,
      count: Math.round(160 * q.particleScale), volume: { min: [-14, -0.5, -14], max: [14, 6, 14] },
      velocity: [0.35, 0.03, 0.1], velocityJitter: 0.15, sway: 0.1, swayFreq: 0.5,
    }, 'ambient');
    root.add(sandDrift.points, dust.points, motes.points);

    const environment = buildEnvironment(ctx.pmrem, { ...skyOpts, top: '#a7bcd2', sunGlow: 0.6 }, [
      { color: '#fff2d6', intensity: 7, position: [SUN.x * 30, SUN.y * 30, SUN.z * 30], size: [7, 7] },
      { color: '#e2b87c', intensity: 1.1, position: [0, -25, 0], size: [60, 60] },
      { color: '#f6deb0', intensity: 1.4, position: [-20, 4, 18], size: [16, 6] },
    ]);

    return baseInstance({
      root, environment,
      background: new THREE.Color('#ecd3a6'),
      fog: new THREE.Fog('#ecd3a8', 60, 470),
      keyLight: key,
      update(dt, time) {
        sandDrift.update(dt, time);
        dust.update(dt, time);
        motes.update(dt, time);
        pennants.update(time, 2.6, 2.4);
        placeCrowns(time);
      },
      onDispose() {
        sandDrift.dispose(); dust.dispose(); motes.dispose();
        for (const d of disposables) d.dispose();
      },
    });
  },
};
