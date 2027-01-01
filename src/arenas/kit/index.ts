// Arena building kit: materials, sky, environment maps, lights, primitives, merging.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { QualityProfile } from '../../app/quality';
import { surfaceTextures, type PatternSpec } from '../../render/textures/procedural';

// ------------------------------------------------------------------ materials
export interface MatOpts {
  roughness?: number;
  metalness?: number;
  emissive?: string;
  emissiveIntensity?: number;
  flat?: boolean;
  side?: THREE.Side;
  pattern?: PatternSpec;
  /** World units covered by one texture tile (for patterned materials). */
  tile?: number;
  transparent?: boolean;
  opacity?: number;
  fog?: boolean;
  envMapIntensity?: number;
}

/** MeshStandardMaterial factory. Arenas own their materials (disposed with the arena). */
export function mat(color: string, o: MatOpts = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness: o.roughness ?? 0.8,
    metalness: o.metalness ?? 0,
    flatShading: o.flat ?? false,
    side: o.side ?? THREE.FrontSide,
    transparent: o.transparent ?? false,
    opacity: o.opacity ?? 1,
    fog: o.fog ?? true,
  });
  if (o.envMapIntensity !== undefined) m.envMapIntensity = o.envMapIntensity;
  if (o.emissive) { m.emissive.set(o.emissive); m.emissiveIntensity = o.emissiveIntensity ?? 1; }
  if (o.pattern) {
    const t = surfaceTextures(o.pattern, 512, 4);
    const map = t.map.clone();
    const bump = t.bump.clone();
    const rep = 1 / (o.tile ?? 4);
    map.repeat.set(rep, rep); bump.repeat.set(rep, rep);
    map.needsUpdate = bump.needsUpdate = true;
    m.map = map; m.bumpMap = bump; m.bumpScale = 1;
    m.color.set('#ffffff');
  }
  return m;
}

/** Unlit glowing material (windows, LEDs, portals). Values > 1 bloom. */
export function glow(color: string, intensity = 2, o: { transparent?: boolean; opacity?: number; additive?: boolean; fog?: boolean } = {}) {
  const c = new THREE.Color(color).multiplyScalar(intensity);
  return new THREE.MeshBasicMaterial({
    color: c, toneMapped: false, transparent: o.transparent ?? false, opacity: o.opacity ?? 1,
    blending: o.additive ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: !o.additive, fog: o.fog ?? false,
  });
}

// ----------------------------------------------------------------- sky & env
export interface SkyOpts {
  top: string;
  horizon: string;
  bottom: string;
  sunDir?: THREE.Vector3;
  sunColor?: string;
  sunSize?: number;
  sunGlow?: number;
  /** Height of the horizon band (0 = sharp). */
  softness?: number;
  radius?: number;
}

export function skyDome(o: SkyOpts): THREE.Mesh {
  const geo = new THREE.SphereGeometry(o.radius ?? 400, 48, 24);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(o.top) },
      uHorizon: { value: new THREE.Color(o.horizon) },
      uBottom: { value: new THREE.Color(o.bottom) },
      uSunDir: { value: (o.sunDir ?? new THREE.Vector3(0, 1, 0)).clone().normalize() },
      uSunColor: { value: new THREE.Color(o.sunColor ?? '#ffffff') },
      uSunSize: { value: o.sunSize ?? 0 },
      uSunGlow: { value: o.sunGlow ?? 0 },
      uSoft: { value: o.softness ?? 0.35 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop, uHorizon, uBottom, uSunDir, uSunColor;
      uniform float uSunSize, uSunGlow, uSoft;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = h > 0.0 ? mix(uHorizon, uTop, pow(smoothstep(0.0, 1.0, h / max(0.01, uSoft)), 0.7))
                           : mix(uHorizon, uBottom, smoothstep(0.0, 0.25, -h));
        float s = max(0.0, dot(d, uSunDir));
        col += uSunColor * (smoothstep(1.0 - uSunSize, 1.0 - uSunSize * 0.6, s) * 4.0 + pow(s, 12.0) * uSunGlow);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, m);
  mesh.name = 'sky';
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

