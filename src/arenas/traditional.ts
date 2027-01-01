// Traditional — wood-panelled library, walnut & maple board, warm lamp light, crackling fire.
import * as THREE from 'three';
import type { ArenaDef } from './types';
import {
  baseInstance, box, boxUp, buildEnvironment, cyl, glow, instanced, keyLight, lathe, mat, mergeStatic, mesh, rng, sphere,
} from './kit';
import { ParticleSystem } from '../fx/Particles';

const FLOOR = -3.6;

export const traditional: ArenaDef = {
  id: 'traditional',
  name: 'Traditional',
  tagline: 'A quiet library, a walnut board and the crackle of a fire.',
  exposure: 1.05,
  bloom: { strength: 0.22, radius: 0.4, threshold: 0.9 },
  vignette: 0.55,
  camera: { maxDistance: 17 },
  ui: {
    accent: '#e3b265', accent2: '#9a5a2c', panel: 'rgba(28,17,10,0.78)', panelBorder: 'rgba(227,178,101,0.35)',
    text: '#f7ead4', muted: '#c9ad86', font: '"Inter", system-ui, sans-serif', titleFont: '"Cormorant Garamond", Georgia, serif',
    backdrop: 'radial-gradient(ellipse at 50% 30%, #6b3d1d 0%, #2a160b 55%, #120904 100%)',
  },
  board: {
    light: { style: 'wood', color: '#e9cc95', color2: '#c39457', scale: 1.1 },
    dark: { style: 'wood', color: '#6e3f20', color2: '#3a1f0f', scale: 1.1 },
    frame: { style: 'wood', color: '#5c2a14', color2: '#2b1208', scale: 0.8 },
    frameRoughness: 0.38,
    inlay: '#c9a24a',
    roughness: 0.32,
    clearcoat: 0.85,
    coord: 'rgba(246,222,170,0.9)',
    marker: '#ffd27a',
    lastMove: '#f3b54a',
  },
  captureFx: {
    sprite: 'square', colors: ['#c98a4a', '#8a5228', '#f2c27a', '#ffe0a0'], size: [0.05, 0.12],
    burstCount: 110, speed: 4.2, gravity: -8, spin: 9, life: [0.9, 1.7], upward: 0.6, drag: 1.4,
  },
  build(ctx) {
    const q = ctx.quality;
    const root = new THREE.Group();
    root.name = 'arena-traditional';
    const R = rng(42);

    // ---------------------------------------------------------------- materials
    const parquet = mat('#000', { pattern: { style: 'wood', color: '#7a4a26', color2: '#43230f', scale: 0.6 }, tile: 3, roughness: 0.45 });
    const panelWood = mat('#000', { pattern: { style: 'wood', color: '#4f2612', color2: '#2a1107', scale: 0.5 }, tile: 4, roughness: 0.5 });
    const darkWood = mat('#2b150a', { roughness: 0.55 });
    const tableWood = mat('#000', { pattern: { style: 'wood', color: '#5e2d14', color2: '#2f1409', scale: 0.7 }, tile: 5, roughness: 0.3 });
    const wallpaper = mat('#000', { pattern: { style: 'tile', color: '#1f3a2c', color2: '#16281f', scale: 1.4 }, tile: 3, roughness: 0.9 });
    const brass = mat('#c9a24a', { metalness: 1, roughness: 0.28 });
    const stone = mat('#000', { pattern: { style: 'stone', color: '#8b8072', color2: '#4d453c', scale: 1 }, tile: 3, roughness: 0.85 });
    const leather = mat('#5a1712', { roughness: 0.45, metalness: 0.05 });
    const rugMat = mat('#000', { pattern: { style: 'felt', color: '#6a1418' }, tile: 2, roughness: 1 });
    const rugBorder = mat('#b88a3a', { roughness: 0.9 });
    const bookMat = new THREE.MeshStandardMaterial({ roughness: 0.75 });
    const lampShade = new THREE.MeshPhysicalMaterial({ color: '#0f5a2c', roughness: 0.15, transmission: 0, clearcoat: 1, emissive: '#0b3a1c', emissiveIntensity: 0.5 });

    const statics = new THREE.Group();
    statics.name = 'library';

    // ------------------------------------------------------------------- room
    const HALF = 22, H = 20;
    const floor = mesh(box(HALF * 2, 0.2, HALF * 2), parquet, [0, FLOOR - 0.1, 0]);
    statics.add(floor);
    const ceil = mesh(box(HALF * 2, 0.3, HALF * 2), darkWood, [0, FLOOR + H, 0]);
    statics.add(ceil);
    for (let i = -3; i <= 3; i++) statics.add(mesh(box(HALF * 2, 0.6, 0.6), darkWood, [0, FLOOR + H - 0.45, i * 6.5]));

    const walls: { pos: [number, number, number]; rot: number }[] = [
      { pos: [0, 0, -HALF], rot: 0 },
      { pos: [0, 0, HALF], rot: Math.PI },
      { pos: [-HALF, 0, 0], rot: Math.PI / 2 },
      { pos: [HALF, 0, 0], rot: -Math.PI / 2 },
    ];
    for (const w of walls) {
      const g = new THREE.Group();
      g.position.set(...w.pos);
      g.rotation.y = w.rot;
      // Upper wallpaper, lower wainscot with raised panels and a dado rail.
      g.add(mesh(box(HALF * 2, H, 0.3), wallpaper, [0, FLOOR + H / 2, -0.15]));
      g.add(mesh(box(HALF * 2, 3, 0.25), panelWood, [0, FLOOR + 1.5, 0.05]));
      for (let x = -HALF + 1.5; x < HALF; x += 2.5) g.add(mesh(box(2, 2.1, 0.12), panelWood, [x, FLOOR + 1.5, 0.22]));
      g.add(mesh(box(HALF * 2, 0.18, 0.4), darkWood, [0, FLOOR + 3.05, 0.1]));
      g.add(mesh(box(HALF * 2, 0.5, 0.45), darkWood, [0, FLOOR + H - 0.25, 0.1]));
      statics.add(g);
    }

    // ------------------------------------------------------------ bookshelves
    const bookTransforms: { p: [number, number, number]; r?: [number, number, number]; s?: [number, number, number] }[] = [];
    const bookColors: string[] = [];
    const palette = ['#6b1e1e', '#1f3d5c', '#2f4f2f', '#7a5a2a', '#3d2a4f', '#8a3b12', '#1e1e1e', '#5c4a32', '#704214', '#264653'];
    const shelfBays = (wallIndex: number, xs: number[]) => {
      const w = walls[wallIndex];
      const g = new THREE.Group();
      g.position.set(...w.pos);
      g.rotation.y = w.rot;
      g.updateMatrixWorld(true);
      for (const x of xs) {
        const bayW = 3.2, bayH = 8.2, depth = 0.9, y0 = FLOOR + 0.0;
        g.add(mesh(boxUp(bayW, bayH, 0.1), darkWood, [x, y0, 0.25]));
        g.add(mesh(boxUp(0.18, bayH, depth), darkWood, [x - bayW / 2, y0, 0.7]));
        g.add(mesh(boxUp(0.18, bayH, depth), darkWood, [x + bayW / 2, y0, 0.7]));
        g.add(mesh(boxUp(bayW + 0.3, 0.35, depth + 0.1), darkWood, [x, y0 + bayH, 0.72]));
        const shelves = 6;
        for (let s = 0; s < shelves; s++) {
          const sy = y0 + 0.35 + s * ((bayH - 0.5) / shelves);
          g.add(mesh(boxUp(bayW, 0.08, depth), darkWood, [x, sy - 0.08, 0.7]));
          // books
          let bx = x - bayW / 2 + 0.15;
          const count = Math.round(12 * Math.max(0.6, q.detail));
          for (let b = 0; b < count && bx < x + bayW / 2 - 0.2; b++) {
            const bw = 0.12 + R() * 0.12 * (1 / Math.max(0.6, q.detail));
            const bh = 0.75 + R() * 0.38;
            const lean = R() < 0.06 ? 0.25 : 0;
            const local = new THREE.Vector3(bx + bw / 2, sy + bh / 2, 0.68);
            const world = local.applyMatrix4(g.matrixWorld);
            bookTransforms.push({ p: [world.x, world.y, world.z], r: [0, w.rot, lean], s: [bw, bh, 0.62 + R() * 0.12] });
            bookColors.push(palette[Math.floor(R() * palette.length)]);
            bx += bw + 0.012;
          }
        }
      }
      statics.add(g);
    };
    shelfBays(0, [-16.5, -13, -9.5, -6, 6, 9.5, 13, 16.5]);
    shelfBays(2, [-15.75, -12.25, -8.75, -5.25, -1.75, 1.75, 5.25, 8.75, 12.25, 15.75]);
    shelfBays(1, [-16.5, -13, -9.5, -6, 6, 9.5, 13, 16.5]);
    const books = instanced(new THREE.BoxGeometry(1, 1, 1), bookMat, bookTransforms, bookColors);
    books.name = 'books';
    root.add(books);

    // --------------------------------------------------------------- fireplace
    const fire = new THREE.Group();
    fire.position.set(0, FLOOR, -HALF + 0.4);
    fire.add(mesh(boxUp(6.5, 5.2, 1.2), stone, [0, 0, 0.3]));
    fire.add(mesh(boxUp(7.2, 0.35, 1.6), darkWood, [0, 5.2, 0.4]));
    fire.add(mesh(boxUp(3.2, 2.6, 0.2), mat('#0a0604', { roughness: 1 }), [0, 0.4, 0.92]));
    fire.add(mesh(boxUp(3.6, 0.4, 1.0), stone, [0, 0, 1.3]));
    // logs
    const logMat = mat('#3a2112', { roughness: 0.9 });
    for (let i = 0; i < 3; i++) {
      const lg = mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.2, 8), logMat, [0, 0.55 + i * 0.12, 1.1 - i * 0.1]);
      lg.rotation.z = Math.PI / 2;
      lg.rotation.y = (i - 1) * 0.35;
      fire.add(lg);
    }
    // Painting above the mantel.
    const frameGold = mat('#a07a2c', { metalness: 1, roughness: 0.35 });
    fire.add(mesh(box(3.6, 2.4, 0.15), frameGold, [0, 7.4, 0.2]));
    const paintCanvas = document.createElement('canvas');
    paintCanvas.width = 256; paintCanvas.height = 170;
    const pc = paintCanvas.getContext('2d')!;
    const gr = pc.createLinearGradient(0, 0, 0, 170);
    gr.addColorStop(0, '#d9a35b'); gr.addColorStop(0.55, '#6d4b2b'); gr.addColorStop(1, '#1f2a1d');
    pc.fillStyle = gr; pc.fillRect(0, 0, 256, 170);
    pc.fillStyle = '#152015';
    pc.beginPath(); pc.moveTo(0, 130); pc.quadraticCurveTo(80, 70, 140, 115); pc.quadraticCurveTo(200, 90, 256, 120); pc.lineTo(256, 170); pc.lineTo(0, 170); pc.fill();
    pc.fillStyle = '#f4d48a'; pc.beginPath(); pc.arc(190, 60, 16, 0, Math.PI * 2); pc.fill();
    const paintTex = new THREE.CanvasTexture(paintCanvas);
    paintTex.colorSpace = THREE.SRGBColorSpace;
    const painting = mesh(new THREE.PlaneGeometry(3.2, 2.0), new THREE.MeshStandardMaterial({ map: paintTex, roughness: 0.8 }), [0, 7.4, 0.29]);
    fire.add(painting);
    statics.add(fire);
    const flames = mesh(new THREE.PlaneGeometry(2.4, 1.6), glow('#ff7a26', 3.2, { transparent: true, opacity: 0.9, additive: true }), [0, FLOOR + 1.3, -HALF + 1.45]);
    flames.userData.keep = true;
    root.add(flames);

    // ------------------------------------------------------------------- table
    const table = new THREE.Group();
    table.add(mesh(box(11.6, 0.28, 11.6), tableWood, [0, -0.52, 0]));
    table.add(mesh(box(11.2, 0.5, 11.2), darkWood, [0, -0.88, 0]));
    const legGeo = lathe([[0, 0], [0.42, 0], [0.42, 0.25], [0.22, 0.45], [0.3, 0.9], [0.18, 1.5], [0.2, 2.3], [0.32, 2.5], [0.32, 2.62], [0, 2.62]], 16);
    for (const [x, z] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) table.add(mesh(legGeo, darkWood, [x, FLOOR, z]));
    statics.add(table);

    // Rug under the table.
    statics.add(mesh(box(20, 0.04, 16), rugBorder, [0, FLOOR + 0.02, 0]));
    statics.add(mesh(box(19, 0.05, 15), rugMat, [0, FLOOR + 0.03, 0]));

    // Armchairs at both sides.
    for (const sx of [-1, 1]) {
      const ch = new THREE.Group();
      ch.position.set(sx * 9.5, FLOOR, 0);
      ch.rotation.y = sx * -Math.PI / 2;
      ch.add(mesh(boxUp(2.6, 1.1, 2.4), leather, [0, 0, 0]));
      ch.add(mesh(boxUp(2.6, 2.8, 0.6), leather, [0, 0, -1.0]));
      ch.add(mesh(boxUp(0.55, 1.8, 2.4), leather, [-1.3, 0, 0]));
      ch.add(mesh(boxUp(0.55, 1.8, 2.4), leather, [1.3, 0, 0]));
      for (const lx of [-1.1, 1.1]) for (const lz of [-1, 1]) ch.add(mesh(cyl(0.08, 0.06, 0.3, 6), darkWood, [lx, -0.3, lz]));
      statics.add(ch);
    }

    // Globe on a stand (silhouette prop).
    const globe = new THREE.Group();
    globe.position.set(-11, FLOOR, -10);
    globe.add(mesh(lathe([[0, 0], [0.8, 0], [0.8, 0.1], [0.25, 0.3], [0.15, 2.2], [0, 2.2]], 16), darkWood));
    globe.add(mesh(sphere(1.0, 24, 16), mat('#2c5a6e', { roughness: 0.5 }), [0, 3.2, 0]));
    const meridian = mesh(new THREE.TorusGeometry(1.1, 0.05, 6, 32), brass, [0, 3.2, 0]);
    meridian.rotation.y = 0.4;
    globe.add(meridian);
    statics.add(globe);

    // Grandfather clock.
    const clock = new THREE.Group();
    clock.position.set(HALF - 1.6, FLOOR, -HALF + 1.2);
    clock.add(mesh(boxUp(1.4, 6.5, 0.9), darkWood));
    clock.add(mesh(boxUp(1.7, 1.6, 1.0), darkWood, [0, 6.5, 0]));
    clock.add(mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 24).rotateX(Math.PI / 2), mat('#efe4c8', { roughness: 0.6 }), [0, 7.3, 0.52]));
    clock.add(mesh(cyl(0.12, 0.12, 0.04, 12).rotateX(Math.PI / 2), brass, [0, 3.0, 0.47]));
    statics.add(clock);

    // Tall window on the right wall (moonlight).
    for (const wz of [-9, 0, 9]) {
      const win = new THREE.Group();
      win.position.set(HALF - 0.2, FLOOR, wz);
      win.rotation.y = -Math.PI / 2;
      win.add(mesh(boxUp(3.6, 10.0, 0.3), darkWood, [0, 2.6, 0]));
      const pane = mesh(new THREE.PlaneGeometry(3.0, 9.4), glow('#7f9fd8', 1.3), [0, 7.6, 0.2]);
      pane.userData.keep = true;
      win.add(pane);
      for (const y of [5.0, 7.6, 10.2]) win.add(mesh(box(3.1, 0.09, 0.1), darkWood, [0, y, 0.25]));
      win.add(mesh(box(0.09, 9.4, 0.1), darkWood, [0, 7.6, 0.25]));
      statics.add(win);
    }

    // Banker's lamp on the table corner.
    const lamp = new THREE.Group();
    lamp.position.set(5.0, -0.38, -5.0);
    lamp.rotation.y = Math.PI * 0.75;
    lamp.add(mesh(cyl(0.45, 0.5, 0.12, 24), brass));
    lamp.add(mesh(cyl(0.05, 0.05, 1.3, 8), brass, [0, 0.1, 0]));
    const shade = mesh(new THREE.CylinderGeometry(0.25, 0.42, 0.35, 24, 1, true, 0, Math.PI * 2), lampShade, [0, 1.45, 0.2]);
    shade.rotation.x = 1.25;
    lamp.add(shade);
    const bulb = mesh(sphere(0.12, 12, 8), glow('#ffd59a', 6), [0, 1.37, 0.28]);
    bulb.userData.keep = true;
    lamp.add(bulb);
    statics.add(lamp);

    const merged = mergeStatic(statics, { receiveShadow: true });
    root.add(merged);

    // ------------------------------------------------------------------ lights
    const key = keyLight(q, '#ffd8a8', 2.1, [3.5, 12, 5]);
    root.add(key, key.target);
    root.add(new THREE.HemisphereLight('#ffdcb0', '#2a160c', 0.55));
    const lampLight = new THREE.PointLight('#ffb466', 7, 12, 1.8);
    lampLight.position.set(4.4, 1.2, -4.4);
    root.add(lampLight);
    const fireLight = new THREE.PointLight('#ff7a2a', 28, 22, 1.6);
    fireLight.position.set(0, FLOOR + 1.6, -HALF + 2.2);
    root.add(fireLight);
    const moon = new THREE.SpotLight('#8fb0ff', 30, 40, 0.6, 0.8, 1.2);
    moon.position.set(HALF - 1, 8, 4);
    moon.target.position.set(0, -1, 2);
    root.add(moon, moon.target);

    // --------------------------------------------------------------- particles
    const dust = new ParticleSystem({
      sprite: 'dot', colors: ['#ffe2b0', '#ffd08a', '#fff2d6'], size: [0.035, 0.07], additive: true, opacity: 0.55,
      count: Math.round(320 * q.particleScale), volume: { min: [-14, -3, -14], max: [14, 10, 14] },
      velocity: [0.05, 0.015, 0.02], velocityJitter: 0.05, sway: 0.08, swayFreq: 0.4, twinkle: true,
    }, 'ambient');
    root.add(dust.points);
    const embers = new ParticleSystem({
      sprite: 'ember', colors: ['#ffb347', '#ff7b25', '#ffd27a'], size: [0.05, 0.11], additive: true,
      count: Math.round(70 * q.particleScale), volume: { min: [-1.2, FLOOR + 0.6, -HALF + 0.9], max: [1.2, FLOOR + 5, -HALF + 1.6] },
      velocity: [0, 0.9, 0], velocityJitter: 0.25, sway: 0.25, swayFreq: 2,
    }, 'ambient');
    root.add(embers.points);

    const environment = buildEnvironment(ctx.pmrem,
      { top: '#2a1a10', horizon: '#6e4a2c', bottom: '#1a0f08', softness: 0.6 },
      [
        { color: '#ffcf8a', intensity: 5, position: [6, 9, 6], size: [7, 3] },
        { color: '#ffb066', intensity: 2.5, position: [-8, 5, 4], size: [3, 3] },
        { color: '#9ab8ff', intensity: 1.6, position: [-14, 4, 0], size: [3, 6] },
        { color: '#ff8a3a', intensity: 2.5, position: [0, 1, -14], size: [5, 3] },
      ]);

    return baseInstance({
      root, environment,
      background: new THREE.Color('#120a06'),
      fog: new THREE.Fog('#1a110a', 26, 70),
      keyLight: key,
      update(dt, time) {
        dust.update(dt, time);
        embers.update(dt, time);
        const flicker = 0.75 + Math.sin(time * 11) * 0.08 + Math.sin(time * 23.7) * 0.06 + Math.sin(time * 5.3) * 0.1;
        fireLight.intensity = 28 * flicker;
        (flames.material as THREE.MeshBasicMaterial).opacity = 0.75 + flicker * 0.2;
        flames.scale.y = 0.9 + flicker * 0.15;
      },
      onDispose() { dust.dispose(); embers.dispose(); paintTex.dispose(); },
    });
  },
};
