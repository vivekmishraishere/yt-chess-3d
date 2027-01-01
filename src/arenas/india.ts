// India — golden hour in a Mughal garden: a pietra-dura marble dais strung with marigold torans and diyas,
// the Taj Mahal at the end of a cypress-lined reflecting pool, India Gate, Qutub Minar and the Lotus Temple.
import * as THREE from 'three';
import type { ArenaDef } from './types';
import {
  baseInstance, boxUp, buildEnvironment, cone, cyl, glow, instanced, keyLight, mat, mergeStatic, mesh, rng, skyDome,
  type SkyOpts, type V3,
} from './kit';
import { ParticleSystem } from '../fx/Particles';
import { cloudBank, cloudTexture, planarUV, boxUV, ridgeRing } from './japan-india-common';
import { blossomGeometry } from './japan-landmarks';
import {
  cypressGeometry, diyaGeometry, garland, indiaGate, lotusTemple, marbleInlayTexture, qutubMinar, rangoliTexture,
  sandstonePanelTexture, tajMahal, toranPost, type IndiaMats,
} from './india-landmarks';

const G = -2.4; // garden ground level
const PH = 7.2; // dais half-size
const POST = 10.6; // toran post offset (corners at radius ~15)

export const india: ArenaDef = {
  id: 'india',
  name: 'India',
  tagline: 'Golden hour over marble and marigolds, the Taj glowing at the end of the pool.',
  exposure: 0.9,
  bloom: { strength: 0.27, radius: 0.5, threshold: 1.1 },
  vignette: 0.42,
  ui: {
    accent: '#ff9933', accent2: '#ffc93c', panel: 'rgba(44,22,10,0.78)', panelBorder: 'rgba(255,153,51,0.42)',
    text: '#fff3df', muted: '#e2c39a', font: '"Inter", system-ui, sans-serif', titleFont: '"Yatra One", "Cinzel", serif',
    backdrop: 'linear-gradient(180deg, #3d6fae 0%, #9fb4c6 30%, #ffd59a 58%, #ff9a3c 76%, #5a2a12 100%)',
  },
  board: {
    light: { style: 'marble', color: '#f6f1e6', color2: '#b5a893', scale: 0.9, seed: 4 },
    dark: { style: 'sand', color: '#7a2b1b', color2: '#46140a', scale: 1.2, seed: 12 },
    frame: { style: 'marble', color: '#1c1a1e', color2: '#54473b', scale: 0.7 },
    frameRoughness: 0.36,
    inlay: '#e0b04a',
    roughness: 0.48,
    clearcoat: 0.06,
    coord: 'rgba(243,211,140,0.95)',
    marker: '#ffb627',
    lastMove: '#36c9c0',
  },
  captureFx: {
    sprite: 'petal', colors: ['#ff9a1f', '#ffb627', '#ff7b00', '#ffd23f', '#ffe9a0', '#e8541a'], size: [0.08, 0.15],
    burstCount: 120, speed: 3.6, gravity: -2.0, drag: 2.0, life: [1.5, 2.6], upward: 0.85, spin: 6, sway: 0.5, swayFreq: 2.2,
  },
  build(ctx) {
    const q = ctx.quality;
    const root = new THREE.Group();
    root.name = 'arena-india';
    const R = rng(1947);

    // ------------------------------------------------------------- sky & env
    const sunDir = new THREE.Vector3(-0.62, 0.11, -0.78).normalize();
    const sky: SkyOpts = {
      top: '#3a66a4', horizon: '#f7c47f', bottom: '#a9794e', sunDir, sunColor: '#ffcf80', sunSize: 0.008, sunGlow: 0.55, softness: 0.6,
    };
    root.add(skyDome(sky));
    const environment = buildEnvironment(ctx.pmrem, { ...sky, sunGlow: 0.6 }, [
      { color: '#ffd08a', intensity: 4.5, position: [-30, 7, -36], size: [16, 6] },
      { color: '#9ec3f0', intensity: 1.3, position: [10, 34, 10], size: [24, 12] },
      { color: '#ffb46a', intensity: 1.2, position: [30, 4, 20], size: [10, 4] },
    ]);

    // -------------------------------------------------------------- materials
    const m: IndiaMats = {
      marble: mat('#f3ede2', { roughness: 0.38 }),
      marbleShade: mat('#ddd2c0', { roughness: 0.45 }),
      recess: mat('#6a5444', { roughness: 0.9 }),
      sandstone: mat('#000', { pattern: { style: 'sand', color: '#d6ab80', color2: '#b88760', scale: 0.8 }, tile: 6, roughness: 0.85 }),
      redstone: mat('#000', { pattern: { style: 'stone', color: '#b45f42', color2: '#86402a', scale: 1.0 }, tile: 4, roughness: 0.85 }),
      gold: mat('#e2b04a', { metalness: 1, roughness: 0.25 }),
      petalWhite: mat('#f4f2ec', { roughness: 0.42, side: THREE.DoubleSide }),
      water: mat('#3d6585', { roughness: 0.06, metalness: 0.65, envMapIntensity: 1.3 }),
    };
    const qutubBand = mat('#e2c6a4', { roughness: 0.7 });
    const lawn = mat('#000', { pattern: { style: 'stone', color: '#6f8f3a', color2: '#4e6b28', scale: 0.4 }, tile: 12, roughness: 1 });
    const paving = mat('#000', { pattern: { style: 'tile', color: '#c47a58', color2: '#7c3b26', scale: 0.5 }, tile: 4, roughness: 0.82 });
    const path = mat('#000', { pattern: { style: 'tile', color: '#d9b48c', color2: '#9d7350', scale: 0.5 }, tile: 4, roughness: 0.85 });
    const inlayTex = marbleInlayTexture(PH, 4.72);
    const daisTop = new THREE.MeshStandardMaterial({ map: inlayTex, roughness: 0.42, envMapIntensity: 0.85 });
    const panelTex = sandstonePanelTexture();
    panelTex.repeat.set(3, 1);
    const panelMat = new THREE.MeshStandardMaterial({ map: panelTex, roughness: 0.82 });

    const statics = new THREE.Group();

    // ------------------------------------------------------- ground & garden
    statics.add(mesh(planarUV(new THREE.CircleGeometry(420, 64).rotateX(-Math.PI / 2), 1), lawn, [0, G, 0]));
    statics.add(mesh(planarUV(new THREE.PlaneGeometry(31, 31).rotateX(-Math.PI / 2), 1), paving, [0, G + 0.015, 0]));
    // Axial walkways (to the Taj, to India Gate, east & west).
    const walk = (x: number, z: number, w: number, d: number) => statics.add(mesh(planarUV(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), 1), path, [x, G + 0.01, z]));
    walk(0, -56, 11, 82);
    walk(0, 46, 9, 62);
    walk(32, 0, 34, 6);
    walk(-32, 0, 34, 6);
    // Reflecting pool with marble curbs and fountain jets.
    const poolZ0 = -16.5, poolZ1 = -94, poolW = 3.6;
    const poolLen = poolZ0 - poolZ1, poolMid = (poolZ0 + poolZ1) / 2;
    const pool = mesh(new THREE.PlaneGeometry(poolW, poolLen).rotateX(-Math.PI / 2), m.water, [0, G + 0.12, poolMid]);
    pool.userData.keep = true;
    root.add(pool);
    for (const sx of [-1, 1]) statics.add(mesh(boxUV(boxUp(0.45, 0.28, poolLen + 0.9), 1), m.marble, [sx * (poolW / 2 + 0.22), G, poolMid]));
    for (const z of [poolZ0, poolZ1]) statics.add(mesh(boxUp(poolW + 0.9, 0.28, 0.45), m.marble, [0, G, z]));
    // Lotus-shaped central fountain basin at the pool's midpoint.
    statics.add(mesh(cyl(2.6, 2.8, 0.35, 24), m.marble, [0, G, -55]));
    const jets: { p: V3; s: V3 }[] = [];
    for (let z = poolZ0 - 4; z > poolZ1 + 2; z -= 5.5) jets.push({ p: [0, G + 0.12, z], s: [1, 0.9 + R() * 0.3, 1] });
    const jetMesh = instanced(cone(0.07, 1.3, 6), glow('#e8f4ff', 1.2, { transparent: true, opacity: 0.55, additive: true, fog: true }), jets);
    jetMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(jetMesh);

    // -------------------------------------------------------- the marble dais
    statics.add(mesh(boxUV(boxUp(19.6, 0.5, 19.6), 1), m.redstone, [0, G, 0]));
    statics.add(mesh(boxUV(boxUp(17.4, 0.5, 17.4), 1), m.redstone, [0, G + 0.5, 0]));
    statics.add(mesh(boxUp(17.6, 0.06, 17.6), m.marble, [0, G + 0.97, 0]));
    statics.add(mesh(boxUp(PH * 2, -0.4 - (G + 1.0), PH * 2), m.redstone, [0, G + 1.0, 0]));
    statics.add(mesh(boxUp(PH * 2 + 0.24, 0.1, PH * 2 + 0.24), m.marble, [0, -0.5, 0]));
    statics.add(mesh(new THREE.PlaneGeometry(PH * 2, PH * 2).rotateX(-Math.PI / 2), daisTop, [0, -0.382, 0]));
    const sideH = -0.5 - (G + 1.0);
    for (let s = 0; s < 4; s++) {
      const a = (s * Math.PI) / 2;
      const p = mesh(new THREE.PlaneGeometry(PH * 2, sideH), panelMat, [Math.sin(a) * (PH + 0.006), G + 1.0 + sideH / 2, Math.cos(a) * (PH + 0.006)], a);
      statics.add(p);
    }

    // ------------------------------------------------------- toran posts & garlands
    const corners: [number, number][] = [[-POST, -POST], [POST, -POST], [POST, POST], [-POST, POST]];
    const postH = 4.6;
    for (const [x, z] of corners) {
      const p = toranPost(m, postH);
      p.position.set(x, G, z);
      statics.add(p);
    }
    const beads: { p: V3; s: V3; r: V3 }[] = [];
    const beadCols: string[] = [];
    const dens = q.detail < 0.8 ? 0.7 : 1;
    for (let i = 0; i < 4; i++) {
      const [x0, z0] = corners[i], [x1, z1] = corners[(i + 1) % 4];
      const top = G + postH - 0.75;
      garland(new THREE.Vector3(x0, top, z0), new THREE.Vector3(x1, top, z1), 1.25, R, beads, beadCols, dens);
      // A second, shallower swag a little lower for richness.
      if (q.detail >= 0.75) garland(new THREE.Vector3(x0, top - 0.3, z0), new THREE.Vector3(x1, top - 0.3, z1), 0.65, R, beads, beadCols, 0.75, false);
    }
    const marigoldGeo = new THREE.OctahedronGeometry(1, 0);
    const marigolds = instanced(marigoldGeo, mat('#ffffff', { roughness: 0.75, flat: true, emissive: '#5a2400', emissiveIntensity: 0.25 }), beads, beadCols);
    root.add(marigolds);

    // ---------------------------------------------------------------- diyas
    const diyas: { p: V3; s: V3; r?: V3 }[] = [];
    const per = q.detail < 0.8 ? 5 : 7;
    for (let s = 0; s < 4; s++) {
      const a = (s * Math.PI) / 2;
      for (let i = 0; i < per; i++) {
        const t = -6.6 + (13.2 * i) / (per - 1);
        const d = PH + 0.55;
        diyas.push({ p: [Math.sin(a) * d + Math.cos(a) * t, G + 1.03, Math.cos(a) * d - Math.sin(a) * t], s: [1.4, 1.4, 1.4] });
      }
    }
    root.add(instanced(diyaGeometry(), mat('#a3512c', { roughness: 0.8 }), diyas));
    const flameMat = glow('#ffb347', 3.2, { transparent: true, opacity: 0.95, additive: true });
    const flames = instanced(cone(0.05, 0.2, 6), flameMat, diyas.map((d) => ({ p: [d.p[0], d.p[1] + 0.1, d.p[2]] as V3 })));
    root.add(flames);

    // Rangoli on the four sides.
    const rangTex = [rangoliTexture(0), rangoliTexture(1)];
    const rangMats = rangTex.map((t) => new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 }));
    for (let s = 0; s < 4; s++) {
      const a = (s * Math.PI) / 2;
      statics.add(mesh(new THREE.CircleGeometry(1.8, 40).rotateX(-Math.PI / 2), rangMats[s % 2], [Math.sin(a) * 12.4, G + 0.03, Math.cos(a) * 12.4], a));
    }

    // ------------------------------------------------------ cypress & gardens
    const cyp: { p: V3; s: V3 }[] = [];
    for (let z = -19; z > -92; z -= 5.6 / Math.max(0.7, q.detail)) for (const sx of [-1, 1]) {
      const h = 6.5 + R() * 1.2;
      cyp.push({ p: [sx * 6.4, G, z], s: [h * 0.95, h, h * 0.95] });
    }
    for (let z = 18; z < 70; z += 7 / Math.max(0.7, q.detail)) for (const sx of [-1, 1]) {
      const h = 5.5 + R();
      cyp.push({ p: [sx * 6.2, G, z], s: [h * 0.95, h, h * 0.95] });
    }
    root.add(instanced(cypressGeometry(), mat('#2c4a26', { roughness: 0.9 }), cyp));
    // Flower beds (marigold & green bushes) along the walkways and courtyard edge.
    const bush: { p: V3; r: V3; s: V3 }[] = [];
    const bushCols: string[] = [];
    const addBush = (x: number, z: number, s: number, flower: boolean) => {
      bush.push({ p: [x, G + s * 0.25, z], r: [0, R() * 6, 0], s: [s * (1 + R() * 0.3), s * 0.6, s] });
      bushCols.push(flower ? ['#ff8c00', '#ffb000', '#ff9f1c', '#e85d04'][Math.floor(R() * 4)] : ['#4f7a2c', '#3f6a24', '#5c8432'][Math.floor(R() * 3)]);
    };
    const bstep = 2.2 / Math.max(0.6, q.detail);
    for (let z = -18; z > -92; z -= bstep) for (const sx of [-1, 1]) addBush(sx * 7.6, z, 0.6 + R() * 0.25, R() < 0.6);
    for (let z = 17; z < 72; z += bstep) for (const sx of [-1, 1]) addBush(sx * 5.4, z, 0.55 + R() * 0.25, R() < 0.7);
    for (let t = -14; t <= 14; t += bstep) for (const [ax, az] of [[1, 0], [0, 1]] as [number, number][]) for (const sgn of [-1, 1]) {
      if (Math.abs(t) < 6.5) continue;
      const x = ax ? sgn * 16.2 : t, z = az ? sgn * 16.2 : t;
      addBush(x, z, 0.65 + R() * 0.3, R() < 0.55);
    }
    // Shade trees (neem) in the four garden quadrants.
    const treeTrunks = new THREE.Group();
    const barkMat = mat('#4a3a2c', { roughness: 0.9 });
    const canopy: { p: V3; r: V3; s: V3 }[] = [];
    const canopyCols: string[] = [];
    const treeSpots: [number, number][] = [[-22, -24], [22, -24], [-24, 22], [24, 24], [-34, -8], [34, 10], [-20, 38], [20, -40], [-40, 30], [40, -30]];
    for (const [x, z] of treeSpots.slice(0, Math.round(treeSpots.length * Math.max(0.6, q.detail)))) {
      const h = 5 + R() * 2;
      treeTrunks.add(mesh(cyl(0.3, 0.45, h * 0.6, 7), barkMat, [x, G, z]));
      for (let k = 0; k < 5; k++) {
        const a = R() * Math.PI * 2, d = k === 0 ? 0 : 1.6 + R() * 0.8;
        const s = (k === 0 ? 2.6 : 1.9) + R() * 0.6;
        canopy.push({ p: [x + Math.cos(a) * d, G + h * 0.62 + (k === 0 ? 1.4 : R() * 0.8), z + Math.sin(a) * d], r: [R(), R() * 6, R()], s: [s, s * 0.75, s] });
        canopyCols.push(['#3f6526', '#4c7330', '#36581f', '#577a2e'][Math.floor(R() * 4)]);
      }
    }
    // Distant groves breaking up the horizon.
    const farCanopy: { p: V3; r: V3; s: V3 }[] = [];
    const farCols: string[] = [];
    const nFar = Math.round(40 * Math.max(0.6, q.detail));
    for (let i = 0; i < nFar; i++) {
      const a = R() * Math.PI * 2, d = 100 + R() * 90;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (Math.abs(x) < 16 && z < -60) continue; // keep the Taj vista clear
      if (Math.abs(x) < 14 && z > 60) continue; // and India Gate's
      const s = 3 + R() * 3.5;
      farCanopy.push({ p: [x, G + s * 0.7, z], r: [R() * 0.3, R() * 6, R() * 0.3], s: [s * 1.6, s * 0.85, s * 1.4] });
      farCols.push(['#4a6a2c', '#56783a', '#3f5e26'][Math.floor(R() * 3)]);
    }
    statics.add(treeTrunks);
    const leafGeo = blossomGeometry(5, 0.3);
    const leafMat = mat('#ffffff', { roughness: 0.85 });
    root.add(instanced(leafGeo, leafMat, canopy, canopyCols));
    root.add(instanced(blossomGeometry(19, 0.32, 1), leafMat, farCanopy, farCols));
    root.add(instanced(blossomGeometry(8, 0.18, 0), mat('#ffffff', { roughness: 0.85, emissive: '#3a1800', emissiveIntensity: 0.15 }), bush, bushCols));

    // ------------------------------------------------------------ landmarks
    const taj = tajMahal(m, q.latheSegments);
    taj.position.set(0, G, -126);
    taj.scale.setScalar(0.78);
    statics.add(taj);
    const gate = indiaGate(m);
    gate.position.set(0, G, 82);
    gate.scale.setScalar(0.92);
    statics.add(gate);
    const qutub = qutubMinar(m, qutubBand);
    qutub.position.set(62, G, -13);
    statics.add(qutub);
    const lotus = lotusTemple(m);
    lotus.position.set(-106, G, 24);
    lotus.scale.setScalar(1.15);
    statics.add(lotus);
    // A flame in the India Gate bowl.
    const gateFlame = mesh(cone(0.9, 2.2, 8), glow('#ffa53a', 2.6, { transparent: true, opacity: 0.85, additive: true, fog: true }), [0, G + 31.9 * 0.92, 82]);
    gateFlame.userData.keep = true;
    root.add(gateFlame);

    // Distant hazy tree line & clouds.
    root.add(ridgeRing({ radius: 300, y0: G - 1, minH: 3, maxH: 11, seed: 6, top: '#8d8a5c', bottom: '#e2bd88', freq: 3 }));
    root.add(ridgeRing({ radius: 200, y0: G - 1, minH: 1, maxH: 6, seed: 13, top: '#6f7a44', bottom: '#d8b582', freq: 5 }));
    const cTex = cloudTexture(9);
    const clouds = cloudBank(cTex, [
      { az: -0.7, y: 40, w: 220, h: 26, color: '#ffd9a0', opacity: 0.7 },
      { az: -1.2, y: 62, w: 200, h: 24, color: '#ffc98a', opacity: 0.55 },
      { az: 0.3, y: 70, w: 240, h: 26, color: '#fbe3c0', opacity: 0.45 },
      { az: 1.5, y: 50, w: 200, h: 22, color: '#f2d6b8', opacity: 0.4 },
      { az: 2.6, y: 58, w: 220, h: 24, color: '#e8d2c0', opacity: 0.4 },
      { az: -2.3, y: 46, w: 200, h: 22, color: '#ffd7a8', opacity: 0.5 },
    ], 340);
    root.add(clouds);

    root.add(mergeStatic(statics, { receiveShadow: true }));

    // ------------------------------------------------------------------ lights
    const key = keyLight(q, '#ffd08c', 2.3, [-8, 7.5, -8]);
    root.add(key, key.target);
    root.add(new THREE.HemisphereLight('#a9c6ea', '#b0804e', 0.7));
    const diyaLight = new THREE.PointLight('#ffa040', 4, 9, 1.8);
    diyaLight.position.set(0, -0.6, PH + 1.2);
    root.add(diyaLight);
    const diyaLight2 = new THREE.PointLight('#ffa040', 4, 9, 1.8);
    diyaLight2.position.set(0, -0.6, -PH - 1.2);
    root.add(diyaLight2);

    // --------------------------------------------------------------- particles
    const petals = new ParticleSystem({
      sprite: 'petal', colors: ['#ff9a1f', '#ffb627', '#ff7b00', '#ffd23f'], size: [0.07, 0.13], opacity: 0.95,
      count: Math.round(160 * q.particleScale), volume: { min: [-18, -1.5, -18], max: [18, 10, 18] },
      velocity: [0.32, -0.42, -0.12], velocityJitter: 0.2, sway: 0.45, swayFreq: 1.4, spin: 2.6,
    }, 'ambient');
    root.add(petals.points);
    const motes = new ParticleSystem({
      sprite: 'dot', colors: ['#ffe6a8', '#ffd27a', '#fff4d6'], size: [0.03, 0.06], additive: true, opacity: 0.55,
      count: Math.round(140 * q.particleScale), volume: { min: [-15, -1.5, -15], max: [15, 8, 15] },
      velocity: [0.06, 0.03, 0.02], velocityJitter: 0.05, sway: 0.1, swayFreq: 0.5, twinkle: true,
    }, 'ambient');
    root.add(motes.points);

    const dummy = new THREE.Object3D();
    return baseInstance({
      root, environment,
      background: new THREE.Color('#d9b07a'),
      fog: new THREE.Fog('#dcb88a', 80, 460),
      keyLight: key,
      update(dt, time) {
        petals.update(dt, time);
        motes.update(dt, time);
        const f = 0.88 + Math.sin(time * 9.1) * 0.06 + Math.sin(time * 17.3 + 2) * 0.04 + Math.sin(time * 3.7) * 0.03;
        flameMat.color.setRGB(3.2 * f, 3.2 * f * 0.7, 3.2 * f * 0.28);
        diyaLight.intensity = 4 * f;
        diyaLight2.intensity = 4 * (1.76 - f);
        (gateFlame.material as THREE.MeshBasicMaterial).opacity = 0.7 + f * 0.2;
        gateFlame.scale.set(1, 0.85 + f * 0.25, 1);
        for (let i = 0; i < jets.length; i++) {
          const j = jets[i];
          dummy.position.set(...j.p);
          dummy.scale.set(1, j.s[1] * (0.85 + Math.sin(time * 3 + i * 1.7) * 0.12), 1);
          dummy.updateMatrix();
          jetMesh.setMatrixAt(i, dummy.matrix);
        }
        jetMesh.instanceMatrix.needsUpdate = true;
        clouds.rotation.y = time * 0.0015;
      },
      onDispose() {
        petals.dispose(); motes.dispose();
        inlayTex.dispose(); panelTex.dispose(); cTex.dispose();
        rangTex.forEach((t) => t.dispose());
      },
    });
  },
};