export function starField(count: number, radius = 380, minY = 0.05, size = 1.4, color = '#ffffff'): THREE.Points {
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const v = new THREE.Vector3().randomDirection();
    v.y = Math.abs(v.y) * (1 - minY) + minY;
    v.normalize().multiplyScalar(radius);
    pos.set([v.x, v.y, v.z], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ color, size, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.9, depthWrite: false });
  const p = new THREE.Points(g, m);
  p.name = 'stars';
  return p;
}

export interface EnvPanel { color: string; intensity: number; position: [number, number, number]; size: [number, number] }

/** Build a PMREM environment from a gradient sky + emissive light cards (studio-style reflections). */
export function buildEnvironment(pmrem: THREE.PMREMGenerator, sky: SkyOpts, panels: EnvPanel[] = []): THREE.Texture {
  const scene = new THREE.Scene();
  const dome = skyDome({ ...sky, radius: 50 });
  // The env bake must stay linear: strip tone mapping/colorspace from the sky shader.
  const sm = dome.material as THREE.ShaderMaterial;
  sm.fragmentShader = sm.fragmentShader.replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', '');
  // Tame the sun disc in reflections: at full strength it blooms into a glare blob on glossy boards.
  (sm.uniforms.uSunColor.value as THREE.Color).multiplyScalar(0.22);
  sm.uniforms.uSunGlow.value = (sm.uniforms.uSunGlow.value as number) * 0.5;
  scene.add(dome);
  const disposables: { dispose(): void }[] = [dome.geometry, sm];
  for (const p of panels) {
    const g = new THREE.PlaneGeometry(p.size[0], p.size[1]);
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(p.color).multiplyScalar(p.intensity), side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(...p.position);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
    disposables.push(g, m);
  }
  const rt = pmrem.fromScene(scene, 0.03);
  for (const d of disposables) d.dispose();
  // Keep a handle on the render target: disposing only its texture leaves the GPU target alive.
  rt.texture.userData.renderTarget = rt;
  return rt.texture;
}

// --------------------------------------------------------------------- lights
export function keyLight(q: QualityProfile, color: string, intensity: number, dir: [number, number, number]): THREE.DirectionalLight {
  const l = new THREE.DirectionalLight(color, intensity);
  l.position.set(...dir).normalize().multiplyScalar(18);
  l.target.position.set(0, 0, 0);
  l.castShadow = q.shadows;
  l.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
  const c = l.shadow.camera;
  c.left = -6.5; c.right = 6.5; c.top = 6.5; c.bottom = -6.5; c.near = 4; c.far = 40;
  l.shadow.bias = -0.0004;
  l.shadow.normalBias = 0.02;
  l.shadow.radius = 4;
  l.name = 'key';
  return l;
}

// ----------------------------------------------------------------- primitives
export type V3 = [number, number, number];

export function mesh(geo: THREE.BufferGeometry, material: THREE.Material, pos: V3 = [0, 0, 0], rotY = 0, scale?: V3): THREE.Mesh {
  const m = new THREE.Mesh(geo, material);
  m.position.set(...pos);
  m.rotation.y = rotY;
  if (scale) m.scale.set(...scale);
  return m;
}

export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
/** Box whose base sits at y=0. */
export const boxUp = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
export const cyl = (rt: number, rb: number, h: number, seg = 16, open = false) =>
  new THREE.CylinderGeometry(rt, rb, h, seg, 1, open).translate(0, h / 2, 0);
export const cone = (r: number, h: number, seg = 16) => new THREE.ConeGeometry(r, h, seg).translate(0, h / 2, 0);
export const pyramid = (base: number, h: number) =>
  new THREE.ConeGeometry(base / Math.SQRT2, h, 4, 1).rotateY(Math.PI / 4).translate(0, h / 2, 0);
