// Royal Kingdom — a vaulted castle throne room: gilded throne on a dais, crimson runner, heraldic banners,
// candle chandeliers, stained-glass lancets with sun shafts, armour in the aisles and drifting gold dust.
import * as THREE from 'three';
import type { ArenaDef } from './types';
import { archBlock, baseInstance, buildEnvironment, keyLight, lathe, mat } from './kit';
import { ParticleSystem } from '../fx/Particles';
import { ClothStrips, GeoBuilder, type StripSpec, type Vec3 } from './egypt-royal-shared';
import {
  armourGeo, ashlarTextures, bannerAtlas, beamMaterial, carpetTexture, estateTexture, floorTextures, lancetGeo, lancetPath, radialTexture,
  roseWindow, stainedGlass, statueGeo, vaultTexture,
} from './royal-props';

const FLOOR = -3.6;
/** Orbit limit for this interior; everything solid stays beyond radius MAXD + 2 and above y = MAXD + 1. */
const MAXD = 17;
const X_ARC = 21;     // arcade line
const X_WALL = 26.5;  // outer aisle walls
const Z_END = 34;     // end walls
const SPRING = 18.5;  // vault springing height
const VAULT_R = X_ARC;
const PIERS = [-24, -16, -8, 0, 8, 16, 24];
const BAYS = [-20, -12, -4, 4, 12, 20];
const SUN = new THREE.Vector3(0.66, 0.75, 0.08).normalize();

