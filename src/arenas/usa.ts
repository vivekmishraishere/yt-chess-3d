// USA — a rooftop terrace above a night-time harbour city: skyline, Liberty, the Capitol and the Golden Gate.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ArenaDef } from './types';
import {
  baseInstance, box, boxUp, buildEnvironment, cyl, glow, instanced, keyLight, mat, mergeStatic, mesh, rng, skyDome, starField,
  type V3,
} from './kit';
import { ParticleSystem } from '../fx/Particles';
import {
  buildCapitol, buildDeco, buildEmpire, buildGoldenGate, buildStatue, buildTwisted, towerBox, waterTowerGeo,
} from './usa-landmarks';

const FLOOR = -3.6; // rooftop deck
const GROUND = -24; // street level
const WATER = -24.6;
const ROOF_HALF = 17;
const SHORE_Z = 46; // land is z < SHORE_Z
const LAND = 330;
const HERO_SPOTS: [number, number][] = [[-30, -170], [72, -205], [-108, -140]];
const MOON_DIR = new THREE.Vector3(-0.42, 0.3, 0.86).normalize();

// ------------------------------------------------------------- canvas art

type FacadeStyle = 'office' | 'glass' | 'resid';

/** Window atlas: 32×64 windows; top 8px row is a roof band. Returns colour + emissive maps. */
function facadeTextures(style: FacadeStyle, seed: number) {
  const R = rng(seed);
  const W = 256, H = 512, cw = 8, ch = 8;
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const cc = mk(), ec = mk();
  const g = cc.getContext('2d')!, e = ec.getContext('2d')!;
  const facade = style === 'office' ? '#1b1f28' : style === 'glass' ? '#121c2c' : '#2a1f1b';
  g.fillStyle = facade; g.fillRect(0, 0, W, H);
  e.fillStyle = '#000'; e.fillRect(0, 0, W, H);
  const warm = ['#ffd49a', '#ffc677', '#ffe2b8', '#fff0d6'];
  const cool = ['#cfe2ff', '#e6f0ff', '#b8d4ff'];
  for (let row = 1; row < 64; row++) {
    const floorLit = style === 'glass' ? R() < 0.32 : true;
    const floorBias = R();
    for (let col = 0; col < 32; col++) {
      const x = col * cw, y = row * ch;
      let lit: boolean;
      if (style === 'glass') lit = floorLit && R() < 0.9;
      else lit = R() < (style === 'office' ? 0.1 + floorBias * 0.32 : 0.2);
      const ww = style === 'glass' ? cw : cw - 3, wh = style === 'glass' ? ch - 2 : ch - 3;
      if (lit) {
        const pal = style === 'resid' ? warm : style === 'glass' ? cool : R() < 0.65 ? warm : cool;
        const col2 = pal[Math.floor(R() * pal.length)];
        const k = 0.45 + R() * 0.55;
        g.fillStyle = col2; g.globalAlpha = 0.75; g.fillRect(x + 1, y + 1, ww, wh); g.globalAlpha = 1;
        e.fillStyle = col2; e.globalAlpha = k; e.fillRect(x + 1, y + 1, ww, wh); e.globalAlpha = 1;
      } else {
        g.fillStyle = style === 'glass' ? '#1a2a40' : '#0d121b';
        g.fillRect(x + 1, y + 1, ww, wh);
      }
    }
  }
  // Roof band (canvas top = v≈1).
  g.fillStyle = '#23262c'; g.fillRect(0, 0, W, ch);
  e.fillStyle = '#000'; e.fillRect(0, 0, W, ch);
  const map = new THREE.CanvasTexture(cc), em = new THREE.CanvasTexture(ec);
  for (const t of [map, em]) {
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    t.magFilter = THREE.NearestFilter;
  }
  return { map, em };
}