export const sphere = (r: number, ws = 16, hs = 12) => new THREE.SphereGeometry(r, ws, hs);
export const dome = (r: number, ws = 24, hs = 10) => new THREE.SphereGeometry(r, ws, hs, 0, Math.PI * 2, 0, Math.PI / 2);

/** Lathe from [radius, height] pairs (good for domes, minarets, lanterns, roofs). */
export function lathe(points: [number, number][], segments = 24): THREE.LatheGeometry {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y)), segments);
}

/** Square-plan curved roof (pagoda / temple) via a 4-segment lathe. */
export function squareRoof(points: [number, number][]): THREE.BufferGeometry {
  const g = lathe(points, 4);
  g.rotateY(Math.PI / 4);
  // Lathe radius r at 4 segments produces a square with half-diagonal r; scale so r = half-width.
  g.scale(Math.SQRT2, 1, Math.SQRT2);
  return g;
}

/** Extruded arch: rectangular block with a round-headed opening, facing +z. */
export function archBlock(w: number, h: number, depth: number, openW: number, openH: number, seg = 12): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.lineTo(-w / 2, 0);
  const r = openW / 2;
  const hole = new THREE.Path();
  hole.moveTo(-r, 0);
  hole.lineTo(-r, openH - r);
  hole.absarc(0, openH - r, r, Math.PI, 0, true);
  hole.lineTo(r, 0);
  hole.lineTo(-r, 0);
  s.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: seg });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** Extrude an arbitrary 2D outline (x,y) by depth, centred on z. */
export function extrude(points: [number, number][], depth: number, bevel = 0): THREE.ExtrudeGeometry {
  const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, {
    depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 8,
  });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** Instanced copies of one geometry. */
export function instanced(geo: THREE.BufferGeometry, material: THREE.Material, transforms: { p: V3; r?: V3; s?: V3 }[], colors?: string[]): THREE.InstancedMesh {
  const im = new THREE.InstancedMesh(geo, material, transforms.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const pv = new THREE.Vector3(), sv = new THREE.Vector3();
  transforms.forEach((t, i) => {
    e.set(...(t.r ?? [0, 0, 0]));
    q.setFromEuler(e);
    m.compose(pv.set(...t.p), q, sv.set(...(t.s ?? [1, 1, 1])));
    im.setMatrixAt(i, m);
    if (colors) im.setColorAt(i, new THREE.Color(colors[i % colors.length]));
  });
  im.instanceMatrix.needsUpdate = true;
  if (im.instanceColor) im.instanceColor.needsUpdate = true;
  return im;
}

// -------------------------------------------------------------------- merging
function normGeo(g: THREE.BufferGeometry, matrix: THREE.Matrix4): THREE.BufferGeometry {
  const ng = g.index ? g.toNonIndexed() : g.clone();
  for (const k of Object.keys(ng.attributes)) if (!['position', 'normal', 'uv'].includes(k)) ng.deleteAttribute(k);
  if (!ng.attributes.normal) ng.computeVertexNormals();
  if (!ng.attributes.uv) ng.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(ng.attributes.position.count * 2), 2));
  ng.applyMatrix4(matrix);
  ng.clearGroups();
  return ng;
}

/**
 * Merge every plain Mesh under `group` into one mesh per material (keeps InstancedMesh,
 * Points and anything flagged `userData.keep`). Massive draw-call saving for static landmarks.
 */
