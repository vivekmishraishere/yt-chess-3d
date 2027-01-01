// Japan — a temple garden at dusk: tatami pavilion, sakura, stone lanterns, koi pond, a torii standing in the
// lake and Mt Fuji silhouetted against an orange-to-indigo sky. Falling cherry petals.
import * as THREE from 'three';
import type { ArenaDef } from './types';
import {
  baseInstance, box, boxUp, buildEnvironment, cyl, glow, instanced, keyLight, mat, mergeStatic, mesh, rng, skyDome,
  type SkyOpts, type V3,
} from './kit';
import { ParticleSystem } from '../fx/Particles';
import { Simplex } from '../render/textures/noise';
import { cloudBank, cloudTexture, glitterTexture, planarUV, boxUV, ridgeRing } from './japan-india-common';
import {
  andon, archBridge, blossomGeometry, blossomTexture, cherryTree, pine, fuji, koiGeometry, pagoda, petalCarpetTexture, rakeRingTexture,
  shrineHall, stoneLantern, tatamiTexture, torii, wallSegment, type JapanMats, type TreeOut,
} from './japan-landmarks';

const G = -1.4; // garden ground level
const WATER = G - 0.12;
const PH = 7.2; // platform half-size

export const japan: ArenaDef = {
  id: 'japan',
  name: 'Japan',
  tagline: 'Sakura drift past the torii as the sun sinks behind Fuji.',
  exposure: 0.86,
  bloom: { strength: 0.36, radius: 0.55, threshold: 0.9 },
  vignette: 0.5,
  ui: {
    accent: '#e8452c', accent2: '#f4a7bd', panel: 'rgba(26,18,34,0.78)', panelBorder: 'rgba(232,69,44,0.42)',
    text: '#fbefe9', muted: '#d6b6bf', font: '"Inter", system-ui, sans-serif', titleFont: '"Noto Serif JP", "Hiragino Mincho ProN", serif',
    backdrop: 'linear-gradient(180deg, #1b1f4a 0%, #4a3468 38%, #c46a78 66%, #f39a62 82%, #2a1b26 100%)',
  },
  board: {
    light: { style: 'wood', color: '#f4ddb2', color2: '#d9b47e', scale: 1.0, seed: 3 },
    dark: { style: 'wood', color: '#4c100c', color2: '#1d0504', scale: 0.9, seed: 9 },
    frame: { style: 'wood', color: '#1e0a08', color2: '#0b0303', scale: 0.6 },
    frameRoughness: 0.38,
    inlay: '#d9b04f',
    roughness: 0.48,
    clearcoat: 0.2,
    coord: 'rgba(236,198,120,0.92)',
    marker: '#ff6e4a',
    lastMove: '#f6b443',
  },
  captureFx: {
    sprite: 'petal', colors: ['#ff9dbb', '#ffbfd0', '#f07aa0', '#ffe3ec', '#ff8fb1'], size: [0.1, 0.19],
    burstCount: 120, speed: 3.4, gravity: -1.5, drag: 2.2, life: [1.8, 3.0], upward: 0.9, spin: 5, sway: 0.55, swayFreq: 2.4,
  },
  build(ctx) {
    const q = ctx.quality;
    const root = new THREE.Group();
    root.name = 'arena-japan';
    const R = rng(1987);
    const noise = new Simplex(23);

    // ------------------------------------------------------------- sky & env
    const sunDir = new THREE.Vector3(0.2, 0.045, -1).normalize();
    const sky: SkyOpts = {
      top: '#161a44', horizon: '#f2905f', bottom: '#2a2034', sunDir, sunColor: '#ffb27a', sunSize: 0.012, sunGlow: 1.3, softness: 0.5,
    };
    root.add(skyDome(sky));
    const environment = buildEnvironment(ctx.pmrem, { ...sky, sunGlow: 0.8 }, [
      { color: '#ffae72', intensity: 5, position: [8, 3, -40], size: [18, 5] },
      { color: '#f08aa0', intensity: 1.6, position: [-30, 8, -20], size: [14, 6] },
      { color: '#7d86d8', intensity: 1.2, position: [10, 30, 20], size: [20, 10] },
      { color: '#ffcf96', intensity: 1.4, position: [0, 4, 30], size: [10, 3] },
    ]);

    // -------------------------------------------------------------- materials
    const m: JapanMats = {
      vermilion: mat('#c8361a', { roughness: 0.48, envMapIntensity: 0.9 }),
      lacquer: mat('#17100f', { roughness: 0.3 }),
      darkWood: mat('#3a2418', { roughness: 0.7 }),
      plaster: mat('#ece2cf', { roughness: 0.92 }),
      roofTile: mat('#3b3f4c', { roughness: 0.55, metalness: 0.25, flat: true }),
      stone: mat('#000', { pattern: { style: 'stone', color: '#9b968c', color2: '#5c5850', scale: 1.2 }, tile: 2.5, roughness: 0.9 }),
      gold: mat('#d8aa48', { metalness: 1, roughness: 0.28 }),
      bronze: mat('#a07d3c', { metalness: 1, roughness: 0.38 }),
      bark: mat('#2c1e1c', { roughness: 0.9 }),
    };
    const deckWood = mat('#000', { pattern: { style: 'wood', color: '#c99a62', color2: '#9a6a3c', scale: 0.8 }, tile: 3, roughness: 0.5 });
    const gravel = mat('#000', { pattern: { style: 'sand', color: '#c3bcae', color2: '#8f897d', scale: 1.4 }, tile: 3.5, roughness: 0.95 });
    const moss = mat('#000', { pattern: { style: 'stone', color: '#4d5a36', color2: '#2e3a22', scale: 0.5 }, tile: 8, roughness: 1 });
    const rockMat = mat('#5d5a57', { roughness: 0.85, flat: true });
    const water = mat('#232846', { roughness: 0.12, metalness: 0.55, envMapIntensity: 1.25 });
    const pondWater = mat('#0f2a2c', { roughness: 0.2, metalness: 0.2 });
    const pondFilm = new THREE.MeshStandardMaterial({ color: '#3a5f63', roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.42, depthWrite: false });
    const tatamiTex = tatamiTexture();
    const tatami = new THREE.MeshStandardMaterial({ map: tatamiTex, roughness: 0.82 });
    const lanternGlow = glow('#ffb565', 2.2);
    const paperGlow = glow('#ffd49a', 1.55);
    const rakeTex = rakeRingTexture();
    const rakeMat = new THREE.MeshStandardMaterial({ map: rakeTex, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 });
    const carpetTex = petalCarpetTexture();
    const carpetMat = new THREE.MeshStandardMaterial({ map: carpetTex, transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -3 });

    const statics = new THREE.Group();

    // ------------------------------------------------------- ground & water
    const shoreZ = (x: number) => -19.5 + noise.noise(x * 0.04, 3) * 3 - Math.max(0, Math.abs(x) - 30) * 0.15;
    const ground = new THREE.Shape();
    ground.moveTo(-340, -340);
    ground.lineTo(340, -340);
    for (let x = 340; x >= -340; x -= 6) ground.lineTo(x, -shoreZ(x));
    const groundGeo = planarUV(new THREE.ShapeGeometry(ground, 1).rotateX(-Math.PI / 2), 1);
    statics.add(mesh(groundGeo, moss, [0, G, 0]));
    // Lake (overlaps under the shore so there is never a gap).
    const lake = new THREE.Shape();
    lake.moveTo(-360, 360);
    for (let x = -360; x <= 360; x += 6) lake.lineTo(x, -(shoreZ(x) + 3));
    lake.lineTo(360, 360);
    const lakeMesh = mesh(new THREE.ShapeGeometry(lake, 1).rotateX(-Math.PI / 2), water, [0, WATER, 0]);
    lakeMesh.userData.keep = true;
    root.add(lakeMesh);
    // Raked gravel courtyard inside the walls.
    statics.add(mesh(planarUV(new THREE.PlaneGeometry(52, 42).rotateX(-Math.PI / 2), 1), gravel, [0, G + 0.02, 5]));
    // Shore rocks.
    const rocks: { p: V3; r: V3; s: V3 }[] = [];
    for (let x = -60; x <= 60; x += 1.6 + R() * 1.8) {
      const s = 0.4 + R() * 0.9;
      rocks.push({ p: [x, G - 0.1, shoreZ(x) + (R() - 0.5) * 1.2], r: [R() * 3, R() * 3, R() * 3], s: [s * 1.4, s * 0.6, s] });
    }

    // ------------------------------------------------------ tatami platform
    statics.add(mesh(boxUV(boxUp(PH * 2 + 0.6, 0.32, PH * 2 + 0.6), 1), m.stone, [0, G, 0]));
    statics.add(mesh(boxUp(PH * 2, -0.4 - G - 0.32, PH * 2), m.darkWood, [0, G + 0.32, 0]));
    // Hinoki deck border + tatami field (top at y = -0.38).
    const inner = PH - 0.95;
    for (let s = 0; s < 4; s++) {
      const a = (s * Math.PI) / 2;
      const g = boxUV(box(PH * 2, 0.04, PH - inner), 1);
      const b = mesh(g, deckWood, [Math.sin(a) * (inner + PH) / 2, -0.4, Math.cos(a) * (inner + PH) / 2], a);
      statics.add(b);
    }
    statics.add(mesh(new THREE.PlaneGeometry(inner * 2, inner * 2).rotateX(-Math.PI / 2), tatami, [0, -0.381, 0]));
    // Lacquered edge beam and stepping stones (kutsunugi-ishi) on each side.
    for (let s = 0; s < 4; s++) {
      const a = (s * Math.PI) / 2;
      statics.add(mesh(box(PH * 2 + 0.1, 0.16, 0.16), m.lacquer, [Math.sin(a) * (PH + 0.02), -0.5, Math.cos(a) * (PH + 0.02)], a));
      statics.add(mesh(boxUV(boxUp(2.8, 0.42, 1.1), 1), m.stone, [Math.sin(a) * (PH + 0.95), G, Math.cos(a) * (PH + 0.95)], a));
    }
    // Andon lamps on the four corners (radius ≈ 9.8).
    const glowStatics = new THREE.Group();
    const AC = PH - 0.25;
    for (const [x, z] of [[-AC, -AC], [AC, -AC], [-AC, AC], [AC, AC]]) andon(m, paperGlow, [x, -0.38, z], statics, glowStatics);

    // --------------------------------------------------------- stone lanterns
    const lanternSpots: [number, number, number][] = [[-4.2, -12.5, 0], [4.2, -12.5, 0], [-4.4, 12.6, 0.3], [4.6, 13.2, -0.2], [10.6, -6.6, 0.5], [-11.6, -2.6, 0.2]];
    for (const [x, z, r] of lanternSpots) stoneLantern(m, lanternGlow, [x, G, z], r, 1.05, statics, glowStatics);

    // ----------------------------------------------------- stepping stones
    const steps: { p: V3; r: V3; s: V3 }[] = [];
    const path = (from: [number, number], to: [number, number], n: number) => {
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const s = 0.75 + R() * 0.3;
        steps.push({ p: [from[0] + (to[0] - from[0]) * t + (i % 2 ? 0.35 : -0.35), G - 0.02, from[1] + (to[1] - from[1]) * t], r: [0, R() * 3, 0], s: [s, 1, s * (0.8 + R() * 0.3)] });
      }
    };
    path([0, -9.0], [0, -18.2], 7);
    path([0.6, 9.0], [8, 25.5], 12);
    path([8, 27.2], [9, 35.6], 5);
    path([9.0, 0.4], [10.6, 1.0], 1);

    // ------------------------------------------------- rock islands (karesansui)
    for (const [x, z, r] of [[-15.5, 4, 3.2], [-12.5, -11, 2.4], [13, 15, 2.6]] as [number, number, number][]) {
      statics.add(mesh(new THREE.CircleGeometry(r, 40).rotateX(-Math.PI / 2), rakeMat, [x, G + 0.02, z]));
      const k = 1 + Math.floor(R() * 2);
      for (let i = 0; i <= k; i++) {
        const s = r * (0.35 - i * 0.08);
        rocks.push({ p: [x + (R() - 0.5) * r * 0.5, G + s * 0.25, z + (R() - 0.5) * r * 0.5], r: [R() * 0.4, R() * 3, R() * 0.4], s: [s, s * (1.1 + R() * 0.6), s * 0.85] });
      }
    }

    // ----------------------------------------------------------- koi pond
    const PC = new THREE.Vector2(15, 1);
    const pondShape = new THREE.Shape();
    const pondR = (a: number) => 1 + noise.noise(Math.cos(a) * 0.9 + 7, Math.sin(a) * 0.9) * 0.14;
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const px = Math.cos(a) * 3.4 * pondR(a), pz = Math.sin(a) * 5.0 * pondR(a);
      if (i === 0) pondShape.moveTo(px, -pz); else pondShape.lineTo(px, -pz);
      if (i % 2 === 0) {
        const s = 0.35 + R() * 0.35;
        rocks.push({ p: [PC.x + px * 1.06, G + 0.02, PC.y + pz * 1.06], r: [R() * 3, R() * 3, R() * 3], s: [s * 1.3, s * 0.55, s] });
      }
    }
    statics.add(mesh(new THREE.ShapeGeometry(pondShape, 2).rotateX(-Math.PI / 2), pondWater, [PC.x, G + 0.03, PC.y]));
    const film = mesh(new THREE.ShapeGeometry(pondShape, 2).rotateX(-Math.PI / 2), pondFilm, [PC.x, G + 0.13, PC.y]);
    film.userData.keep = true;
    film.renderOrder = 2;
    root.add(film);
    const pads: { p: V3; r: V3; s: V3 }[] = [];
    for (let i = 0; i < 7; i++) {
      const a = R() * Math.PI * 2, d = 0.4 + R() * 0.5;
      const s = 0.28 + R() * 0.2;
      pads.push({ p: [PC.x + Math.cos(a) * 3.4 * d, G + 0.15, PC.y + Math.sin(a) * 5 * d], r: [0, R() * 6, 0], s: [s, 1, s] });
    }
    const padMesh = instanced(new THREE.CircleGeometry(1, 10, 0.3, Math.PI * 2 - 0.6).rotateX(-Math.PI / 2), mat('#3f6b33', { roughness: 0.6 }), pads);
    root.add(padMesh);
    // Vermilion arched bridge across the pond.
    const bridge = archBridge(m, 8.6, 1.3, 1.7);
    bridge.position.set(PC.x, G, PC.y);
    statics.add(bridge);
    // Koi.
    const KOI = Math.max(4, Math.round(8 * q.detail));
    const koi = instanced(koiGeometry(), mat('#ffffff', { roughness: 0.4 }), Array.from({ length: KOI }, () => ({ p: [0, 0, 0] as V3 })),
      ['#ff7417', '#f5efe6', '#e5391c', '#ffb245', '#f5efe6', '#ff5a1f', '#fff3d6', '#d8321a']);
    koi.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(koi);
    const koiPhase = Array.from({ length: KOI }, () => ({ ph: R() * Math.PI * 2, sp: (0.25 + R() * 0.25) * (R() < 0.5 ? -1 : 1), rr: 0.45 + R() * 0.4, wob: R() * 6 }));

    // ------------------------------------------------------------ garden walls
    const W = 26;
    const addWall = (x0: number, z0: number, x1: number, z1: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const seg = wallSegment(m, len);
      seg.position.set((x0 + x1) / 2, G, (z0 + z1) / 2);
      seg.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
      statics.add(seg);
    };
    addWall(-W, W, 4.6, W);
    addWall(11.4, W, W, W);
    addWall(-W, -14, -W, W);
    addWall(W, -14, W, W);
    // Gate in the back wall.
    for (const x of [4.9, 11.1]) statics.add(mesh(cyl(0.28, 0.3, 4.0, 12), m.vermilion, [x, G, W]));
    statics.add(mesh(box(7.4, 0.4, 0.5), m.vermilion, [8, G + 3.6, W]));
    statics.add(mesh(new THREE.CylinderGeometry(0.01, 2.2, 1.0, 4, 1).rotateY(Math.PI / 4).scale(2.0, 1, 0.75), m.roofTile, [8, G + 4.4, W]));

    // --------------------------------------------------------------- landmarks
    const t = torii(m);
    t.position.set(-2, WATER, -40);
    statics.add(t);
    const pg = pagoda(m);
    pg.position.set(-26, G, 50);
    pg.rotation.y = Math.PI + 0.35;
    pg.scale.setScalar(1.3);
    statics.add(pg);
    const hall = shrineHall(m);
    hall.position.set(9, G, 43);
    hall.rotation.y = Math.PI;
    statics.add(hall);

    // Mt Fuji far away + hazy ridges.
    const fujiPos = new THREE.Vector3(-95, G - 2, -300);
    const fujiMesh = fuji(170, 82, sunDir, {
      base: '#5a5688', mid: '#4a4a7c', snow: '#ffe2e0', snowShade: '#aeaad2', haze: '#c58a8c', rim: '#ffb08a',
    });
    fujiMesh.position.copy(fujiPos);
    root.add(fujiMesh);
    root.add(ridgeRing({ radius: 230, y0: G - 2, minH: 6, maxH: 26, seed: 4, top: '#5d4f7c', bottom: '#9c6c7c', freq: 1.4, dip: { at: -Math.PI / 2 - 0.1, width: 0.45, to: 3 } }));
    root.add(ridgeRing({ radius: 140, y0: G - 1, minH: 2, maxH: 14, seed: 9, top: '#3a3256', bottom: '#8d6476', freq: 2.2, dip: { at: -Math.PI / 2, width: 0.9, to: -2 } }));
    // Dusk clouds.
    const cTex = cloudTexture(3);
    const clouds = cloudBank(cTex, [
      { az: 0.25, y: 34, w: 200, h: 26, color: '#ffb48f', opacity: 0.75 },
      { az: -0.45, y: 58, w: 240, h: 30, color: '#e690a6', opacity: 0.6 },
      { az: 0.75, y: 70, w: 210, h: 26, color: '#b886b8', opacity: 0.5 },
      { az: -1.2, y: 42, w: 180, h: 22, color: '#d98aa0', opacity: 0.55 },
      { az: 2.2, y: 52, w: 220, h: 26, color: '#8d7cb4', opacity: 0.45 },
      { az: 3.3, y: 38, w: 240, h: 26, color: '#7e74aa', opacity: 0.45 },
      { az: -2.4, y: 64, w: 200, h: 24, color: '#8a78ae', opacity: 0.4 },
      { az: 1.6, y: 30, w: 180, h: 20, color: '#c28aa8', opacity: 0.5 },
    ], 330);
    root.add(clouds);
    // Sun glitter on the lake.
    const glitTex = glitterTexture(5);
    const glit = new THREE.Mesh(new THREE.PlaneGeometry(36, 300).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: glitTex, color: new THREE.Color('#ffae6e').multiplyScalar(1.3), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
    const gAz = Math.atan2(sunDir.x, -sunDir.z);
    glit.position.set(Math.sin(gAz) * 175, WATER + 0.03, -Math.cos(gAz) * 175);
    glit.rotation.y = -gAz;
    glit.renderOrder = 1;
    root.add(glit);

    // ------------------------------------------------------------ cherry trees
    const trees: TreeOut = { trunks: new THREE.Group(), blossoms: [], colors: [] };
    const treeSpots: [number, number, number][] = [
      [-19, -12, 6.2], [-21, 9, 6.8], [-11, 20, 6.0], [21, 15, 6.6], [22, -8, 6.2], [-8, -15.5, 5.2], [8.5, -15, 5.4],
      [31, 3, 7.5], [-31, 22, 7.8], [30, 22, 7.2], [17, -16, 5.4], [-33, -6, 7.0], [2, 32, 7.5], [-14, 33, 7.0],
    ];
    const nTrees = Math.max(7, Math.round(treeSpots.length * q.detail));
    for (let i = 0; i < nTrees; i++) {
      const [x, z, h] = treeSpots[i];
      cherryTree(m, new THREE.Vector3(x, G, z), h, R, trees, q.detail < 0.8 ? 1.15 : 1);
      // Petal carpet under each tree.
      const r = h * 0.75;
      statics.add(mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), carpetMat, [x, G + 0.03, z], R() * 6));
    }
    statics.add(trees.trunks);
    // Black pines and clipped azalea shrubs give the pink something dark to sit against.
    const pinePads: { p: V3; r: V3; s: V3 }[] = [];
    const pineSpots: [number, number, number][] = [[-23.5, -1, 5.5], [23.5, 3, 5.8], [-13, -19, 5.0], [14, -19.5, 4.6], [23, 23, 6.0], [-23.5, 23.5, 5.2]];
    for (const [x, z, h] of pineSpots.slice(0, Math.max(4, Math.round(pineSpots.length * q.detail)))) pine(m, new THREE.Vector3(x, G, z), h, R, trees.trunks, pinePads);
    const pineMesh = instanced(blossomGeometry(17, 0.3), mat('#2c4529', { roughness: 0.9 }), pinePads, ['#2b4628', '#344f2c', '#263f25']);
    root.add(pineMesh);
    const shrubs: { p: V3; r: V3; s: V3 }[] = [];
    const shrubCols: string[] = [];
    const shrub = (x: number, z: number, s: number) => {
      shrubs.push({ p: [x, G + s * 0.3, z], r: [0, R() * 6, 0], s: [s * (1 + R() * 0.3), s * 0.62, s] });
      shrubCols.push(R() < 0.22 ? '#b8456e' : ['#36502d', '#2f4a2a', '#41593a', '#3a5530'][Math.floor(R() * 4)]);
    };
    const step = 2.6 / Math.max(0.6, q.detail);
    for (let x = -24; x <= 24; x += step) if (x < 3.6 || x > 12.6) shrub(x + (R() - 0.5), 24.2 + (R() - 0.5) * 0.6, 0.8 + R() * 0.5);
    for (let z = -11; z <= 22; z += step) { shrub(-24.2, z + (R() - 0.5), 0.8 + R() * 0.5); shrub(24.2, z + (R() - 0.5), 0.8 + R() * 0.5); }
    for (const [x, z] of [[-6, -12.6], [6.2, -12.2], [-6.6, 12.8], [6.8, 13.6], [9.2, -7.4], [-12.8, -4.4], [11.8, 7.8], [18.8, -4.5], [-17.5, 7.2], [-14.2, -13]]) shrub(x, z, 0.6 + R() * 0.45);
    const shrubMesh = instanced(blossomGeometry(29, 0.22), mat('#ffffff', { roughness: 0.85 }), shrubs, shrubCols);
    root.add(shrubMesh);
    // Moss beds along the inside of the walls.
    const bed = (x: number, z: number, w: number, d: number) => statics.add(mesh(planarUV(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), 1), moss, [x, G + 0.035, z]));
    bed(0, 24.4, 50, 3.2); bed(-24.4, 5, 3.2, 38); bed(24.4, 5, 3.2, 38);

    const blossomTex = blossomTexture();
    const blossomMat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: blossomTex, roughness: 0.78, emissive: '#6e2a42', emissiveIntensity: 0.3 });
    const sway = { value: 0 };
    blossomMat.onBeforeCompile = (sh) => {
      sh.uniforms.uSway = sway;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uSway;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          #ifdef USE_INSTANCING
          float ph = instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.17;
          transformed.x += sin(uSway * 1.1 + ph) * 0.06 * (position.y + 1.2);
          transformed.z += cos(uSway * 0.9 + ph * 1.3) * 0.05 * (position.y + 1.2);
          #endif`);
    };
    blossomMat.customProgramCacheKey = () => 'japan-blossom';
    const blossoms = instanced(blossomGeometry(), blossomMat, trees.blossoms, trees.colors);
    blossoms.castShadow = false;
    root.add(blossoms);

    // Fallen petals on the deck around the board (flat, below y=-0.3).
    const fallen: { p: V3; r: V3; s: V3 }[] = [];
    const nFallen = Math.round(160 * q.detail);
    for (let i = 0; i < nFallen; i++) {
      let x = 0, z = 0;
      do { x = (R() - 0.5) * PH * 2; z = (R() - 0.5) * PH * 2; } while (Math.max(Math.abs(x), Math.abs(z)) < 4.85);
      const s = 0.06 + R() * 0.05;
      fallen.push({ p: [x, -0.375, z], r: [0, R() * 6, 0], s: [s, 1, s * 0.65] });
    }
    root.add(instanced(new THREE.CircleGeometry(1, 6).rotateX(-Math.PI / 2), mat('#ffc6d6', { roughness: 0.8, emissive: '#5a2030', emissiveIntensity: 0.2 }), fallen));

    // Floating lanterns on the lake.
    const NFL = Math.round(10 * Math.max(0.6, q.detail));
    const floaters = Array.from({ length: NFL }, () => ({ x: -16 + R() * 30, z: -28 - R() * 22, ph: R() * 6, sp: 0.15 + R() * 0.2 }));
    const floatMesh = instanced(boxUp(0.5, 0.55, 0.5), glow('#ffb46a', 2.0), floaters.map((f) => ({ p: [f.x, WATER, f.z] as V3 })));
    floatMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(floatMesh);

    const rockMesh = instanced(new THREE.DodecahedronGeometry(1, 0), rockMat, rocks);
    root.add(rockMesh);
    const stepMesh = instanced(cyl(0.6, 0.66, 0.16, 8), m.stone, steps);
    stepMesh.receiveShadow = true;
    root.add(stepMesh);

    root.add(mergeStatic(statics, { receiveShadow: true }));
    root.add(mergeStatic(glowStatics));

    // ------------------------------------------------------------------ lights
    const key = keyLight(q, '#ffb07e', 1.8, [-9, 6.5, -6]);
    root.add(key, key.target);
    const hemi = new THREE.HemisphereLight('#7d82c8', '#5a3a30', 0.62);
    root.add(hemi);
    const lampLights = [[-AC, -AC], [AC, -AC], [-AC, AC]].map(([x, z]) => {
      const l = new THREE.PointLight('#ffa95e', 5, 9, 1.8);
      l.position.set(x * 0.98, 0.9, z * 0.98);
      root.add(l);
      return l;
    });

    // --------------------------------------------------------------- particles
    const petals = new ParticleSystem({
      sprite: 'petal', colors: ['#ffa9c2', '#ffc6d6', '#f58fb0', '#ffe2eb'], size: [0.08, 0.15], opacity: 0.95,
      count: Math.round(260 * q.particleScale), volume: { min: [-20, -1.2, -20], max: [20, 12, 20] },
      velocity: [0.45, -0.55, 0.12], velocityJitter: 0.22, sway: 0.5, swayFreq: 1.3, spin: 2.5,
    }, 'ambient');
    root.add(petals.points);

    const fogColor = new THREE.Color('#9c6c7c');
    const dummy = new THREE.Object3D();
    return baseInstance({
      root, environment,
      background: new THREE.Color('#1a1830'),
      fog: new THREE.Fog(fogColor, 40, 330),
      keyLight: key,
      update(dt, time) {
        petals.update(dt, time);
        sway.value = time;
        // Lantern flicker.
        const f = 0.9 + Math.sin(time * 7.3) * 0.04 + Math.sin(time * 13.1 + 1) * 0.03 + Math.sin(time * 2.1) * 0.03;
        lampLights.forEach((l, i) => { l.intensity = 5 * (f + Math.sin(time * 5 + i * 2) * 0.03); });
        paperGlow.color.setRGB(1.55 * f * 1.0, 1.55 * f * 0.83, 1.55 * f * 0.6);
        lanternGlow.color.setRGB(2.2 * f * 1.0, 2.2 * f * 0.71, 2.2 * f * 0.4);
        // Koi swimming.
        for (let i = 0; i < KOI; i++) {
          const k = koiPhase[i];
          const a = k.ph + time * k.sp;
          const x = PC.x + Math.cos(a) * 2.6 * k.rr, z = PC.y + Math.sin(a) * 3.9 * k.rr;
          const dx = -Math.sin(a) * 2.6 * k.sp, dz = Math.cos(a) * 3.9 * k.sp;
          dummy.position.set(x, G + 0.08, z);
          dummy.rotation.set(0, Math.atan2(dx, dz) + Math.sin(time * 5 + k.wob) * 0.18, 0);
          dummy.scale.setScalar(1.1 + k.rr * 0.6);
          dummy.updateMatrix();
          koi.setMatrixAt(i, dummy.matrix);
        }
        koi.instanceMatrix.needsUpdate = true;
        // Floating lanterns bob and drift.
        for (let i = 0; i < NFL; i++) {
          const fl = floaters[i];
          let x = fl.x + time * fl.sp;
          x = ((x + 18) % 36 + 36) % 36 - 18;
          dummy.position.set(x, WATER + Math.sin(time * 1.3 + fl.ph) * 0.04, fl.z);
          dummy.rotation.set(Math.sin(time + fl.ph) * 0.05, fl.ph, Math.cos(time * 0.8 + fl.ph) * 0.05);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          floatMesh.setMatrixAt(i, dummy.matrix);
        }
        floatMesh.instanceMatrix.needsUpdate = true;
        clouds.rotation.y = time * 0.002;
        (glit.material as THREE.MeshBasicMaterial).opacity = 0.7 + Math.sin(time * 1.7) * 0.08 + Math.sin(time * 4.1) * 0.05;
      },
      onDispose() {
        petals.dispose();
        tatamiTex.dispose(); rakeTex.dispose(); blossomTex.dispose(); carpetTex.dispose(); cTex.dispose(); glitTex.dispose();
      },
    });
  },
};
