// Chess Arena — esports grand-final stage: LED floor, sweeping beams, tiered crowd, giant screens.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ArenaDef } from './types';
import {
  baseInstance, box, boxUp, buildEnvironment, cyl, extrude, glow, instanced, keyLight, mat, mergeStatic, mesh, rng,
  type V3,
} from './kit';
import { ParticleSystem } from '../fx/Particles';

const FLOOR = -3.4;
const STAGE_TOP = -1.0;
const STAGE_R = 15;
const CYAN = '#1fe4ff';
const MAGENTA = '#ff2bd6';
const VIOLET = '#7b4dff';

// Stands (two long arcs on ±x; gaps at ±z hold the giant screens).
const STAND_R0 = 21.5;
const ROWS = 11;
const TREAD = 1.55;
const RISE = 1.05;
const GAP = THREE.MathUtils.degToRad(54);

type Uniform<T> = { value: T };

// ---------------------------------------------------------------- materials

/** Glossy dark floor with an animated LED grid (world-space, so any shape works). */
function ledFloorMaterial(uTime: Uniform<number>, o: {
  base: string; cell: number; line: number; intensity: number; colA: string; colB: string; wave: number; key: string;
}) {
  const m = new THREE.MeshStandardMaterial({ color: o.base, roughness: 0.24, metalness: 0.5, envMapIntensity: 0.45 });
  const uniforms = {
    uTime, uCell: { value: o.cell }, uLine: { value: o.line }, uInt: { value: o.intensity }, uWave: { value: o.wave },
    uColA: { value: new THREE.Color(o.colA) }, uColB: { value: new THREE.Color(o.colB) },
  };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = 'varying vec3 vLedW;\n' + s.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n  vLedW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = 'varying vec3 vLedW;\nuniform float uTime, uCell, uLine, uInt, uWave;\nuniform vec3 uColA, uColB;\n' +
      s.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
      {
        vec2 p = vLedW.xz / uCell;
        vec2 id = floor(p);
        vec2 f = abs(fract(p) - 0.5);
        float line = smoothstep(0.5 - uLine, 0.5, max(f.x, f.y));
        float h = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453);
        float rc = length((id + 0.5) * uCell);
        float ph = fract(rc * 0.045 - uTime * 0.16);
        float wave = smoothstep(0.78, 0.96, ph) * (1.0 - smoothstep(0.96, 1.0, ph));
        float blink = step(0.968, fract(h * 13.7 + floor(uTime * 0.55 + h * 9.0) * 0.618));
        float ang = atan(vLedW.z, vLedW.x);
        vec3 c = mix(uColA, uColB, 0.5 + 0.5 * sin(ang * 2.0 + uTime * 0.3 + rc * 0.07));
        float tile = (wave * uWave + blink * 0.3) * (1.0 - line) * (0.55 + 0.45 * h);
        totalEmissiveRadiance += c * (line * 0.85 + tile) * uInt;
      }`);
  };
  m.customProgramCacheKey = () => 'esports-led-' + o.key;
  return m;
}

/** Additive volumetric light cone (instanced; apex at origin, pointing +z; colour = instance colour). */
function beamMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      varying float vV; varying vec3 vN; varying vec3 vP; varying vec3 vCol;
      void main() {
        vV = uv.y;
        vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        vP = mv.xyz;
        vN = normalize(normalMatrix * mat3(instanceMatrix) * normal);
        #ifdef USE_INSTANCING_COLOR
          vCol = instanceColor;
        #else
          vCol = vec3(0.4);
        #endif
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying float vV; varying vec3 vN; varying vec3 vP; varying vec3 vCol;
      void main() {
        float f = abs(dot(normalize(vN), normalize(-vP)));
        float a = pow(f, 2.2) * pow(vV, 2.4);
        gl_FragColor = vec4(vCol * a, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  });
}

function radialSprite(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,255,255,0.6)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ------------------------------------------------------------- canvas art

function screenTexture(flip: boolean): THREE.CanvasTexture {
  const W = 1024, H = 512;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const bg = g.createRadialGradient(W / 2, H * 0.45, 20, W / 2, H / 2, W * 0.6);
  bg.addColorStop(0, '#2a1a5e'); bg.addColorStop(0.55, '#0c0b2a'); bg.addColorStop(1, '#030310');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // Perspective grid floor.
  g.strokeStyle = 'rgba(31,228,255,0.18)'; g.lineWidth = 1.5;
  for (let i = -12; i <= 12; i++) { g.beginPath(); g.moveTo(W / 2 + i * 14, H * 0.62); g.lineTo(W / 2 + i * 90, H); g.stroke(); }
  for (let j = 0; j < 7; j++) { const y = H * 0.62 + Math.pow(j / 6, 1.8) * H * 0.38; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  // Title.
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = '#1fe4ff'; g.shadowBlur = 24;
  g.fillStyle = '#e9fbff';
  g.font = '900 78px "Orbitron", "Arial Black", sans-serif';
  g.fillText('CHESS ARENA', W / 2, 84);
  g.shadowColor = '#ff2bd6'; g.shadowBlur = 14;
  g.fillStyle = '#ff8be8';
  g.font = '700 28px "Orbitron", Arial, sans-serif';
  g.fillText('WORLD CHAMPIONSHIP  ·  GRAND FINAL', W / 2, 146);
  // Player cards.
  const card = (x: number, col: string, name: string, side: string) => {
    g.shadowColor = col; g.shadowBlur = 18;
    g.strokeStyle = col; g.lineWidth = 4;
    g.fillStyle = 'rgba(8,10,30,0.85)';
    g.beginPath(); g.roundRect(x - 170, 200, 340, 150, 18); g.fill(); g.stroke();
    g.shadowBlur = 0;
    g.fillStyle = col; g.font = '700 22px "Orbitron", Arial, sans-serif';
    g.fillText(side, x, 232);
    g.fillStyle = '#ffffff'; g.font = '900 46px "Orbitron", "Arial Black", sans-serif';
    g.fillText(name, x, 290);
    g.fillStyle = 'rgba(255,255,255,0.65)'; g.font = '600 20px Arial, sans-serif';
    g.fillText('RATING 2847', x, 330);
  };
  card(flip ? W - 230 : 230, '#1fe4ff', 'NOVA', 'WHITE');
  card(flip ? 230 : W - 230, '#ff2bd6', 'VORTEX', 'BLACK');
  g.shadowColor = '#ffffff'; g.shadowBlur = 20;
  g.fillStyle = '#ffffff'; g.font = '900 64px "Orbitron", "Arial Black", sans-serif';
  g.fillText('VS', W / 2, 262);
  g.font = '120px "Segoe UI Symbol", "Apple Symbols", serif';
  g.shadowColor = '#7b4dff'; g.shadowBlur = 30;
  g.fillStyle = '#cbb8ff';
  g.fillText('♞', W / 2, 372);
  // Bottom bar.
  g.shadowBlur = 0;
  g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, H - 64, W, 64);
  g.fillStyle = '#ff2742'; g.beginPath(); g.arc(46, H - 32, 11, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffffff'; g.textAlign = 'left'; g.font = '800 26px "Orbitron", Arial, sans-serif';
  g.fillText('LIVE', 66, H - 31);
  g.textAlign = 'right'; g.fillStyle = '#9fefff'; g.font = '700 22px "Orbitron", Arial, sans-serif';
  g.fillText('GAME 7  ·  DECIDER', W - 30, H - 31);
  // Neon frame.
  g.strokeStyle = '#1fe4ff'; g.lineWidth = 6; g.shadowColor = '#1fe4ff'; g.shadowBlur = 16;
  g.strokeRect(6, 6, W - 12, H - 12);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function ribbonTexture(): THREE.CanvasTexture {
  const W = 2048, H = 96;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const bg = g.createLinearGradient(0, 0, W, 0);
  bg.addColorStop(0, '#050616'); bg.addColorStop(0.5, '#0e0830'); bg.addColorStop(1, '#050616');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.fillStyle = '#1fe4ff'; g.fillRect(0, 0, W, 5); g.fillRect(0, H - 5, W, 5);
  g.textBaseline = 'middle';
  g.font = '900 52px "Orbitron", "Arial Black", sans-serif';
  const words = ['CHESS ARENA', '◆', 'GRAND FINAL', '◆', 'CHECKMATE', '◆', 'LIVE', '◆', 'GG', '◆'];
  let x = 20, i = 0;
  while (x < W) {
    const w = words[i % words.length];
    g.fillStyle = w === '◆' ? '#ff2bd6' : i % 4 === 0 ? '#e8fdff' : '#7ff0ff';
    g.shadowColor = g.fillStyle; g.shadowBlur = 12;
    g.fillText(w, x, H / 2 + 2);
    x += g.measureText(w).width + 34;
    i++;
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// --------------------------------------------------------------- geometry

/** Lightweight lattice truss along +x from 0 to len (two braced faces + 4 chords). */
function trussGeo(len: number, w: number): THREE.BufferGeometry {
  const geos: THREE.BufferGeometry[] = [];
  const chord = (y: number, z: number) =>
    new THREE.CylinderGeometry(0.06, 0.06, len, 4, 1, true).rotateZ(Math.PI / 2).translate(len / 2, y, z);
  for (const [y, z] of [[-w / 2, -w / 2], [w / 2, -w / 2], [-w / 2, w / 2], [w / 2, w / 2]]) geos.push(chord(y, z));
  const n = Math.max(1, Math.round(len / w));
  const seg = len / n;
  const dl = Math.hypot(seg, w);
  const ang = Math.atan2(w, seg);
  for (let i = 0; i < n; i++) {
    for (const z of [-w / 2, w / 2]) {
      const g = new THREE.CylinderGeometry(0.035, 0.035, dl, 3, 1, true).rotateZ(Math.PI / 2);
      g.rotateZ((i % 2 ? 1 : -1) * ang).translate(i * seg + seg / 2, 0, z);
      geos.push(g);
    }
  }
  const out = mergeGeometries(geos, false)!;
  geos.forEach((g) => g.dispose());
  return out;
}

function trussMesh(a: V3, b: V3, w: number, material: THREE.Material): THREE.Mesh {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const dir = vb.clone().sub(va);
  const m = new THREE.Mesh(trussGeo(dir.length(), w), material);
  m.position.copy(va);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir.normalize());
  return m;
}

function figureGeo(armsUp: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    new THREE.BoxGeometry(0.46, 0.6, 0.3).translate(0, 0.3, 0).toNonIndexed(),
    new THREE.OctahedronGeometry(0.15).scale(1, 1.15, 1).translate(0, 0.8, 0),
  ];
  if (armsUp) {
    parts.push(new THREE.BoxGeometry(0.09, 0.55, 0.09).translate(0, 0.27, 0).rotateZ(0.35).translate(-0.2, 0.55, 0).toNonIndexed());
    parts.push(new THREE.BoxGeometry(0.09, 0.55, 0.09).translate(0, 0.27, 0).rotateZ(-0.35).translate(0.2, 0.55, 0).toNonIndexed());
  }
  const g = mergeGeometries(parts, false)!;
  parts.forEach((p) => p.dispose());
  return g;
}

/** Angle ranges (lathe phi, 0 = +z) covered by the stands. */
const STAND_ARCS: [number, number][] = [
  [GAP / 2, Math.PI - GAP],
  [Math.PI + GAP / 2, Math.PI - GAP],
];

// ------------------------------------------------------------------ arena

export const esports: ArenaDef = {
  id: 'esports',
  name: 'Chess Arena',
  tagline: 'Grand final under the lights — the crowd is watching.',
  exposure: 0.92,
  bloom: { strength: 0.42, radius: 0.5, threshold: 0.9 },
  vignette: 0.6,
  ui: {
    accent: '#1fe4ff', accent2: '#ff2bd6', panel: 'rgba(7,9,24,0.82)', panelBorder: 'rgba(31,228,255,0.4)',
    text: '#eafcff', muted: '#8ea6c8', font: '"Inter", system-ui, sans-serif', titleFont: '"Orbitron", "Inter", sans-serif',
    backdrop: 'radial-gradient(ellipse at 50% 110%, rgba(255,43,214,0.45) 0%, rgba(0,0,0,0) 45%), radial-gradient(ellipse at 50% 20%, #1b1f6b 0%, #0a0a26 50%, #03030c 100%)',
  },
  board: {
    light: { style: 'glass', color: '#cbd4e2', color2: '#a9b7cc', scale: 0.8 },
    dark: { style: 'glass', color: '#0a0f24', color2: '#1a2556', scale: 0.8 },
    frame: { style: 'solid', color: '#11131d', scale: 2 },
    frameRoughness: 0.28,
    frameMetalness: 0.55,
    inlay: CYAN,
    roughness: 0.1,
    clearcoat: 1,
    metalness: 0.05,
    ledGrid: '#1aa8ff',
    coord: 'rgba(140,240,255,0.95)',
    marker: '#ff3fd8',
    lastMove: '#20d8ff',
  },
  captureFx: {
    sprite: 'spark', colors: [CYAN, MAGENTA, '#ffffff', VIOLET, '#8ff7ff'], size: [0.06, 0.15], additive: true,
    burstCount: 130, speed: 5.6, gravity: -6.5, spin: 6, life: [0.7, 1.5], upward: 0.75, drag: 1.7,
  },
  build(ctx) {
    const q = ctx.quality;
    const root = new THREE.Group();
    root.name = 'arena-esports';
    const R = rng(7);
    const uTime = { value: 0 };

    // ---------------------------------------------------------------- materials
    const blackGloss = mat('#07080d', { roughness: 0.22, metalness: 0.7 });
    const darkMetal = mat('#1c1f2a', { roughness: 0.38, metalness: 0.85 });
    const trussMat = mat('#3a3f4c', { roughness: 0.35, metalness: 0.9 });
    const standMat = mat('#0b0c14', { roughness: 0.85, metalness: 0.1, side: THREE.DoubleSide });
    const crowdMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.75, metalness: 0.05 });
    const stageLed = ledFloorMaterial(uTime, { base: '#05060c', cell: 0.7, line: 0.045, intensity: 0.7, colA: CYAN, colB: VIOLET, wave: 1.0, key: 'stage' });
    const floorLed = ledFloorMaterial(uTime, { base: '#040509', cell: 2.0, line: 0.025, intensity: 0.22, colA: VIOLET, colB: MAGENTA, wave: 0.6, key: 'floor' });
    const cyanGlow = glow(CYAN, 2.4);
    const magGlow = glow(MAGENTA, 2.4);
    const violetGlow = glow(VIOLET, 1.8);
    const monitorGlow = glow('#3b6cff', 1.3);
    const backdropMat = mat('#06070c', { roughness: 0.9 });
    const tunnelMat = mat('#020205', { roughness: 1 });

    const statics = new THREE.Group();
    statics.name = 'esports-static';

    // ----------------------------------------------------------- floor & stage
    const floor = mesh(new THREE.CircleGeometry(70, 64).rotateX(-Math.PI / 2), floorLed, [0, FLOOR, 0]);
    floor.receiveShadow = true;
    floor.userData.keep = true;
    root.add(floor);

    // Hexagonal stage with a stepped skirt and neon edge strips.
    const stage = mesh(new THREE.CylinderGeometry(STAGE_R, STAGE_R, STAGE_TOP - FLOOR, 6, 1, false), blackGloss, [0, (STAGE_TOP + FLOOR) / 2, 0]);
    statics.add(stage);
    const stageTop = mesh(new THREE.CircleGeometry(STAGE_R - 0.02, 6).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), stageLed, [0, STAGE_TOP + 0.01, 0]);
    stageTop.receiveShadow = true;
    stageTop.userData.keep = true;
    root.add(stageTop);
    statics.add(mesh(new THREE.CylinderGeometry(STAGE_R + 1.3, STAGE_R + 1.3, 0.9, 6), darkMetal, [0, FLOOR + 0.45, 0]));
    statics.add(mesh(new THREE.CylinderGeometry(STAGE_R + 0.06, STAGE_R + 0.06, 0.07, 6, 1, true), cyanGlow, [0, STAGE_TOP - 0.06, 0]));
    statics.add(mesh(new THREE.CylinderGeometry(STAGE_R + 0.06, STAGE_R + 0.06, 0.05, 6, 1, true), magGlow, [0, (STAGE_TOP + FLOOR) / 2 + 0.35, 0]));
    statics.add(mesh(new THREE.CylinderGeometry(STAGE_R + 1.36, STAGE_R + 1.36, 0.05, 6, 1, true), violetGlow, [0, FLOOR + 0.86, 0]));

    // Board podium: chamfered square, top exactly at -0.38, cyan light line around the lip.
    const P = 5.55, C = 0.9;
    const oct: [number, number][] = [[-P + C, -P], [P - C, -P], [P, -P + C], [P, P - C], [P - C, P], [-P + C, P], [-P, P - C], [-P, -P + C]];
    const podiumH = -0.38 - STAGE_TOP;
    const podium = mesh(extrude(oct, podiumH, 0).rotateX(Math.PI / 2), blackGloss, [0, -0.38 - podiumH / 2, 0]);
    statics.add(podium);
    const lip: [number, number][] = oct.map(([x, z]) => [x * 1.012, z * 1.012]);
    const lipMesh = mesh(extrude(lip, 0.06, 0).rotateX(Math.PI / 2), cyanGlow, [0, -0.47, 0]);
    statics.add(lipMesh);
    const base: [number, number][] = oct.map(([x, z]) => [x * 1.08, z * 1.08]);
    statics.add(mesh(extrude(base, 0.22, 0).rotateX(Math.PI / 2), darkMetal, [0, STAGE_TOP + 0.11, 0]));
    statics.add(mesh(extrude(base.map(([x, z]) => [x * 1.003, z * 1.003]), 0.035, 0).rotateX(Math.PI / 2), magGlow, [0, STAGE_TOP + 0.1, 0]));

    // ---------------------------------------------------------- player desks
    for (const sx of [-1, 1]) {
      const d = new THREE.Group();
      d.position.set(sx * 11.6, STAGE_TOP, 0);
      d.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2; // front (+z local) faces the board
      const team = sx > 0 ? magGlow : cyanGlow;
      d.add(mesh(boxUp(4.2, 0.72, 1.3), blackGloss, [0, 0, 0]));
      d.add(mesh(box(4.3, 0.06, 1.4), darkMetal, [0, 0.75, 0]));
      d.add(mesh(box(4.0, 0.08, 0.02), team, [0, 0.52, 0.66]));
      d.add(mesh(box(4.0, 0.04, 0.02), team, [0, 0.12, 0.66]));
      // Monitor (back towards the board, screen towards the player).
      d.add(mesh(boxUp(0.08, 0.35, 0.08), darkMetal, [0, 0.78, -0.2]));
      d.add(mesh(box(1.9, 0.95, 0.07), darkMetal, [0, 1.55, -0.2]));
      d.add(mesh(box(1.8, 0.86, 0.01), monitorGlow, [0, 1.55, -0.24]));
      d.add(mesh(box(0.5, 0.06, 0.01), team, [0, 1.55, -0.16]));
      // Gaming chair behind the desk.
      const chair = new THREE.Group();
      chair.position.set(0, 0, -1.35);
      chair.add(mesh(cyl(0.35, 0.35, 0.06, 10), darkMetal, [0, 0.05, 0]));
      chair.add(mesh(cyl(0.05, 0.05, 0.42, 6), darkMetal, [0, 0.05, 0]));
      chair.add(mesh(boxUp(0.62, 0.14, 0.6), blackGloss, [0, 0.47, 0]));
      chair.add(mesh(boxUp(0.6, 1.0, 0.14), blackGloss, [0, 0.6, -0.3]));
      chair.add(mesh(boxUp(0.05, 0.9, 0.02), team, [-0.2, 0.65, -0.22]));
      chair.add(mesh(boxUp(0.05, 0.9, 0.02), team, [0.2, 0.65, -0.22]));
      d.add(chair);
      statics.add(d);
    }

    // -------------------------------------------------------------- stands
    const yRow = (i: number) => FLOOR + 1.3 + i * RISE;
    const profile: [number, number][] = [[STAND_R0, FLOOR], [STAND_R0, yRow(0)]];
    for (let i = 0; i < ROWS; i++) {
      const r = STAND_R0 + i * TREAD;
      profile.push([r + TREAD, yRow(i)]);
      if (i < ROWS - 1) profile.push([r + TREAD, yRow(i + 1)]);
    }
    const backR = STAND_R0 + ROWS * TREAD;
    profile.push([backR, yRow(ROWS - 1) + 2.2], [backR + 0.6, yRow(ROWS - 1) + 2.2], [backR + 0.6, FLOOR]);
    for (const [start, len] of STAND_ARCS) {
      statics.add(mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 56, start, len), standMat));
    }
    // Front barrier with a scrolling LED ribbon, plus a top fascia ribbon.
    const ribbonTex = ribbonTexture();
    ribbonTex.repeat.set(-5, 1);
    const ribbonTex2 = ribbonTex.clone();
    ribbonTex2.repeat.set(-8, 1);
    ribbonTex2.needsUpdate = true;
    const ribbonMat = new THREE.MeshBasicMaterial({ map: ribbonTex, color: new THREE.Color(1.5, 1.5, 1.5), side: THREE.BackSide, fog: false });
    const ribbonMat2 = new THREE.MeshBasicMaterial({ map: ribbonTex2, color: new THREE.Color(1.2, 1.2, 1.2), side: THREE.BackSide, fog: false });
    const ribbons: THREE.Mesh[] = [];
    for (const [start, len] of STAND_ARCS) {
      const r1 = mesh(new THREE.CylinderGeometry(STAND_R0 - 0.06, STAND_R0 - 0.06, 0.9, 64, 1, true, start, len), ribbonMat, [0, FLOOR + 0.75, 0]);
      const r2 = mesh(new THREE.CylinderGeometry(backR - 0.05, backR - 0.05, 1.1, 64, 1, true, start, len), ribbonMat2, [0, yRow(ROWS - 1) + 1.6, 0]);
      r1.userData.keep = r2.userData.keep = true;
      ribbons.push(r1, r2);
      root.add(r1, r2);
    }

    // ---------------------------------------------------------------- crowd
    const seated: { p: V3; r: V3; s: V3 }[] = [];
    const cheering: { p: V3; r: V3; s: V3 }[] = [];
    const seatedCol: string[] = [];
    const cheerCol: string[] = [];
    const lightPos: number[] = [];
    const lightCol: number[] = [];
    const lightPhase: number[] = [];
    const tones = ['#262a3a', '#30334a', '#1e2130', '#3a3448', '#2a3042', '#463a52', '#2c3a4e'];
    const spacing = 0.92 / Math.max(0.55, q.detail);
    const lightPalette = [new THREE.Color('#ffffff'), new THREE.Color('#cfe8ff'), new THREE.Color(CYAN), new THREE.Color(MAGENTA), new THREE.Color('#b9ff6a')];
    for (let i = 0; i < ROWS; i++) {
      const r = STAND_R0 + i * TREAD + TREAD * 0.55;
      const y = yRow(i);
      for (const [start, len] of STAND_ARCS) {
        const n = Math.floor((len * r) / spacing);
        for (let k = 0; k < n; k++) {
          if (R() < 0.08) continue; // empty seat
          const phi = start + (k + 0.5 + (R() - 0.5) * 0.35) * (len / n);
          const x = Math.sin(phi) * r, z = Math.cos(phi) * r;
          const face = Math.atan2(-x, -z) + (R() - 0.5) * 0.5;
          const sc = 0.9 + R() * 0.25;
          const t = { p: [x, y, z] as V3, r: [0, face, 0] as V3, s: [sc, sc * (0.92 + R() * 0.18), sc] as V3 };
          const col = tones[Math.floor(R() * tones.length)];
          if (R() < 0.12) { cheering.push(t); cheerCol.push(col); } else { seated.push(t); seatedCol.push(col); }
          if (R() < 0.2) {
            const c = lightPalette[Math.floor(R() * lightPalette.length)];
            lightPos.push(x * 0.985, y + 0.95 + R() * 0.5, z * 0.985);
            lightCol.push(c.r, c.g, c.b);
            lightPhase.push(R() * 100);
          }
        }
      }
    }
    const crowdA = instanced(figureGeo(false), crowdMat, seated, seatedCol);
    const crowdB = instanced(figureGeo(true), crowdMat, cheering, cheerCol);
    crowdA.name = 'crowd'; crowdB.name = 'crowd-cheer';
    root.add(crowdA, crowdB);
    const cheerBase = cheering.map((t) => t.p[1]);
    const cheerPhase = cheering.map(() => R() * Math.PI * 2);

    // Phone lights & glow sticks: twinkling points.
    const dotTex = radialSprite();
    const lgeo = new THREE.BufferGeometry();
    lgeo.setAttribute('position', new THREE.Float32BufferAttribute(lightPos, 3));
    lgeo.setAttribute('aColor', new THREE.Float32BufferAttribute(lightCol, 3));
    lgeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(lightPhase, 1));
    const uViewH = { value: 800 };
    const sparkleMat = new THREE.ShaderMaterial({
      uniforms: { uTime, uViewH, uMap: { value: dotTex } },
      vertexShader: /* glsl */ `
        attribute vec3 aColor; attribute float aPhase;
        uniform float uTime, uViewH;
        varying vec3 vC; varying float vA;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float s = sin(uTime * (0.6 + fract(aPhase) * 1.2) + aPhase);
          vA = 0.15 + 0.85 * smoothstep(0.35, 0.95, s);
          gl_PointSize = 0.2 * projectionMatrix[1][1] * 0.5 * uViewH / max(0.5, -mv.z);
          vC = aColor;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; varying vec3 vC; varying float vA;
        void main() {
          float a = texture2D(uMap, gl_PointCoord).a * vA;
          if (a < 0.01) discard;
          gl_FragColor = vec4(vC * a * 2.2, 1.0);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const sparkles = new THREE.Points(lgeo, sparkleMat);
    sparkles.frustumCulled = false;
    root.add(sparkles);

    // --------------------------------------------------------- giant screens
    const screenTexA = screenTexture(false);
    const screenTexB = screenTexture(true);
    const screens: THREE.MeshBasicMaterial[] = [];
    const sweeps: THREE.Mesh[] = [];
    const sweepTex = (() => {
      const c = document.createElement('canvas');
      c.width = 128; c.height = 8;
      const g = c.getContext('2d')!;
      const gr = g.createLinearGradient(0, 0, 128, 0);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 8);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })();
    const SW = 27, SH = 13.5, SR = 36, SY = 8.4;
    for (const side of [-1, 1]) {
      const g = new THREE.Group();
      g.position.set(0, 0, side * SR);
      g.rotation.y = side > 0 ? Math.PI : 0;
      // Backdrop wall with vertical light bars.
      g.add(mesh(boxUp(44, 22, 0.6), backdropMat, [0, FLOOR, -2.5]));
      for (let k = -5; k <= 5; k++) {
        if (Math.abs(k) < 3) continue;
        g.add(mesh(boxUp(0.18, 16, 0.1), k % 2 ? cyanGlow : violetGlow, [k * 3.6, FLOOR + 2, -2.1]));
      }
      // Screen frame + bezel glow.
      g.add(mesh(box(SW + 1.2, SH + 1.2, 0.5), darkMetal, [0, SY, -0.3]));
      g.add(mesh(box(SW + 0.5, SH + 0.5, 0.05), side > 0 ? magGlow : cyanGlow, [0, SY, -0.02]));
      const sm = new THREE.MeshBasicMaterial({ map: side > 0 ? screenTexB : screenTexA, color: new THREE.Color(1.15, 1.15, 1.15), fog: false });
      screens.push(sm);
      const scr = mesh(new THREE.PlaneGeometry(SW, SH), sm, [0, SY, 0.02]);
      scr.userData.keep = true;
      g.add(scr);
      const sweep = mesh(new THREE.PlaneGeometry(SW * 0.25, SH), new THREE.MeshBasicMaterial({
        map: sweepTex, color: new THREE.Color(0.35, 0.5, 0.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
      }), [0, SY, 0.05]);
      sweep.userData.keep = true;
      sweeps.push(sweep);
      g.add(sweep);
      // Stage entrance below the screen: glowing tunnel mouth.
      g.add(mesh(boxUp(8, 3.6, 0.4), tunnelMat, [0, FLOOR, -0.4]));
      g.add(mesh(boxUp(8.4, 0.12, 0.1), side > 0 ? magGlow : cyanGlow, [0, FLOOR + 3.6, -0.15]));
      // Truss towers either side of the screen + header truss.
      for (const tx of [-SW / 2 - 2.2, SW / 2 + 2.2]) g.add(trussMesh([tx, FLOOR, 0.3], [tx, SY + SH / 2 + 2.2, 0.3], 0.8, trussMat));
      g.add(trussMesh([-SW / 2 - 2.6, SY + SH / 2 + 1.8, 0.3], [SW / 2 + 2.6, SY + SH / 2 + 1.8, 0.3], 0.8, trussMat));
      statics.add(g);
    }

    // --------------------------------------------------- overhead truss ring
    const TR = 28, TY = 16; // hex apothem ≈ 24.2 → outside the orbit-camera sphere (r 22)
    const ringPts: THREE.Vector3[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      ringPts.push(new THREE.Vector3(Math.sin(a) * TR, TY, Math.cos(a) * TR));
    }
    for (let i = 0; i < 6; i++) {
      const a = ringPts[i], b = ringPts[(i + 1) % 6];
      statics.add(trussMesh([a.x, a.y, a.z], [b.x, b.y, b.z], 0.9, trussMat));
    }
    // Hanging cables.
    const cablePts: number[] = [];
    for (const p of ringPts) cablePts.push(p.x, p.y, p.z, p.x * 1.05, 40, p.z * 1.05);
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(cablePts, 3));
    root.add(new THREE.LineSegments(cg, new THREE.LineBasicMaterial({ color: '#2a2e3a' })));

    // ------------------------------------------------------- moving beams
    // All beams/fixtures/lenses/pools are instanced: 4 draw calls for 12 moving heads.
    const beamGeo = new THREE.CylinderGeometry(0.005, 0.1, 1, 20, 1, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2);
    const fixtureGeo = new THREE.CylinderGeometry(0.32, 0.4, 0.7, 10).rotateX(Math.PI / 2);
    const lensGeo = new THREE.CircleGeometry(0.28, 12).translate(0, 0, 0.36);
    const poolGeo = new THREE.PlaneGeometry(5.5, 5.5).rotateX(-Math.PI / 2);
    const poolTex = radialSprite();
    interface Beam { base: THREE.Vector3; kind: 'down' | 'up'; phase: number; speed: number; color: THREE.Color; pool: number }
    const beams: Beam[] = [];
    const beamCols = [CYAN, MAGENTA, VIOLET, '#e8f4ff'];
    ringPts.forEach((p, i) => beams.push({ base: p.clone().setY(TY - 0.8), kind: 'down', phase: i * 1.7, speed: 0.12 + R() * 0.1, color: new THREE.Color(beamCols[i % 4]), pool: i }));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      beams.push({
        base: new THREE.Vector3(Math.sin(a) * (STAGE_R + 2.2), FLOOR + 0.5, Math.cos(a) * (STAGE_R + 2.2)),
        kind: 'up', phase: i * 2.3 + 0.5, speed: 0.1 + R() * 0.1, color: new THREE.Color(beamCols[(i + 1) % 4]), pool: -1,
      });
    }
    const nb = beams.length;
    const beamMat = beamMaterial();
    const beamIM = new THREE.InstancedMesh(beamGeo, beamMat, nb);
    const fixtureIM = new THREE.InstancedMesh(fixtureGeo, darkMetal, nb);
    const lensIM = new THREE.InstancedMesh(lensGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5, 5) }), nb);
    const poolIM = new THREE.InstancedMesh(poolGeo, new THREE.MeshBasicMaterial({
      map: poolTex, color: new THREE.Color(0.5, 0.5, 0.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }), 6);
    beamIM.frustumCulled = fixtureIM.frustumCulled = lensIM.frustumCulled = poolIM.frustumCulled = false;
    beamIM.renderOrder = 5; poolIM.renderOrder = 4;
    beams.forEach((b, i) => {
      beamIM.setColorAt(i, b.color);
      lensIM.setColorAt(i, b.color);
      if (b.pool >= 0) poolIM.setColorAt(b.pool, b.color);
    });
    root.add(beamIM, fixtureIM, lensIM, poolIM);
    const tmpV = new THREE.Vector3();
    const tmpC = new THREE.Color();
    const dummy = new THREE.Object3D();
    const aimBeams = (time: number) => {
      beams.forEach((b, i) => {
        const t = time * b.speed + b.phase;
        const a0 = Math.atan2(b.base.x, b.base.z);
        if (b.kind === 'down') {
          // Sweep across the stage ring and the front rows; never into the board's clear zone.
          const rr = 13.5 + Math.sin(t * 1.3) * 3.5;
          const aa = a0 + Math.sin(t) * 0.55;
          tmpV.set(Math.sin(aa) * rr, STAGE_TOP, Math.cos(aa) * rr);
          dummy.position.set(tmpV.x, rr > STAGE_R ? FLOOR + 0.02 : STAGE_TOP + 0.03, tmpV.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          poolIM.setMatrixAt(b.pool, dummy.matrix);
        } else {
          const aa = a0 + Math.sin(t) * 0.9;
          const tilt = 0.35 + 0.25 * Math.sin(t * 0.7 + 1);
          tmpV.set(b.base.x + Math.sin(aa) * 10 * tilt, b.base.y + 20, b.base.z + Math.cos(aa) * 10 * tilt);
        }
        dummy.position.copy(b.base);
        dummy.scale.setScalar(1);
        dummy.lookAt(tmpV);
        dummy.updateMatrix();
        fixtureIM.setMatrixAt(i, dummy.matrix);
        lensIM.setMatrixAt(i, dummy.matrix);
        const len = b.kind === 'up' ? 42 : 34;
        dummy.scale.set(len * (b.kind === 'up' ? 0.8 : 1), len * (b.kind === 'up' ? 0.8 : 1), len);
        dummy.updateMatrix();
        beamIM.setMatrixAt(i, dummy.matrix);
        const fade = (b.kind === 'up' ? 0.3 : 0.36) * (0.8 + 0.2 * Math.sin(time * 1.7 + b.phase * 3));
        beamIM.setColorAt(i, tmpC.copy(b.color).multiplyScalar(fade));
      });
      beamIM.instanceMatrix.needsUpdate = fixtureIM.instanceMatrix.needsUpdate = lensIM.instanceMatrix.needsUpdate = true;
      poolIM.instanceMatrix.needsUpdate = true;
      if (beamIM.instanceColor) beamIM.instanceColor.needsUpdate = true;
    };
    aimBeams(0);

    // Floor-level fog-machine haze glow behind the screens (soft additive cards).
    const hazeMat = new THREE.MeshBasicMaterial({ map: poolTex, color: new THREE.Color(VIOLET).multiplyScalar(0.25), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    for (const side of [-1, 1]) {
      const h = mesh(new THREE.PlaneGeometry(60, 14), hazeMat, [0, FLOOR + 3, side * 33]);
      h.rotation.y = side > 0 ? Math.PI : 0;
      h.userData.keep = true;
      root.add(h);
    }

    const merged = mergeStatic(statics, { receiveShadow: true });
    root.add(merged);

    // ------------------------------------------------------------------ lights
    const key = keyLight(q, '#e8f0ff', 2.1, [2.5, 12, 6]);
    root.add(key, key.target);
    root.add(new THREE.HemisphereLight('#4a4fa8', '#0a0816', 0.25));
    const spotA = new THREE.SpotLight(CYAN, 170, 40, 0.42, 0.7, 1.6);
    spotA.position.set(-13, 15, 8);
    const spotB = new THREE.SpotLight(MAGENTA, 170, 40, 0.42, 0.7, 1.6);
    spotB.position.set(13, 15, -8);
    root.add(spotA, spotA.target, spotB, spotB.target);
    const crowdWash = new THREE.PointLight('#6a4dff', 260, 70, 1.4);
    crowdWash.position.set(0, 13, 0);
    root.add(crowdWash);

    // --------------------------------------------------------------- particles
    const haze = new ParticleSystem({
      sprite: 'dot', colors: ['#9fdcff', '#c7a8ff', '#ffffff'], size: [0.05, 0.11], additive: true, opacity: 0.4,
      count: Math.round(260 * q.particleScale), volume: { min: [-26, -2, -26], max: [26, 14, 26] },
      velocity: [0.08, 0.04, 0.02], velocityJitter: 0.06, sway: 0.1, swayFreq: 0.3, twinkle: true,
    }, 'ambient');
    root.add(haze.points);

    const environment = buildEnvironment(ctx.pmrem,
      { top: '#06061a', horizon: '#1a1648', bottom: '#040409', softness: 0.5 },
      [
        { color: '#eaf4ff', intensity: 4, position: [0, 14, 4], size: [10, 3] },
        { color: CYAN, intensity: 3.2, position: [-14, 5, 6], size: [10, 1.2] },
        { color: MAGENTA, intensity: 3.2, position: [14, 5, -6], size: [10, 1.2] },
        { color: '#6a4dff', intensity: 2, position: [0, 6, -18], size: [16, 7] },
        { color: '#3fb8ff', intensity: 1.6, position: [0, 6, 18], size: [16, 7] },
      ]);

    const drawSize = new THREE.Vector2();
    const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), e = new THREE.Euler(), pv = new THREE.Vector3(), sv = new THREE.Vector3();
    return baseInstance({
      root, environment,
      background: new THREE.Color('#030309'),
      fog: new THREE.FogExp2('#06061a', 0.011),
      keyLight: key,
      update(dt, time) {
        uTime.value = time;
        ctx.renderer.getDrawingBufferSize(drawSize);
        uViewH.value = drawSize.y;
        haze.update(dt, time);
        aimBeams(time);
        spotA.target.position.set(Math.sin(time * 0.31) * 3, 0, Math.cos(time * 0.23) * 2.5);
        spotB.target.position.set(Math.sin(time * 0.27 + 2) * 3, 0, Math.cos(time * 0.35 + 1) * 2.5);
        ribbonTex.offset.x = (time * 0.035) % 1;
        ribbonTex2.offset.x = (-time * 0.02) % 1;
        sweeps.forEach((s, i) => { s.position.x = (((time * 0.12 + i * 0.5) % 1) - 0.5) * SW * 1.1; });
        const pulse = 1.1 + Math.sin(time * 1.3) * 0.06;
        for (const s of screens) s.color.setScalar(pulse);
        crowdWash.intensity = 130 + Math.sin(time * 0.9) * 25;
        // Cheering fans bounce.
        for (let i = 0; i < cheering.length; i++) {
          const t = cheering[i];
          const bounce = Math.max(0, Math.sin(time * 3.2 + cheerPhase[i])) * 0.16;
          e.set(0, t.r[1], 0); qq.setFromEuler(e);
          m4.compose(pv.set(t.p[0], cheerBase[i] + bounce, t.p[2]), qq, sv.set(...t.s));
          crowdB.setMatrixAt(i, m4);
        }
        crowdB.instanceMatrix.needsUpdate = true;
      },
      onDispose() {
        haze.dispose();
        lgeo.dispose(); sparkleMat.dispose(); dotTex.dispose(); poolTex.dispose(); sweepTex.dispose();
        ribbonTex.dispose(); ribbonTex2.dispose(); screenTexA.dispose(); screenTexB.dispose();
        beamGeo.dispose(); fixtureGeo.dispose(); lensGeo.dispose(); poolGeo.dispose();
      },
    });
  },
};