export function mergeStatic(group: THREE.Group, opts: { castShadow?: boolean; receiveShadow?: boolean } = {}): THREE.Group {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const keep: THREE.Object3D[] = [];
  const srcGeos = new Set<THREE.BufferGeometry>();
  const walk = (o: THREE.Object3D) => {
    for (const child of o.children) {
      const m = child as THREE.Mesh;
      const keepIt = child.userData.keep || (child as THREE.InstancedMesh).isInstancedMesh ||
        (child as THREE.Points).isPoints || (child as THREE.Line).isLine || (child as THREE.Light).isLight ||
        (child as THREE.Sprite).isSprite || (m.isMesh && Array.isArray(m.material));
      if (keepIt) { keep.push(child); continue; }
      if (m.isMesh) {
        const local = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
        const arr = buckets.get(m.material as THREE.Material) ?? [];
        arr.push(normGeo(m.geometry, local));
        buckets.set(m.material as THREE.Material, arr);
        srcGeos.add(m.geometry);
      }
      walk(child);
    }
  };
  walk(group);
  const out = new THREE.Group();
  out.name = group.name;
  out.position.copy(group.position);
  out.quaternion.copy(group.quaternion);
  out.scale.copy(group.scale);
  for (const [material, geos] of buckets) {
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    const mm = new THREE.Mesh(merged, material);
    mm.castShadow = opts.castShadow ?? false;
    mm.receiveShadow = opts.receiveShadow ?? true;
    out.add(mm);
  }
  for (const k of keep) {
    // Re-parent preserving transform relative to the group.
    k.updateMatrixWorld(true);
    const local = new THREE.Matrix4().multiplyMatrices(inv, k.matrixWorld);
    k.removeFromParent();
    local.decompose(k.position, k.quaternion, k.scale);
    out.add(k);
  }
  for (const g of srcGeos) g.dispose();
  return out;
}

/** Dispose all geometries/materials/textures under an object. */
export function disposeTree(root: THREE.Object3D) {
  const seen = new Set<unknown>();
  root.traverse((o) => {
    // Shadow maps are GPU render targets that outlive the light unless explicitly disposed.
    const light = o as THREE.Light & { shadow?: THREE.LightShadow };
    if (light.isLight) { light.shadow?.dispose(); light.dispose(); }
    const m = o as THREE.Mesh;
    if (m.geometry && !seen.has(m.geometry)) { seen.add(m.geometry); m.geometry.dispose(); }
    const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
    for (const mt of mats) {
      if (seen.has(mt)) continue;
      seen.add(mt);
      for (const v of Object.values(mt)) {
        if (v && (v as THREE.Texture).isTexture && !seen.has(v)) { seen.add(v); (v as THREE.Texture).dispose(); }
      }
      if ((mt as THREE.ShaderMaterial).uniforms) {
        for (const u of Object.values((mt as THREE.ShaderMaterial).uniforms)) {
          const v = u.value as THREE.Texture;
          if (v && v.isTexture && !seen.has(v) && !v.userData?.shared) { seen.add(v); v.dispose(); }
        }
      }
      mt.dispose();
    }
  });
}

/** Deterministic RNG for repeatable layouts. */
export function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ring of positions around the board at `radius`, starting at `startAngle`. */
export function ringPositions(count: number, radius: number, startAngle = 0, jitter = 0, r = Math.random): { x: number; z: number; a: number }[] {
  const out = [];
  for (let i = 0; i < count; i++) {
    const a = startAngle + (i / count) * Math.PI * 2 + (r() - 0.5) * jitter;
    out.push({ x: Math.cos(a) * radius, z: Math.sin(a) * radius, a });
  }
  return out;
}

/** Standard arena instance scaffolding: sky dome, fog, env, key light. */
export function baseInstance(params: {
  root: THREE.Group;
  environment: THREE.Texture;
  background: THREE.Color | THREE.Texture | null;
  fog: THREE.Fog | THREE.FogExp2 | null;
  keyLight: THREE.DirectionalLight;
  update?: (dt: number, time: number) => void;
  onDispose?: () => void;
}) {
  return {
    root: params.root,
    environment: params.environment,
    background: params.background,
    fog: params.fog,
    keyLight: params.keyLight,
    update: params.update ?? (() => {}),
    dispose() {
      params.onDispose?.();
      disposeTree(params.root);
      const rt = params.environment.userData.renderTarget as THREE.WebGLRenderTarget | undefined;
      if (rt) rt.dispose(); else params.environment.dispose();
    },
  };
}