export const royal: ArenaDef = {
  id: 'royal',
  name: 'Royal Kingdom',
  tagline: 'Gold, marble and candlelight in the great hall of the crown.',
  exposure: 1.0,
  bloom: { strength: 0.45, radius: 0.55, threshold: 0.82 },
  vignette: 0.55,
  camera: { maxDistance: MAXD },
  ui: {
    accent: '#e8bf55', accent2: '#b0182e', panel: 'rgba(30,8,14,0.82)', panelBorder: 'rgba(232,191,85,0.42)',
    text: '#fbf1dc', muted: '#cdb48c', font: '"Inter", system-ui, sans-serif', titleFont: '"Cinzel", Georgia, serif',
    backdrop: 'radial-gradient(ellipse at 50% 18%, #8a1626 0%, #3e0913 48%, #12040a 100%)',
  },
  board: {
    light: { style: 'marble', color: '#f4f2ed', color2: '#a3a09a', scale: 0.85 },
    dark: { style: 'marble', color: '#0d3627', color2: '#4c8a68', scale: 0.85 },
    frame: { style: 'marble', color: '#121212', color2: '#8a7440', scale: 0.7 },
    frameRoughness: 0.16,
    frameMetalness: 0.05,
    inlay: '#e6bb4e',
    roughness: 0.26,
    clearcoat: 0.4,
    coord: 'rgba(242,212,138,0.95)',
    marker: '#ff4d6a',
    lastMove: '#f0c040',
  },
  captureFx: {
    sprite: 'spark', colors: ['#ffd36b', '#fff1c2', '#e8a93a', '#ffffff'], size: [0.06, 0.15], additive: true,
    burstCount: 130, speed: 5.2, gravity: -6, drag: 1.9, life: [0.7, 1.7], upward: 0.7, spin: 4, sway: 0.12, swayFreq: 3,
  },
  build(ctx) {
    const q = ctx.quality;
    const root = new THREE.Group();
    root.name = 'arena-royal';
    const disposables: { dispose(): void }[] = [];

    // ---------------------------------------------------------------- materials
    const ash = ashlarTextures(512);
    ash.map.repeat.set(1 / 4.8, 1 / 4.8); ash.bump.repeat.set(1 / 4.8, 1 / 4.8);
    const stone = new THREE.MeshStandardMaterial({ map: ash.map, bumpMap: ash.bump, bumpScale: 1.2, roughness: 0.85 });
    const marbleW = mat('#000', { pattern: { style: 'marble', color: '#efebe3', color2: '#9a958c', scale: 0.6 }, tile: 4, roughness: 0.18 });
    const marbleG = mat('#000', { pattern: { style: 'marble', color: '#123d2d', color2: '#5a9676', scale: 0.7 }, tile: 3, roughness: 0.15 });
    const marbleB = mat('#000', { pattern: { style: 'marble', color: '#151515', color2: '#6e6352', scale: 0.7 }, tile: 3, roughness: 0.38 });
    const gold = mat('#e8b84e', { metalness: 1, roughness: 0.3 });
    const darkGold = mat('#b98a32', { metalness: 1, roughness: 0.45 });
    const velvet = mat('#7a0c1a', { roughness: 0.9 });
    const wax = mat('#f4ead2', { roughness: 0.6, emissive: '#ffcf8a', emissiveIntensity: 0.25 });
    const wood = mat('#000', { pattern: { style: 'wood', color: '#4a2412', color2: '#24110a', scale: 0.5 }, tile: 3, roughness: 0.6 });
    const iron = mat('#2a2a2e', { metalness: 0.8, roughness: 0.45 });
    const steel = mat('#c9ccd2', { metalness: 1, roughness: 0.22 });
    const plumeMat = mat('#a3132a', { roughness: 0.85 });
    const crystal = mat('#ffffff', { metalness: 0.9, roughness: 0.04, emissive: '#ffe3b0', emissiveIntensity: 0.6 });

    const floorTex = floorTextures(q.textureSize >= 1024 ? 1024 : 512);
    floorTex.map.repeat.set((X_WALL * 2) / 6, (Z_END * 2) / 6); floorTex.bump.repeat.copy(floorTex.map.repeat);
    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex.map, bumpMap: floorTex.bump, bumpScale: 0.6, roughness: 0.16, metalness: 0 });
    const carpetTex = carpetTexture();
    const RUN_FRONT = Z_END - 0.6, RUN_BACK = -23.4, RUN_W = 5;
    carpetTex.repeat.set(1, (RUN_FRONT - RUN_BACK) / RUN_W);
    const carpetMat = new THREE.MeshStandardMaterial({ map: carpetTex, roughness: 0.95 });
    const vaultTex = vaultTexture();
    vaultTex.repeat.set(14, 14);
    const vaultMat = new THREE.MeshStandardMaterial({ map: vaultTex, roughness: 0.85, side: THREE.BackSide });
    const bannerTex = bannerAtlas();
    const bannerMat = new THREE.MeshStandardMaterial({ map: bannerTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85 });
    const glassTex = stainedGlass(11), glassTex2 = stainedGlass(29);
    const glassSun = new THREE.MeshBasicMaterial({ map: glassTex, color: new THREE.Color(1, 1, 1).multiplyScalar(3.2), toneMapped: false, fog: false });
    const glassShade = new THREE.MeshBasicMaterial({ map: glassTex2, color: new THREE.Color(1, 1, 1).multiplyScalar(1.5), toneMapped: false, fog: false });
    const roseTex = roseWindow();
    const roseMat = new THREE.MeshBasicMaterial({ map: roseTex, color: new THREE.Color(1, 1, 1).multiplyScalar(2.4), toneMapped: false, fog: false });
    const estateTex = estateTexture();
    const estateMat = new THREE.MeshStandardMaterial({ map: estateTex, roughness: 0.92 });
    const radial = radialTexture();
    disposables.push(ash.map, ash.bump, floorTex.map, floorTex.bump, carpetTex, vaultTex, bannerTex, glassTex, glassTex2, roseTex, estateTex, radial);

    const b = new GeoBuilder();

    // ------------------------------------------------------------------ floor
    b.add(new THREE.PlaneGeometry(X_WALL * 2, Z_END * 2).rotateX(-Math.PI / 2), floorMat, [0, FLOOR, 0], [0, 0, 0], [1, 1, 1], 'keep');
    // Crimson runner from the doors to the throne dais, with gilt edging rods.
    const runLen = RUN_FRONT - RUN_BACK;
    b.add(new THREE.PlaneGeometry(RUN_W, runLen).rotateX(-Math.PI / 2), carpetMat, [0, FLOOR + 0.03, (RUN_FRONT + RUN_BACK) / 2], [0, 0, 0], [1, 1, 1], 'keep');
    for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(0.08, 0.06, runLen), gold, [s * (RUN_W / 2 + 0.02), FLOOR + 0.03, (RUN_FRONT + RUN_BACK) / 2]);

    // ------------------------------------------------------------- walls & vault
    // Outer aisle walls with tall lancet windows in each bay.
    {
      const s = new THREE.Shape();
      s.moveTo(-Z_END, 0); s.lineTo(Z_END, 0); s.lineTo(Z_END, SPRING - FLOOR); s.lineTo(-Z_END, SPRING - FLOOR); s.closePath();
      for (const z of BAYS) s.holes.push(lancetPath(z, 5, 3.4, 12));
      const wallGeo = new THREE.ExtrudeGeometry(s, { depth: 1.2, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -0.6);
      for (const side of [-1, 1]) {
        b.add(wallGeo.clone(), stone, [side * (X_WALL + 0.6), FLOOR, 0], [0, side * Math.PI / 2, 0], [1, 1, 1], 1);
        for (const z of BAYS) {
          b.add(lancetGeo(3.4, 12), side > 0 ? glassSun : glassShade, [side * (X_WALL + 0.05), FLOOR + 5, z], [0, -side * Math.PI / 2, 0], [1, 1, 1], 'keep');
          // Sill & splayed reveal trim.
          b.add(new THREE.BoxGeometry(1.2, 0.3, 4.2), marbleW, [side * (X_WALL - 0.3), FLOOR + 4.85, z]);
        }
      }
      wallGeo.dispose();
    }
    // Aisle ceilings.
    for (const side of [-1, 1]) b.add(new THREE.BoxGeometry(X_WALL - X_ARC + 1, 0.6, Z_END * 2), stone, [side * (X_ARC + X_WALL) / 2, SPRING + 0.3, 0]);
    // Arcades: round-arched bays on marble-faced piers.
    const bay = archBlock(8, SPRING - FLOOR, 1.6, 6, 15, 14);
    for (const side of [-1, 1]) {
      for (const z of [-20, -12, -4, 4, 12, 20]) b.add(bay.clone(), stone, [side * X_ARC, FLOOR, z], [0, Math.PI / 2, 0], [1, 1, 1], 1);
      for (const z of [-29, 29]) b.add(new THREE.BoxGeometry(1.6, SPRING - FLOOR, 10), stone, [side * X_ARC, FLOOR + (SPRING - FLOOR) / 2, z]);
      // Cornice with gilt band.
      b.add(new THREE.BoxGeometry(2.4, 0.5, Z_END * 2), marbleW, [side * X_ARC, SPRING - 0.25, 0]);
      b.add(new THREE.BoxGeometry(2.5, 0.12, Z_END * 2), gold, [side * X_ARC, SPRING - 0.55, 0]);
      // Engaged columns on the nave face of each pier.
      for (const z of PIERS) {
        const x = side * (X_ARC - 0.8 - 0.3);
        b.add(lathe([[0, 0], [0.75, 0], [0.75, 0.5], [0.55, 0.7], [0.5, 1]], 12), marbleW, [x, FLOOR, z], [0, 0, 0], [1, 1, 1], 'keep');
        b.add(new THREE.CylinderGeometry(0.42, 0.48, 13.6, 12).translate(0, 6.8, 0), marbleG, [x, FLOOR + 1, z], [0, 0, 0], [1, 1, 1], 'keep');
        b.add(lathe([[0.45, 0], [0.55, 0.15], [0.9, 0.9], [1.0, 1.1], [0, 1.1]], 12), gold, [x, FLOOR + 14.6, z], [0, 0, 0], [1, 1, 1], 'keep');
      }
    }
    bay.dispose();
    // Painted barrel vault with gilded transverse ribs.
    b.add(new THREE.CylinderGeometry(VAULT_R, VAULT_R, Z_END * 2, 40, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), vaultMat, [0, SPRING, 0], [0, 0, 0], [1, 1, 1], 'keep');
    for (const z of PIERS) b.add(new THREE.TorusGeometry(VAULT_R - 0.3, 0.32, 5, 26, Math.PI), gold, [0, SPRING, z], [0, 0, 0], [1, 1, 1], 'keep');
    b.add(new THREE.BoxGeometry(0.8, 0.5, Z_END * 2), gold, [0, SPRING + VAULT_R - 0.3, 0]);

    // End walls (semicircular gable) — throne end with lancets, entrance end with rose window and doors.
    const gable = (holes: THREE.Path[]) => {
      const s = new THREE.Shape();
      const top = SPRING - FLOOR;
      s.moveTo(-X_WALL - 1.2, 0); s.lineTo(X_WALL + 1.2, 0); s.lineTo(X_WALL + 1.2, top); s.lineTo(VAULT_R, top);
      s.absarc(0, top, VAULT_R, 0, Math.PI, false);
      s.lineTo(-X_WALL - 1.2, top); s.closePath();
      s.holes.push(...holes);
      return new THREE.ExtrudeGeometry(s, { depth: 1.2, bevelEnabled: false, curveSegments: 24 }).translate(0, 0, -0.6);
    };
    const winY = SPRING - FLOOR - 4;
    b.add(gable([lancetPath(0, winY, 7, 18), lancetPath(-11, 12.6, 3.6, 12), lancetPath(11, 12.6, 3.6, 12)]), stone, [0, FLOOR, -Z_END], [0, 0, 0], [1, 1, 1], 1);
    b.add(lancetGeo(7, 18), glassSun, [0, FLOOR + winY, -Z_END + 0.05], [0, 0, 0], [1, 1, 1], 'keep');
    for (const x of [-11, 11]) b.add(lancetGeo(3.6, 12), glassShade, [x, FLOOR + 12.6, -Z_END + 0.05], [0, 0, 0], [1, 1, 1], 'keep');
    const door = new THREE.Path();
    door.moveTo(-4.5, 0); door.lineTo(4.5, 0); door.lineTo(4.5, 7.5); door.absarc(0, 7.5, 4.5, 0, Math.PI, false); door.lineTo(-4.5, 0);
    const rose = new THREE.Path();
    rose.absarc(0, 28.5, 6.5, 0, Math.PI * 2, true);
    b.add(gable([door, rose, lancetPath(-11, 12.6, 3.6, 12), lancetPath(11, 12.6, 3.6, 12)]), stone, [0, FLOOR, Z_END], [0, 0, 0], [1, 1, 1], 1);
    b.add(new THREE.CircleGeometry(6.5, 40), roseMat, [0, FLOOR + 28.5, Z_END - 0.05], [0, Math.PI, 0], [1, 1, 1], 'keep');
    b.add(new THREE.TorusGeometry(6.7, 0.35, 6, 40), gold, [0, FLOOR + 28.5, Z_END - 0.65], [0, 0, 0], [1, 1, 1], 'keep');
    for (const x of [-11, 11]) b.add(lancetGeo(3.6, 12), glassShade, [x, FLOOR + 12.6, Z_END - 0.05], [0, Math.PI, 0], [1, 1, 1], 'keep');
    // Great doors (planked, iron-strapped) set into the entrance arch.
    {
      const ds = new THREE.Shape();
      ds.moveTo(-4.5, 0); ds.lineTo(4.5, 0); ds.lineTo(4.5, 7.5); ds.absarc(0, 7.5, 4.5, 0, Math.PI, false); ds.lineTo(-4.5, 0);
      b.add(new THREE.ShapeGeometry(ds, 16), wood, [0, FLOOR, Z_END + 0.3], [0, Math.PI, 0], [1, 1, 1], 0.5);
      for (const y of [1.5, 4.5, 7.5]) b.add(new THREE.BoxGeometry(8.8, 0.25, 0.12), iron, [0, FLOOR + y, Z_END + 0.2]);
      b.add(new THREE.BoxGeometry(0.12, 11.8, 0.14), iron, [0, FLOOR + 5.9, Z_END + 0.2]);
      b.add(new THREE.TorusGeometry(4.6, 0.25, 6, 24, Math.PI), gold, [0, FLOOR + 7.5, Z_END - 0.62]);
    }
    // Statue niches on the throne wall (below the side lancets), and on the entrance wall.
    const statue = statueGeo();
    for (const zEnd of [-1, 1]) for (const x of [-11, 11]) {
      const z = zEnd * (Z_END - 0.6);
      const ry = zEnd < 0 ? 0 : Math.PI;
      b.add(archBlock(4.4, 9.4, 0.6, 3.2, 8, 12), marbleW, [x, FLOOR, z - zEnd * 0.6], [0, ry, 0], [1, 1, 1], 1);
      b.add(new THREE.BoxGeometry(3.2, 8, 0.2), marbleB, [x, FLOOR + 4, z - zEnd * 0.05]);
      b.add(new THREE.BoxGeometry(2.2, 1.1, 1.6), marbleB, [x, FLOOR + 0.55, z - zEnd * 1.0]);
      b.add(statue.clone(), marbleW, [x, FLOOR + 1.1, z - zEnd * 1.0], [0, ry, 0], [1.2, 1.2, 1.2], 'keep');
    }
    statue.dispose();

    // ------------------------------------------------------------- throne & dais
    const TZ = -30.2;
    const steps: [number, number, number][] = [[14, 10, -28.5], [11.5, 8, -29.1], [9, 6.6, -29.7]];
    steps.forEach(([w, d, z], i) => {
      b.add(new THREE.BoxGeometry(w, 0.4, d), marbleW, [0, FLOOR + 0.2 + i * 0.4, z]);
      b.add(new THREE.BoxGeometry(w + 0.04, 0.06, 0.06), gold, [0, FLOOR + 0.38 + i * 0.4, z + d / 2]);
    });
    // Crimson runner continuing up the steps.
    b.add(new THREE.BoxGeometry(4, 0.05, 6), carpetMat, [0, FLOOR + 1.22, -28.6], [0, 0, 0], [1, 1, 1], 0.2);
    b.add(new THREE.BoxGeometry(4, 0.4, 0.05), carpetMat, [0, FLOOR + 1.0, -25.62], [0, 0, 0], [1, 1, 1], 0.2);
    b.add(new THREE.BoxGeometry(4, 0.4, 0.05), carpetMat, [0, FLOOR + 0.6, -24.32], [0, 0, 0], [1, 1, 1], 0.2);
    const TY = FLOOR + 1.2;
    b.at([0, TY, TZ]);
    b.add(new THREE.BoxGeometry(2.8, 1.0, 2.2), gold, [0, 0.5, 0]);
    b.add(new THREE.BoxGeometry(2.4, 0.28, 1.9), velvet, [0, 1.12, 0.1]);
    for (const s of [-1, 1]) {
      b.add(new THREE.BoxGeometry(0.32, 1.0, 2.0), gold, [s * 1.38, 1.5, 0.05]);
      b.add(new THREE.SphereGeometry(0.26, 12, 8), gold, [s * 1.38, 2.05, 1.0]);
      b.add(new THREE.BoxGeometry(0.22, 0.12, 1.7), velvet, [s * 1.38, 2.02, 0.05]);
    }
    // High pointed back with velvet panel and finials.
    const backShape = new THREE.Shape();
    backShape.moveTo(-1.4, 0); backShape.lineTo(1.4, 0); backShape.lineTo(1.4, 4.2); backShape.quadraticCurveTo(1.3, 5.4, 0, 6.2);
    backShape.quadraticCurveTo(-1.3, 5.4, -1.4, 4.2); backShape.closePath();
    b.add(new THREE.ExtrudeGeometry(backShape, { depth: 0.4, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 1, curveSegments: 10 }),
      gold, [0, 1.0, -1.1], [0, 0, 0], [1, 1, 1], 0.5);
    const panel = new THREE.Shape();
    panel.moveTo(-1.05, 0); panel.lineTo(1.05, 0); panel.lineTo(1.05, 3.6); panel.quadraticCurveTo(0.95, 4.5, 0, 5.1);
    panel.quadraticCurveTo(-0.95, 4.5, -1.05, 3.6); panel.closePath();
    b.add(new THREE.ExtrudeGeometry(panel, { depth: 0.1, bevelEnabled: false, curveSegments: 10 }), velvet, [0, 1.3, -0.62], [0, 0, 0], [1, 1, 1], 0.5);
    for (const s of [-1, 1]) {
      b.add(new THREE.CylinderGeometry(0.16, 0.2, 0.6, 10), gold, [s * 1.42, 5.5, -0.9]);
      b.add(new THREE.ConeGeometry(0.2, 0.7, 10), gold, [s * 1.42, 6.15, -0.9]);
    }
    b.add(lathe([[0, 0], [0.3, 0], [0.38, 0.22], [0.42, 0.5], [0.3, 0.42], [0.2, 0.55], [0, 0.6]], 12), gold, [0, 7.15, -0.9], [0, 0, 0], [1, 1, 1], 'keep');
    b.add(new THREE.SphereGeometry(0.12, 8, 6), velvet, [0, 7.85, -0.9]);
    // Canopy (tester) and cloth of estate.
    b.add(new THREE.BoxGeometry(7.2, 0.6, 4.6), velvet, [0, 11.4, -1.9]);
    b.add(new THREE.BoxGeometry(7.4, 0.18, 4.8), gold, [0, 11.0, -1.9]);
    b.add(new THREE.BoxGeometry(7.4, 0.9, 0.08), velvet, [0, 10.6, 0.42]);
    b.add(new THREE.BoxGeometry(7.4, 0.12, 0.1), gold, [0, 10.15, 0.44]);
    for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(0.08, 0.9, 4.6), velvet, [s * 3.7, 10.6, -1.9]);
    b.add(lathe([[0, 0], [0.5, 0], [0.62, 0.35], [0.7, 0.8], [0.45, 0.65], [0.3, 0.9], [0, 1]], 12), gold, [0, 11.7, -1.9], [0, 0, 0], [1, 1, 1], 'keep');
    b.add(new THREE.PlaneGeometry(7, 11), estateMat, [0, 5.5, -Z_END - TZ + 0.62], [0, 0, 0], [1, 1, 1], 'keep');
    b.at();
    // Floor candelabra flanking the throne.
    const candelabra = lathe([[0, 0], [0.6, 0], [0.55, 0.15], [0.2, 0.4], [0.12, 1.2], [0.2, 1.4], [0.1, 1.6], [0.1, 3.0], [0.22, 3.15], [0, 3.2]], 12);
    const flameSpots: Vec3[] = [];
    for (const s of [-1, 1]) {
      const cx = s * 3.6, cz = -27.4;
      b.add(candelabra.clone(), gold, [cx, TY, cz], [0, 0, 0], [1, 1, 1], 'keep');
      b.add(new THREE.TorusGeometry(0.7, 0.05, 6, 20).rotateX(Math.PI / 2), gold, [cx, TY + 3.0, cz]);
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        const [x, z, h] = k === 0 ? [cx, cz, 3.2] : [cx + Math.cos(a) * 0.7, cz + Math.sin(a) * 0.7, 3.05];
        b.add(new THREE.CylinderGeometry(0.07, 0.07, 0.5, 8).translate(0, 0.25, 0), wax, [x, TY + h, z]);
        flameSpots.push([x, TY + h + 0.62, z]);
      }
    }
    candelabra.dispose();

    // -------------------------------------------------------------- board table
    // White marble top (top face at y = -0.38), green marble apron, baluster pedestal, gilded corner columns.
    b.add(new THREE.BoxGeometry(11.6, 0.36, 11.6), marbleW, [0, -0.56, 0]);
    b.add(new THREE.BoxGeometry(11.7, 0.08, 11.7), gold, [0, -0.78, 0]);
    b.add(new THREE.BoxGeometry(10.6, 0.55, 10.6), marbleG, [0, -1.08, 0]);
    b.add(new THREE.BoxGeometry(10.7, 0.06, 10.7), gold, [0, -1.37, 0]);
    b.add(lathe([[0, 0], [2.6, 0], [2.6, 0.35], [2.1, 0.55], [1.25, 0.9], [1.0, 1.4], [1.35, 1.7], [1.1, 1.95], [1.6, 2.15], [2.2, 2.3], [0, 2.3]], 28), marbleW,
      [0, FLOOR + 0.5, 0], [0, 0, 0], [1, 1, 1], 'keep');
    b.add(new THREE.BoxGeometry(7.4, 0.5, 7.4), marbleB, [0, FLOOR + 0.25, 0]);
    b.add(new THREE.BoxGeometry(7.5, 0.06, 7.5), gold, [0, FLOOR + 0.5, 0]);
    for (const x of [-4.7, 4.7]) for (const z of [-4.7, 4.7]) {
      b.add(lathe([[0, 0], [0.42, 0], [0.42, 0.2], [0.26, 0.4], [0.32, 0.8], [0.2, 1.3], [0.22, 1.9], [0.36, 2.1], [0.36, 2.25], [0, 2.25]], 12), gold, [x, FLOOR, z], [0, 0, 0], [1, 1, 1], 'keep');
    }

    // ------------------------------------------------------------- chandeliers
    const CH: Vec3[] = [[0, 12.2, -21], [0, 12.2, 21]];
    const crystalT: { p: Vec3; s?: Vec3 }[] = [];
    for (const [cx, cy, cz] of CH) {
      b.at([cx, cy, cz]);
      b.add(lathe([[0, -1.6], [0.25, -1.4], [0.42, -0.9], [0.3, -0.4], [0.22, 0], [0.32, 0.6], [0.18, 1.2], [0.3, 1.6], [0.1, 2.6], [0, 2.7]], 12), gold, [0, 0, 0], [0, 0, 0], [1, 1, 1], 'keep');
      b.add(new THREE.CylinderGeometry(0.06, 0.06, SPRING + VAULT_R - cy - 2.6, 5).translate(0, (SPRING + VAULT_R - cy - 2.6) / 2, 0), darkGold, [0, 2.6, 0]);
      const rings: [number, number, number][] = [[2.7, 0, 12], [1.6, 1.25, 8]];
      for (const [r, y, n] of rings) {
        b.add(new THREE.TorusGeometry(r, 0.08, 5, 28).rotateX(Math.PI / 2), gold, [0, y, 0], [0, 0, 0], [1, 1, 1], 'keep');
        for (let k = 0; k < n; k++) {
          const a = (k / n) * Math.PI * 2 + (r < 2 ? 0.2 : 0);
          const x = Math.cos(a) * r, z = Math.sin(a) * r;
          b.add(new THREE.CylinderGeometry(0.035, 0.035, r, 5).rotateZ(Math.PI / 2).translate(r / 2, 0, 0), gold, [0, y - 0.15, 0], [0, -a, 0], [1, 1, 1], 'keep');
          b.add(lathe([[0, 0], [0.06, 0], [0.18, 0.12], [0, 0.14]], 6), gold, [x, y, z], [0, 0, 0], [1, 1, 1], 'keep');
          b.add(new THREE.CylinderGeometry(0.075, 0.075, 0.5, 6).translate(0, 0.25, 0), wax, [x, y + 0.14, z]);
          flameSpots.push([cx + x, cy + y + 0.78, cz + z]);
          if (r > 2) {
            // Festoon of crystal drops sagging to the next candle, plus a pendant.
            const a2 = ((k + 1) / n) * Math.PI * 2;
            for (let f = 1; f < 6; f++) {
              const t = f / 6;
              const aa = a + (a2 - a) * t;
              const sag = Math.sin(t * Math.PI) * 0.55;
              crystalT.push({ p: [cx + Math.cos(aa) * (r + 0.05), cy - 0.12 - sag, cz + Math.sin(aa) * (r + 0.05)], s: [1, 1.5, 1] });
            }
            for (let f = 0; f < 3; f++) crystalT.push({ p: [cx + x, cy - 0.25 - f * 0.22, cz + z], s: [f === 2 ? 1.6 : 1, f === 2 ? 2.6 : 1.4, f === 2 ? 1.6 : 1] });
          }
        }
      }
      for (let f = 0; f < 4; f++) crystalT.push({ p: [cx, cy - 1.75 - f * 0.25, cz], s: f === 3 ? [2.4, 3.6, 2.4] : [1.4, 1.8, 1.4] });
      b.at();
    }
    const crystals = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.075, 0), crystal, crystalT.length);
    {
      const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3();
      crystalT.forEach((c, i) => { M.compose(P.set(...c.p), Q, S.set(...(c.s ?? [1, 1, 1]))); crystals.setMatrixAt(i, M); });
      crystals.instanceMatrix.needsUpdate = true;
      crystals.computeBoundingSphere();
    }
    root.add(crystals);

    // Candle flames (one instanced, unlit, bloom-bright mesh) — flicker via per-frame scale.
    const flameGeo = new THREE.SphereGeometry(0.075, 6, 4).scale(1, 2.2, 1);
    const flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb54a').multiplyScalar(5), toneMapped: false });
    const flames = new THREE.InstancedMesh(flameGeo, flameMat, flameSpots.length);
    const fM = new THREE.Matrix4(), fQ = new THREE.Quaternion(), fP = new THREE.Vector3(), fS = new THREE.Vector3();
    const placeFlames = (time: number) => {
      flameSpots.forEach((p, i) => {
        const f = 0.85 + Math.sin(time * 13 + i * 2.1) * 0.08 + Math.sin(time * 7.3 + i) * 0.07;
        fM.compose(fP.set(p[0] + Math.sin(time * 5 + i) * 0.01, p[1], p[2]), fQ, fS.set(1, f, 1));
        flames.setMatrixAt(i, fM);
      });
      flames.instanceMatrix.needsUpdate = true;
    };
    placeFlames(0);
    flames.computeBoundingSphere();
    flames.frustumCulled = false;
    root.add(flames);
    // Soft halo sprites around each chandelier.
    for (const [cx, cy, cz] of CH) {
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: radial, color: new THREE.Color('#ffb060').multiplyScalar(0.55), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
      halo.position.set(cx, cy + 0.6, cz); halo.scale.set(9, 7, 1);
      root.add(halo);
    }

    // ------------------------------------------------------------------ armour
    const arm = armourGeo();
    const armourSpots: { p: Vec3; ry: number }[] = [];
    for (const side of [-1, 1]) for (const z of PIERS.slice(1, -1)) armourSpots.push({ p: [side * (X_WALL - 1.3), FLOOR + 0.5, z], ry: -side * Math.PI / 2 });
    for (const s of [-1, 1]) {
      armourSpots.push({ p: [s * 7.8, FLOOR + 0.5, -25.2], ry: 0 });
      armourSpots.push({ p: [s * 7.4, FLOOR + 0.5, Z_END - 2.4], ry: Math.PI });
    }
    const nArm = q.detail < 0.6 ? armourSpots.filter((_, i) => i % 2 === 0) : armourSpots;
    for (const a of nArm) {
      b.add(new THREE.BoxGeometry(1.3, 0.5, 1.3), marbleB, [a.p[0], FLOOR + 0.25, a.p[2]]);
      b.add(new THREE.BoxGeometry(1.36, 0.05, 1.36), gold, [a.p[0], FLOOR + 0.5, a.p[2]]);
    }
    const armT = nArm.map((a) => ({ p: a.p, r: [0, a.ry, 0] as Vec3 }));
    const mkInst = (geo: THREE.BufferGeometry, m: THREE.Material) => {
      const im = new THREE.InstancedMesh(geo, m, armT.length);
      const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
      armT.forEach((t, i) => { M.compose(P.set(...t.p), Q.setFromEuler(E.set(...t.r)), S); im.setMatrixAt(i, M); });
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      return im;
    };
    root.add(mkInst(arm.steel, steel), mkInst(arm.plume, plumeMat));

    const statics = b.build('royal-hall', { receiveShadow: true });
    root.add(statics);

    // ---------------------------------------------------------------- banners
    const strips: StripSpec[] = [];
    let bi = 0;
    for (const side of [-1, 1]) for (const z of BAYS) {
      const cell = (bi + (side > 0 ? 1 : 0)) % 4;
      strips.push({
        origin: [side * (X_ARC - 0.95), SPRING - 1.3, z], across: [0, 0, side], along: [0, -1, 0], width: 3.4, length: 8.6,
        uv: [cell / 4 + 0.008, 0, (cell + 1) / 4 - 0.008, 1], phase: bi * 0.9, amp: 0.09,
      });
      bi++;
    }
    const banners = new ClothStrips(strips, bannerMat, 3, 10);
    root.add(banners.mesh);
    const rodGroup = new GeoBuilder();
    for (const s of strips) {
      rodGroup.add(new THREE.CylinderGeometry(0.07, 0.07, 4.2, 6).rotateX(Math.PI / 2), gold, [s.origin[0], s.origin[1] + 0.05, s.origin[2]]);
      for (const e of [-1, 1]) rodGroup.add(new THREE.SphereGeometry(0.14, 8, 6), gold, [s.origin[0], s.origin[1] + 0.05, s.origin[2] + e * 2.15]);
    }
    root.add(rodGroup.build('banner-rods'));

    // ------------------------------------------------------------ light shafts
    const beamMat = beamMaterial('#ffdcaa', 0.16);
    const beamGeos: THREE.BufferGeometry[] = [];
    const up = new THREE.Vector3(0, 1, 0);
    const addBeam = (from: THREE.Vector3, dir: THREE.Vector3, len: number, r0: number, r1: number) => {
      const g = new THREE.CylinderGeometry(r0, r1, len, 16, 1, true);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir.clone().negate()));
      g.translate(from.x + dir.x * len / 2, from.y + dir.y * len / 2, from.z + dir.z * len / 2);
      beamGeos.push(g);
    };
    const sunDir = SUN.clone().negate();
    const pools: Vec3[] = [];
    for (const z of BAYS) {
      const from = new THREE.Vector3(X_WALL, FLOOR + 10.5, z);
      const len = (from.y - FLOOR) / -sunDir.y;
      addBeam(from, sunDir, len, 1.5, 2.3);
      pools.push([from.x + sunDir.x * len, FLOOR + 0.02, from.z + sunDir.z * len]);
    }
    {
      const from = new THREE.Vector3(0, FLOOR + winY + 7, -Z_END);
      const to = new THREE.Vector3(0, FLOOR, -15.5);
      const dir = to.clone().sub(from).normalize();
      addBeam(from, dir, from.distanceTo(to), 2.6, 3.6);
      pools.push([0, FLOOR + 0.02, -15.5]);
    }
    const beams = new THREE.Mesh(mergeBeams(beamGeos), beamMat);
    beams.renderOrder = 5;
    beams.frustumCulled = false;
    root.add(beams);
    const poolMat = new THREE.MeshBasicMaterial({ map: radial, color: new THREE.Color('#ffd49a').multiplyScalar(0.55), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
    const poolInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), poolMat, pools.length);
    pools.forEach((p, i) => {
      const last = i === pools.length - 1;
      poolInst.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion(), new THREE.Vector3(last ? 6 : 7.5, 1, last ? 8 : 4.5)));
    });
    poolInst.instanceMatrix.needsUpdate = true;
    poolInst.computeBoundingSphere();
    root.add(poolInst);

    // ------------------------------------------------------------------ lights
    const key = keyLight(q, '#ffe2b4', 2.2, [SUN.x * 10, SUN.y * 10, SUN.z * 10]);
    root.add(key, key.target);
    root.add(new THREE.HemisphereLight('#ffd9b0', '#2a120c', 0.42));
    const chLights = CH.map(([x, y, z]) => {
      const l = new THREE.PointLight('#ffc27a', 48, 25, 1.2);
      l.position.set(x, y + 0.4, z);
      root.add(l);
      return l;
    });
    const throneLight = new THREE.PointLight('#ffa850', 30, 18, 1.5);
    throneLight.position.set(0, TY + 3.6, -26.5);
    root.add(throneLight);

    // --------------------------------------------------------------- particles
    const motes = new ParticleSystem({
      sprite: 'dot', colors: ['#ffd77a', '#ffe9b0', '#e8b24a', '#fff6dc'], size: [0.03, 0.075], additive: true, opacity: 0.8, twinkle: true,
      count: Math.round(520 * q.particleScale), volume: { min: [-19, FLOOR, -30], max: [19, 15, 30] },
      velocity: [0.04, 0.05, 0.02], velocityJitter: 0.06, sway: 0.1, swayFreq: 0.35,
    }, 'ambient');
    const beamDust = new ParticleSystem({
      sprite: 'spark', colors: ['#fff2cf', '#ffe1a0'], size: [0.04, 0.09], additive: true, opacity: 0.9, twinkle: true,
      count: Math.round(160 * q.particleScale), volume: { min: [16.5, FLOOR + 0.5, -23], max: [25.5, 8, 23] },
      velocity: [-0.05, 0.03, 0.03], velocityJitter: 0.05, sway: 0.08, swayFreq: 0.3,
    }, 'ambient');
    root.add(motes.points, beamDust.points);

    const environment = buildEnvironment(ctx.pmrem,
      { top: '#2a1a24', horizon: '#6a3a24', bottom: '#2a100c', softness: 0.6 },
      [
        { color: '#ffe6c0', intensity: 2.2, position: [20, 15, 0], size: [10, 7] },
        { color: '#ffb060', intensity: 3, position: [0, 14, -20], size: [5, 4] },
        { color: '#ffb060', intensity: 3, position: [0, 14, 20], size: [5, 4] },
        { color: '#d0a070', intensity: 1.0, position: [-20, 15, 0], size: [10, 7] },
        { color: '#6070c0', intensity: 0.5, position: [-20, 20, 10], size: [6, 6] },
        { color: '#ffd7a0', intensity: 3, position: [0, 18, -30], size: [6, 12] },
        { color: '#a01424', intensity: 0.8, position: [0, -10, 0], size: [10, 30] },
      ]);

    return baseInstance({
      root, environment,
      background: new THREE.Color('#120a08'),
      fog: new THREE.Fog('#2a1810', 30, 110),
      keyLight: key,
      update(dt, time) {
        motes.update(dt, time);
        beamDust.update(dt, time);
        banners.update(time, 0.9, 1.6);
        placeFlames(time);
        const f = 0.88 + Math.sin(time * 9.1) * 0.05 + Math.sin(time * 15.7) * 0.04 + Math.sin(time * 3.3) * 0.04;
        chLights[0].intensity = 48 * f;
        chLights[1].intensity = 48 * (1.76 - f);
        throneLight.intensity = 30 * (0.9 + Math.sin(time * 11.3) * 0.06 + Math.sin(time * 6.1) * 0.05);
        beamMat.uniforms.uTime.value = time;
        crystal.emissiveIntensity = 0.5 + Math.sin(time * 2.2) * 0.12;
      },
      onDispose() {
        motes.dispose(); beamDust.dispose();
        for (const d of disposables) d.dispose();
      },
    });
  },
};

function mergeBeams(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const parts = geos.map((g) => { const n = g.toNonIndexed(); g.dispose(); return n; });
  const total = parts.reduce((s, g) => s + g.attributes.position.count, 0);
  const P = new Float32Array(total * 3), N = new Float32Array(total * 3), U = new Float32Array(total * 2);
  let o = 0;
  for (const g of parts) {
    P.set(g.attributes.position.array as Float32Array, o * 3);
    N.set(g.attributes.normal.array as Float32Array, o * 3);
    U.set(g.attributes.uv.array as Float32Array, o * 2);
    o += g.attributes.position.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  out.computeBoundingSphere();
  return out;
}