function flagTexture(): THREE.CanvasTexture {
  const W = 380, H = 200;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 13; i++) { g.fillStyle = i % 2 ? '#f4f1ea' : '#b22234'; g.fillRect(0, (i * H) / 13, W, H / 13 + 1); }
  const cw = W * 0.4, chh = (H * 7) / 13;
  g.fillStyle = '#3c3b6e'; g.fillRect(0, 0, cw, chh);
  g.fillStyle = '#ffffff';
  for (let r = 0; r < 9; r++) {
    const n = r % 2 ? 5 : 6;
    for (let k = 0; k < n; k++) {
      const x = (cw / 12) * (r % 2 ? 2 + k * 2 : 1 + k * 2), y = (chh / 10) * (r + 1);
      g.beginPath();
      for (let p = 0; p < 10; p++) {
        const a = -Math.PI / 2 + (p * Math.PI) / 5, rr = p % 2 ? 2.4 : 5.6;
        g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Streak texture for fake water reflections (bright core, broken horizontal ripples). */
function streakTexture(): THREE.CanvasTexture {
  const W = 64, H = 256;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const R = rng(5);
  for (let y = 0; y < H; y += 2) {
    const fall = Math.pow(1 - y / H, 1.4);
    const w = (0.25 + R() * 0.75) * W * 0.5 * (0.4 + 0.6 * fall);
    const a = fall * (0.35 + R() * 0.65);
    const gr = g.createLinearGradient(W / 2 - w, 0, W / 2 + w, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(W / 2 - w, y, w * 2, 1.5);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function softDot(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ------------------------------------------------------------------ arena

export const usa: ArenaDef = {
  id: 'usa',
  name: 'USA',
  tagline: 'Rooftop chess above the harbour — the city never sleeps.',
  exposure: 1.05,
  bloom: { strength: 0.5, radius: 0.55, threshold: 0.82 },
  vignette: 0.5,
  ui: {
    accent: '#ff4d5e', accent2: '#4f8dff', panel: 'rgba(9,14,32,0.82)', panelBorder: 'rgba(255,255,255,0.22)',
    text: '#f4f6fb', muted: '#9aa7c4', font: '"Inter", system-ui, sans-serif', titleFont: '"Bebas Neue", "Inter", sans-serif',
    backdrop: 'radial-gradient(ellipse at 75% 8%, rgba(230,236,255,0.28) 0%, rgba(0,0,0,0) 22%), linear-gradient(180deg, #040818 0%, #121a3c 55%, #3a2a48 82%, #1a1014 100%)',
  },
  board: {
    light: { style: 'marble', color: '#f1e9d6', color2: '#b8ab92', scale: 0.9 },
    dark: { style: 'marble', color: '#13203f', color2: '#3b5590', scale: 0.9 },
    frame: { style: 'wood', color: '#3e2414', color2: '#1c0e07', scale: 0.8 },
    frameRoughness: 0.32,
    inlay: '#d4ad55',
    roughness: 0.2,
    clearcoat: 1,
    coord: 'rgba(244,232,205,0.92)',
    marker: '#ff3b4f',
    lastMove: '#ffc94d',
  },
  captureFx: {
    sprite: 'spark', colors: ['#ff3b4a', '#ffffff', '#3d7bff', '#ffd36b', '#ff8a96'], size: [0.06, 0.15], additive: true,
    burstCount: 130, speed: 5.2, gravity: -5, spin: 4, life: [0.8, 1.6], upward: 0.65, drag: 1.4,
  },
  build(ctx) {
    const q = ctx.quality;
    const root = new THREE.Group();
    root.name = 'arena-usa';
    const R = rng(1776);

    // ---------------------------------------------------------------- materials
    const texOffice = facadeTextures('office', 11);
    const texGlass = facadeTextures('glass', 23);
    const texResid = facadeTextures('resid', 37);
    const facadeMat = (t: { map: THREE.Texture; em: THREE.Texture }, rough: number, metal: number) => {
      const m = new THREE.MeshStandardMaterial({ map: t.map, emissiveMap: t.em, emissive: '#ffffff', emissiveIntensity: 1.15, roughness: rough, metalness: metal });
      m.envMapIntensity = 0.6;
      return m;
    };
    const officeMat = facadeMat(texOffice, 0.6, 0.25);
    const glassMat = facadeMat(texGlass, 0.25, 0.7);
    const residMat = facadeMat(texResid, 0.8, 0.05);
    const steel = mat('#8f98a8', { roughness: 0.3, metalness: 0.9 });
    const asphalt = mat('#0b0c10', { roughness: 0.95 });
    const concrete = mat('#3b3d42', { roughness: 0.9 });
    const deckWood = mat('#000', { pattern: { style: 'wood', color: '#6b4a32', color2: '#3a2618', scale: 0.7 }, tile: 2.5, roughness: 0.55 });
    const granite = mat('#000', { pattern: { style: 'marble', color: '#171d2c', color2: '#3a4560', scale: 0.8 }, tile: 4, roughness: 0.22, metalness: 0.1 });
    const brass = mat('#c9a24a', { roughness: 0.28, metalness: 1 });
    const planterMat = mat('#2c2e33', { roughness: 0.7, metalness: 0.2 });
    const foliage = mat('#1d3a22', { roughness: 0.9, flat: true });
    const glassRail = mat('#9fc3ff', { roughness: 0.4, metalness: 0.1, transparent: true, opacity: 0.12, envMapIntensity: 0.35 });
    const warmBulb = glow('#ffc47a', 3.2);
    const winWarm = glow('#ffcf8a', 1.8);

    const statics = new THREE.Group();
    statics.name = 'usa-static';

    // ------------------------------------------------------------- rooftop
    statics.add(mesh(box(ROOF_HALF * 2, 0.3, ROOF_HALF * 2), deckWood, [0, FLOOR - 0.15, 0]));
    // Parapet + glass balustrade.
    for (let s = 0; s < 4; s++) {
      const g = new THREE.Group();
      g.rotation.y = (s * Math.PI) / 2;
      g.add(mesh(boxUp(ROOF_HALF * 2 + 0.6, 0.55, 0.6), concrete, [0, FLOOR, ROOF_HALF]));
      g.add(mesh(boxUp(ROOF_HALF * 2, 1.0, 0.06), glassRail, [0, FLOOR + 0.55, ROOF_HALF]));
      g.add(mesh(boxUp(ROOF_HALF * 2 + 0.6, 0.08, 0.14), steel, [0, FLOOR + 1.55, ROOF_HALF]));
      statics.add(g);
    }
    // Board plinth: polished granite with a brass band; top exactly at -0.38.
    statics.add(mesh(boxUp(10.6, 0.3, 10.6), granite, [0, FLOOR, 0]));
    statics.add(mesh(boxUp(9.4, -0.84 - (FLOOR + 0.3), 9.4), granite, [0, FLOOR + 0.3, 0]));
    statics.add(mesh(boxUp(10.9, 0.1, 10.9), brass, [0, -0.84, 0]));
    statics.add(mesh(boxUp(10.8, 0.36, 10.8), granite, [0, -0.74, 0]));
    // Planters with shrubs at the corners and along the sides.
    const shrub = new THREE.IcosahedronGeometry(1, 1);
    const planters: [number, number, number, number][] = [
      [-13, 13, 3.4, 3.4], [13, 13, 3.4, 3.4], [-13, -13, 3.4, 3.4], [13, -13, 3.4, 3.4],
      [-15.5, 0, 1.4, 8], [15.5, 0, 1.4, 8],
    ];
    for (const [x, z, w, d] of planters) {
      statics.add(mesh(boxUp(w, 0.9, d), planterMat, [x, FLOOR, z]));
      const n = Math.max(1, Math.round((w * d) / 4));
      for (let i = 0; i < n; i++) {
        const sx = x + (R() - 0.5) * (w - 1), sz = z + (R() - 0.5) * (d - 1);
        const s = 0.7 + R() * 0.5;
        statics.add(mesh(shrub, foliage, [sx, FLOOR + 1.0 + s * 0.3, sz], R() * 3, [s, s * 0.8, s]));
      }
    }
    // Stair bulkhead and HVAC.
    statics.add(mesh(boxUp(6, 3.0, 4.4), concrete, [10.5, FLOOR, -13]));
    statics.add(mesh(box(1.4, 2.2, 0.05), glow('#ffc890', 0.55), [10.5, FLOOR + 1.1, -10.77]));
    statics.add(mesh(boxUp(3.2, 1.3, 2.4), steel, [-11, FLOOR, -14.4]));
    // Classic timber water tower on the roof corner.
    const wtGeo = waterTowerGeo();
    const timber = mat('#4a3122', { roughness: 0.9, flat: true });
    statics.add(mesh(wtGeo.clone(), timber, [13.6, FLOOR, 14.0], 0, [1.05, 1.0, 1.05]));
    // String-light posts and catenary strings around the perimeter.
    const postPts: [number, number][] = [[-15.3, -15.3], [0, -15.3], [15.3, -15.3], [15.3, 0], [15.3, 15.3], [0, 15.3], [-15.3, 15.3], [-15.3, 0]];
    const POST_TOP = FLOOR + 4.6;
    for (const [x, z] of postPts) statics.add(mesh(cyl(0.07, 0.09, 4.6, 6), steel, [x, FLOOR, z]));
    const bulbs: { p: V3 }[] = [];
    const wire: number[] = [];
    for (let i = 0; i < postPts.length; i++) {
      const a = postPts[i], b = postPts[(i + 1) % postPts.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.round(len / 1.25);
      let prev: V3 | null = null;
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        const p: V3 = [a[0] + (b[0] - a[0]) * t, POST_TOP - Math.sin(t * Math.PI) * 1.1, a[1] + (b[1] - a[1]) * t];
        if (k > 0 && k < n) bulbs.push({ p: [p[0], p[1] - 0.12, p[2]] });
        if (prev) wire.push(...prev, ...p);
        prev = p;
      }
    }
    const bulbMesh = instanced(new THREE.IcosahedronGeometry(0.09, 0), warmBulb, bulbs);
    root.add(bulbMesh);
    const wireGeo = new THREE.BufferGeometry();
    wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
    root.add(new THREE.LineSegments(wireGeo, new THREE.LineBasicMaterial({ color: '#1a1a1a' })));
    // Flagpole + waving flag on the far corner (outside the orbit sphere).
    const FX = -16.3, FZ = -16.3, FH = 9;
    statics.add(mesh(cyl(0.07, 0.11, FH, 8), steel, [FX, FLOOR, FZ]));
    statics.add(mesh(new THREE.SphereGeometry(0.16, 8, 6), brass, [FX, FLOOR + FH + 0.1, FZ]));
    const flagTex = flagTexture();
    const flagGeo = new THREE.PlaneGeometry(3.8, 2.0, 18, 8).translate(1.9, 0, 0);
    const flagBase = Float32Array.from(flagGeo.attributes.position.array as Float32Array);
    const flag = new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.75, emissive: '#ffffff', emissiveMap: flagTex, emissiveIntensity: 0.12 }));
    flag.position.set(FX + 0.08, FLOOR + FH - 1.1, FZ);
    flag.rotation.y = (3 * Math.PI) / 4; // flies outward over the street, clear of the orbit camera
    flag.castShadow = false;
    root.add(flag);

    // Our tower body below the roof.
    const ourTower = towerBox(ROOF_HALF * 2, FLOOR - 0.3 - GROUND, ROOF_HALF * 2, 0, GROUND, 0, R);

    // ---------------------------------------------------------------- city
    const buckets: Record<FacadeStyle, THREE.BufferGeometry[]> = { office: [ourTower], glass: [], resid: [] };
    const roofTops: { x: number; z: number; y: number; w: number }[] = [];
    const avLights: number[] = [];
    const P = 18, STREET = 5;
    const dens = Math.max(0.55, q.detail);
    const peak = (x: number, z: number, cx: number, cz: number, s: number) => Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (s * s));
    const capitolPos = new THREE.Vector3(150, GROUND, -12);
    for (let bx = -LAND + P / 2; bx < LAND; bx += P) {
      for (let bz = -LAND + P / 2; bz < SHORE_Z - 4; bz += P) {
        const d = Math.hypot(bx, bz);
        if (Math.abs(bx) < 30 && Math.abs(bz) < 30) continue; // our block + plaza
        if (Math.hypot(bx - capitolPos.x, bz - capitolPos.z) < 70) continue; // Capitol grounds
        if (HERO_SPOTS.some(([hx, hz]) => Math.hypot(bx - hx, bz - hz) < 14)) continue; // hero towers
        if (d > 300 || R() > (d > 200 ? 0.55 : 1) * dens) continue;
        const blk = P - STREET;
        const split = R() < 0.5 ? 1 : 2;
        const splitZ = R() < 0.5 ? 1 : 2;
        for (let i = 0; i < split; i++) {
          for (let j = 0; j < splitZ; j++) {
            const w = blk / split - 0.8, dd = blk / splitZ - 0.8;
            const x = bx - blk / 2 + (i + 0.5) * (blk / split), z = bz - blk / 2 + (j + 0.5) * (blk / splitZ);
            const down = peak(x, z, 0, -200, 100), mid = peak(x, z, -120, -120, 60), east = peak(x, z, 100, -140, 55);
            const nearCap = peak(x, z, capitolPos.x, capitolPos.z, 70);
            let h = 8 + R() * 10 + down * (25 + R() * 50) + mid * (15 + R() * 30) + east * (12 + R() * 28);
            h *= 1 - nearCap * 0.6;
            // Neighbours stay below our roof; the skyline rises with distance so landmarks keep their silhouettes.
            h = d < 70 ? Math.min(h, 8 + R() * 11) : Math.min(h, 7 + (d - 70) * 0.36 + R() * 5);
            const style: FacadeStyle = h > 55 ? (R() < 0.6 ? 'glass' : 'office') : h > 22 ? (R() < 0.7 ? 'office' : 'glass') : (R() < 0.6 ? 'resid' : 'office');
            const ww = w * (0.8 + R() * 0.2), wd = dd * (0.8 + R() * 0.2);
            buckets[style].push(towerBox(ww, h, wd, x, GROUND, z, R));
            // Setback tower on top of tall blocks.
            if (h > 45 && R() < 0.6) {
              const h2 = h * (0.2 + R() * 0.35);
              buckets[style].push(towerBox(ww * 0.65, h2, wd * 0.65, x, GROUND + h, z, R));
              h += h2;
            }
            if (h > 60) avLights.push(x, GROUND + h + 0.8, z);
            if (d < 110 && h < 30) roofTops.push({ x, z, y: GROUND + h, w: Math.min(ww, wd) });
          }
        }
      }
    }
    // Hero towers.
    const empire = buildEmpire({ office: officeMat, glass: glassMat, steel, crownW: glow('#f2f6ff', 2.4), crownR: glow('#ff2b3c', 2.6), crownB: glow('#2f6bff', 2.8) }, R);
    empire.group.position.set(HERO_SPOTS[0][0], GROUND, HERO_SPOTS[0][1]);
    empire.group.scale.setScalar(0.62);
    statics.add(empire.group);
    const twisted = buildTwisted({ office: officeMat, glass: glassMat, steel, crownW: glow('#ffffff', 2), crownR: glow('#ff2b3c', 2), crownB: glow('#2f6bff', 2) });
    twisted.group.position.set(HERO_SPOTS[1][0], GROUND, HERO_SPOTS[1][1]);
    twisted.group.scale.setScalar(0.62);
    twisted.group.rotation.y = 0.3;
    statics.add(twisted.group);
    const deco = buildDeco({ office: officeMat, glass: glassMat, steel, crownW: glow('#eef4ff', 2.2), crownR: glow('#ff2b3c', 2), crownB: glow('#2f6bff', 2) }, R);
    deco.group.position.set(HERO_SPOTS[2][0], GROUND, HERO_SPOTS[2][1]);
    deco.group.scale.setScalar(0.62);
    statics.add(deco.group);
    for (const t of [empire, twisted, deco]) {
      const p = t.top.clone().applyMatrix4(t.group.matrix.compose(t.group.position, t.group.quaternion, t.group.scale));
      avLights.push(p.x, p.y + 0.5, p.z);
    }
    for (const style of Object.keys(buckets) as FacadeStyle[]) {
      const geos = buckets[style];
      if (!geos.length) continue;
      const merged = mergeGeometries(geos, false)!;
      geos.forEach((g) => g.dispose());
      const m = new THREE.Mesh(merged, style === 'office' ? officeMat : style === 'glass' ? glassMat : residMat);
      m.receiveShadow = true;
      m.userData.keep = true;
      root.add(m);
    }
    // Water towers / rooftop clutter on nearby low roofs.
    const wtT: { p: V3; r: V3; s: V3 }[] = [];
    const acT: { p: V3; r: V3; s: V3 }[] = [];
    for (const r of roofTops) {
      if (R() < 0.3) wtT.push({ p: [r.x + (R() - 0.5) * r.w * 0.4, r.y, r.z + (R() - 0.5) * r.w * 0.4], r: [0, R() * 3, 0], s: [1, 0.9 + R() * 0.3, 1] });
      if (R() < 0.6) acT.push({ p: [r.x + (R() - 0.5) * r.w * 0.5, r.y, r.z + (R() - 0.5) * r.w * 0.5], r: [0, R() * 3, 0], s: [1.5 + R() * 2, 0.8 + R(), 1.2 + R() * 1.5] });
    }
    root.add(instanced(wtGeo, timber, wtT));
    root.add(instanced(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), concrete, acT));

    // Ground, streets, shoreline, water.
    const landGeo = new THREE.PlaneGeometry(LAND * 2, LAND + SHORE_Z).rotateX(-Math.PI / 2).translate(0, GROUND, (SHORE_Z - LAND) / 2);
    statics.add(new THREE.Mesh(landGeo, asphalt));
    statics.add(mesh(boxUp(LAND * 2, 1.3, 1.4), concrete, [0, GROUND - 0.9, SHORE_Z]));
    statics.add(mesh(boxUp(LAND * 2, 0.9, LAND + SHORE_Z), concrete, [0, GROUND - 0.92, (SHORE_Z - LAND) / 2]));
    for (const px of [-150, -60, 40, 120]) statics.add(mesh(boxUp(8, 1, 26), concrete, [px, GROUND - 0.9, SHORE_Z + 13]));
    const waterTex = mat('#000', { pattern: { style: 'glass', color: '#03050b', color2: '#0b1426', scale: 2.5 }, tile: 14, roughness: 0.12, metalness: 0.9 });
    waterTex.envMapIntensity = 1.2;
    const water = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2), waterTex);
    water.position.set(0, WATER, 200);
    root.add(water);

    // Street lamps (amber points along the grid) — one Points draw.
    const lampPos: number[] = [];
    const lampCol: number[] = [];
    const amber = new THREE.Color('#ffb15c'), white = new THREE.Color('#d9e6ff');
    const pushLamp = (x: number, y: number, z: number, c: THREE.Color) => { lampPos.push(x, y, z); lampCol.push(c.r, c.g, c.b); };
    for (let sx = -LAND; sx <= LAND; sx += P) {
      for (let z = -LAND + 4; z < SHORE_Z - 2; z += 7) {
        if (Math.hypot(sx, z) > 300 || (Math.abs(sx) < 26 && Math.abs(z) < 26)) continue;
        pushLamp(sx + (R() - 0.5) * 0.6, GROUND + 0.6, z, R() < 0.85 ? amber : white);
      }
    }
    for (let sz = -LAND; sz <= SHORE_Z; sz += P) {
      for (let x = -LAND + 4; x < LAND; x += 7) {
        if (Math.hypot(x, sz) > 300 || (Math.abs(x) < 26 && Math.abs(sz) < 26)) continue;
        pushLamp(x, GROUND + 0.6, sz + (R() - 0.5) * 0.6, R() < 0.85 ? amber : white);
      }
    }
    for (let x = -LAND; x < LAND; x += 5) pushLamp(x, GROUND + 0.8, SHORE_Z - 1.2, amber);

    // ------------------------------------------------------------ landmarks
    const stone = mat('#a39a88', { roughness: 0.8, emissive: '#6a5638', emissiveIntensity: 0.25 });
    const rock = mat('#1d2a22', { roughness: 0.95 });
    const copper = mat('#5fa58d', { roughness: 0.55, metalness: 0.35, flat: true, emissive: '#2f7a64', emissiveIntensity: 0.55 });
    const gold = mat('#e2b84a', { roughness: 0.25, metalness: 1, emissive: '#b8862a', emissiveIntensity: 0.8 });
    const flameMat = glow('#ffc861', 6);
    const statue = buildStatue({ stone, rock, copper, gold, flame: flameMat, window: winWarm });
    const LIB = new THREE.Vector3(-108, WATER, 118);
    statue.position.copy(LIB);
    statue.scale.setScalar(1.3);
    statue.rotation.y = Math.atan2(-LIB.x, -LIB.z) + 0.35;
    statics.add(statue);

    const white2 = mat('#f3eee2', { roughness: 0.6, emissive: '#ffe6c0', emissiveIntensity: 0.32 });
    const domeMat = mat('#f6f2ea', { roughness: 0.45, emissive: '#fff0d8', emissiveIntensity: 0.55 });
    const capitol = buildCapitol({
      white: white2, dome: domeMat, window: glow('#ffd28c', 1.6), terrace: mat('#8e887a', { roughness: 0.9, emissive: '#4a4030', emissiveIntensity: 0.2 }),
      lawn: mat('#0f1a12', { roughness: 1 }), bronze: mat('#3a3328', { roughness: 0.5, metalness: 0.6 }),
    });
    capitol.position.copy(capitolPos);
    capitol.scale.setScalar(1.15);
    capitol.rotation.y = Math.atan2(-capitolPos.x, -capitolPos.z);
    statics.add(capitol);

    const orange = mat('#c23b22', { roughness: 0.55, metalness: 0.3, emissive: '#ff4a1c', emissiveIntensity: 0.38 });
    const bridge = buildGoldenGate({
      orange, deck: mat('#1a1a1e', { roughness: 0.8 }), hill: mat('#0b120f', { roughness: 1, flat: true }), concrete,
    }, '#c8482c');
    const BR = new THREE.Vector3(10, WATER, 232);
    bridge.group.position.copy(BR);
    statics.add(bridge.group);
    for (let i = 0; i < bridge.lamps.length; i += 3) pushLamp(bridge.lamps[i] + BR.x, bridge.lamps[i + 1] + BR.y, bridge.lamps[i + 2] + BR.z, amber);

    const merged = mergeStatic(statics, { receiveShadow: true });
    root.add(merged);
    const torch = merged.getObjectByName('torch-flame');

    const dotTex = softDot();
    const lampGeo = new THREE.BufferGeometry();
    lampGeo.setAttribute('position', new THREE.Float32BufferAttribute(lampPos, 3));
    lampGeo.setAttribute('color', new THREE.Float32BufferAttribute(lampCol, 3));
    const lampMat = new THREE.PointsMaterial({ size: 1.5, map: dotTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    lampMat.color.setScalar(2.2);
    const lamps = new THREE.Points(lampGeo, lampMat);
    root.add(lamps);
    // Red aviation beacons (blink together).
    const avGeo = new THREE.BufferGeometry();
    avGeo.setAttribute('position', new THREE.Float32BufferAttribute(avLights, 3));
    const avMat = new THREE.PointsMaterial({ size: 2.4, map: dotTex, color: new THREE.Color('#ff2a2a').multiplyScalar(3), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    root.add(new THREE.Points(avGeo, avMat));

    // Traffic: head/tail lights flowing along avenues, the waterfront and the bridge deck.
    interface Lane { a: THREE.Vector3; b: THREE.Vector3 }
    const lanes: Lane[] = [];
    for (const x of [-72 + 2.5, 36 - 2.5, 108 + 2.5]) lanes.push({ a: new THREE.Vector3(x, GROUND + 0.4, SHORE_Z - 6), b: new THREE.Vector3(x, GROUND + 0.4, -280) });
    for (const z of [-36 + 2.5, -108 - 2.5, SHORE_Z - 4]) lanes.push({ a: new THREE.Vector3(-280, GROUND + 0.4, z), b: new THREE.Vector3(280, GROUND + 0.4, z) });
    lanes.push({ a: new THREE.Vector3(BR.x - bridge.half, BR.y + bridge.deckY, BR.z - 1.5), b: new THREE.Vector3(BR.x + bridge.half, BR.y + bridge.deckY, BR.z - 1.5) });
    const carCount = Math.round(240 * Math.max(0.5, q.detail));
    const cars: { lane: number; t: number; speed: number; dir: number; off: number }[] = [];
    const carPos = new Float32Array(carCount * 3);
    const carCol = new Float32Array(carCount * 3);
    const head = new THREE.Color('#fff4dc'), tail = new THREE.Color('#ff2a2a');
    for (let i = 0; i < carCount; i++) {
      const dir = R() < 0.5 ? 1 : -1;
      cars.push({ lane: i % lanes.length, t: R(), speed: 0.012 + R() * 0.01, dir, off: dir * 1.2 });
      const c = R() < 0.5 ? head : tail;
      carCol.set([c.r, c.g, c.b], i * 3);
    }
    const carGeo = new THREE.BufferGeometry();
    carGeo.setAttribute('position', new THREE.BufferAttribute(carPos, 3).setUsage(THREE.DynamicDrawUsage));
    carGeo.setAttribute('color', new THREE.BufferAttribute(carCol, 3));
    const carMat = new THREE.PointsMaterial({ size: 1.1, map: dotTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    carMat.color.setScalar(2.5);
    const carPts = new THREE.Points(carGeo, carMat);
    carPts.frustumCulled = false;
    root.add(carPts);
    const tmp = new THREE.Vector3();
    const moveCars = (dt: number) => {
      for (let i = 0; i < carCount; i++) {
        const c = cars[i];
        const L = lanes[c.lane];
        const len = L.a.distanceTo(L.b);
        c.t = (c.t + (c.dir * c.speed * dt * 260) / len + 1) % 1;
        tmp.lerpVectors(L.a, L.b, c.t);
        const horiz = Math.abs(L.b.x - L.a.x) > Math.abs(L.b.z - L.a.z);
        if (horiz) tmp.z += c.off; else tmp.x += c.off;
        carPos[i * 3] = tmp.x; carPos[i * 3 + 1] = tmp.y; carPos[i * 3 + 2] = tmp.z;
      }
      carGeo.attributes.position.needsUpdate = true;
    };
    moveCars(0);

    // Fake reflections on the water: light streaks pointing towards the viewer.
    const streakTex = streakTexture();
    const streakGeo = new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0).rotateX(-Math.PI / 2);
    const streaks: { p: V3; r: V3; s: V3 }[] = [];
    const streakCols: string[] = [];
    const addStreak = (x: number, z: number, w: number, l: number, col: string) => {
      const yaw = Math.atan2(-x, -z);
      streaks.push({ p: [x, WATER + 0.05, z], r: [0, yaw, 0], s: [w, 1, l] });
      streakCols.push(col);
    };
    addStreak(LIB.x, LIB.z, 6, 70, '#ffb54a');
    for (let x = -BR.x - 120; x <= 130; x += 14) addStreak(BR.x + x, BR.z - 4, 4, 40, '#ff8a3a');
    for (let x = -300; x <= 300; x += 9) addStreak(x + (R() - 0.5) * 6, SHORE_Z + 1.5, 3 + R() * 3, 30 + R() * 40, R() < 0.7 ? '#ffc070' : '#bcd4ff');
    const streakMat = new THREE.MeshBasicMaterial({ map: streakTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(0.55, 0.55, 0.55) });
    const streakMesh = instanced(streakGeo, streakMat, streaks, streakCols);
    streakMesh.renderOrder = 2;
    root.add(streakMesh);

    // ------------------------------------------------------------------ sky
    const sky = skyDome({
      top: '#020512', horizon: '#2b2647', bottom: '#06070c', softness: 0.32,
      sunDir: MOON_DIR, sunColor: '#e9efff', sunSize: 0.00055, sunGlow: 0.12, radius: 420,
    });
    root.add(sky);
    root.add(starField(Math.round(1500 * Math.max(0.5, q.detail)), 400, 0.06, 1.3, '#dfe8ff'));

    // ---------------------------------------------------------------- lights
    const key = keyLight(q, '#ffe6cc', 1.9, [3, 12, 5.5]);
    root.add(key, key.target);
    root.add(new THREE.HemisphereLight('#6270a8', '#3a2414', 0.65));

    // ------------------------------------------------------------ fireworks
    const fwCols = [['#ff3347', '#ff7a85'], ['#ffffff', '#cfe0ff'], ['#3a74ff', '#8fb4ff'], ['#ffd36b', '#fff1c4']];
    const fireworks = fwCols.map((cols) => new ParticleSystem({
      sprite: 'spark', colors: cols, size: [1.0, 1.8], additive: true, speed: 17, drag: 1.25, gravity: -2.6,
      life: [1.6, 2.6], upward: -0.32, burstCount: Math.round(110 * Math.max(0.5, q.particleScale)), spin: 0,
    }, 'burst', 320));
    fireworks.forEach((f) => root.add(f.points));
    let nextFw = 2.5;
    const fwOrigin = new THREE.Vector3();

    const environment = buildEnvironment(ctx.pmrem,
      { top: '#050a1c', horizon: '#3a3050', bottom: '#0a0a10', softness: 0.4, sunDir: MOON_DIR, sunColor: '#9fb0d8', sunSize: 0.0012, sunGlow: 0.05 },
      [
        { color: '#ffe0b8', intensity: 3.5, position: [4, 12, 6], size: [6, 3] },
        { color: '#ffb066', intensity: 1.4, position: [0, 2, -30], size: [40, 4] },
        { color: '#ffa860', intensity: 1.1, position: [-30, 2, 0], size: [4, 40] },
        { color: '#ffa860', intensity: 1.1, position: [30, 2, 0], size: [4, 40] },
      ]);

    const flagPos = flagGeo.attributes.position as THREE.BufferAttribute;
    return baseInstance({
      root, environment,
      background: new THREE.Color('#03050d'),
      fog: new THREE.FogExp2('#121729', 0.0044),
      keyLight: key,
      update(dt, time) {
        moveCars(dt);
        // Flag waves (amplitude grows towards the fly end).
        for (let i = 0; i < flagPos.count; i++) {
          const x = flagBase[i * 3], y = flagBase[i * 3 + 1];
          const k = x / 3.8;
          flagPos.setZ(i, Math.sin(x * 1.6 - time * 4.2 + y * 0.4) * 0.22 * k + Math.sin(x * 3.1 - time * 6.5) * 0.05 * k);
          flagPos.setY(i, y - k * k * 0.12);
        }
        flagPos.needsUpdate = true;
        flagGeo.computeVertexNormals();
        avMat.opacity = Math.sin(time * 2.4) > 0.2 ? 1 : 0.15;
        if (torch) torch.scale.setScalar(1 + Math.sin(time * 9) * 0.04 + Math.sin(time * 15.3) * 0.03);
        (waterTex.map as THREE.Texture).offset.set(time * 0.002, time * 0.004);
        (waterTex.bumpMap as THREE.Texture).offset.set(time * 0.002, time * 0.004);
        // Fireworks over the harbour every few seconds.
        if (time > nextFw) {
          nextFw = time + 2.2 + R() * 3.5;
          fwOrigin.set(-130 + R() * 230, 17 + R() * 16, 100 + R() * 90);
          fireworks[Math.floor(R() * fireworks.length)].emit(fwOrigin, undefined, 1.2);
        }
        fireworks.forEach((f) => f.update(dt, time));
      },
      onDispose() {
        fireworks.forEach((f) => f.dispose());
        for (const t of [texOffice, texGlass, texResid]) { t.map.dispose(); t.em.dispose(); }
        flagTex.dispose(); dotTex.dispose(); streakTex.dispose();
        shrub.dispose(); wtGeo.dispose();
      },
    });
  },
};
