// Point-sprite particle system: ambient (wrapping volume) and burst (lifetime) modes.
import * as THREE from 'three';
import { spriteTexture } from '../render/textures/procedural';

export type SpriteKind = 'dot' | 'petal' | 'ember' | 'square' | 'leaf' | 'spark' | 'rune';

export interface ParticlePreset {
  sprite: SpriteKind;
  colors: string[];
  /** World-size range. */
  size: [number, number];
  additive?: boolean;
  opacity?: number;
  /** Rotation speed (rad/s) range ±. */
  spin?: number;
  /** Horizontal sway amplitude and frequency (petals). */
  sway?: number;
  swayFreq?: number;
  twinkle?: boolean;
  // Ambient mode
  count?: number;
  volume?: { min: [number, number, number]; max: [number, number, number] };
  velocity?: [number, number, number];
  velocityJitter?: number;
  // Burst mode
  burstCount?: number;
  speed?: number;
  upward?: number;
  gravity?: number;
  drag?: number;
  life?: [number, number];
}

const VERT = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute float aAngle;
  attribute vec3 aColor;
  varying float vAlpha;
  varying float vAngle;
  varying vec3 vColor;
  uniform float uScale;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uScale / max(0.1, -mv.z);
    vAlpha = aAlpha; vAngle = aAngle; vColor = aColor;
  }
`;
const FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uOpacity;
  varying float vAlpha;
  varying float vAngle;
  varying vec3 vColor;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float c = cos(vAngle), s = sin(vAngle);
    p = mat2(c, -s, s, c) * p + 0.5;
    vec4 t = texture2D(uMap, p);
    float a = t.a * vAlpha * uOpacity;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor * t.rgb, a);
    #include <colorspace_fragment>
  }
`;

const rand = (a: number, b: number) => a + Math.random() * (b - a);

let VIEW_SCALE = 600;
/** Pixel scale so sizes are in world units: viewportHeight / (2*tan(fov/2)). Called on resize. */
export function setParticleViewport(heightPx: number, fovDeg: number) {
  VIEW_SCALE = heightPx / (2 * Math.tan((fovDeg * Math.PI) / 360));
}

export class ParticleSystem {
  readonly points: THREE.Points;
  private geo: THREE.BufferGeometry;
  private mat: THREE.ShaderMaterial;
  private pos: Float32Array;
  private vel: Float32Array;
  private col: Float32Array;
  private size: Float32Array;
  private baseSize: Float32Array;
  private alpha: Float32Array;
  private angle: Float32Array;
  private spinV: Float32Array;
  private life: Float32Array;
  private maxLife: Float32Array;
  private phase: Float32Array;
  private cursor = 0;
  private palette: THREE.Color[];
  readonly capacity: number;
  readonly mode: 'ambient' | 'burst';

  constructor(public preset: ParticlePreset, mode: 'ambient' | 'burst', capacity?: number) {
    this.mode = mode;
    this.capacity = capacity ?? (mode === 'ambient' ? preset.count ?? 200 : 600);
    const n = this.capacity;
    this.pos = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.size = new Float32Array(n);
    this.baseSize = new Float32Array(n);
    this.alpha = new Float32Array(n);
    this.angle = new Float32Array(n);
    this.spinV = new Float32Array(n);
    this.life = new Float32Array(n);
    this.maxLife = new Float32Array(n);
    this.phase = new Float32Array(n);
    this.palette = preset.colors.map((c) => new THREE.Color(c));

    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3));
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aAngle', new THREE.BufferAttribute(this.angle, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        uMap: { value: spriteTexture(preset.sprite) },
        uScale: { value: 600 },
        uOpacity: { value: preset.opacity ?? 1 },
      },
      transparent: true,
      depthWrite: false,
      blending: preset.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;

    if (mode === 'ambient') for (let i = 0; i < n; i++) this.spawnAmbient(i, true);
  }

  private pickColor(i: number) {
    const c = this.palette[Math.floor(Math.random() * this.palette.length)];
    this.col[i * 3] = c.r; this.col[i * 3 + 1] = c.g; this.col[i * 3 + 2] = c.b;
  }

  private spawnAmbient(i: number, anywhere: boolean) {
    const p = this.preset;
    const v = p.volume ?? { min: [-10, 0, -10], max: [10, 8, 10] };
    const vel = p.velocity ?? [0, 0, 0];
    const j = p.velocityJitter ?? 0.2;
    this.pos[i * 3] = rand(v.min[0], v.max[0]);
    this.pos[i * 3 + 2] = rand(v.min[2], v.max[2]);
    // Respawn at the "upstream" edge in the main direction of travel.
    if (anywhere) this.pos[i * 3 + 1] = rand(v.min[1], v.max[1]);
    else this.pos[i * 3 + 1] = vel[1] < 0 ? v.max[1] : vel[1] > 0 ? v.min[1] : rand(v.min[1], v.max[1]);
    if (!anywhere && Math.abs(vel[0]) > Math.abs(vel[1])) {
      this.pos[i * 3] = vel[0] > 0 ? v.min[0] : v.max[0];
      this.pos[i * 3 + 1] = rand(v.min[1], v.max[1]);
    }
    this.vel[i * 3] = vel[0] + rand(-j, j);
    this.vel[i * 3 + 1] = vel[1] + rand(-j, j) * 0.5;
    this.vel[i * 3 + 2] = vel[2] + rand(-j, j);
    this.baseSize[i] = rand(p.size[0], p.size[1]);
    this.size[i] = this.baseSize[i];
    this.alpha[i] = 1;
    this.angle[i] = rand(0, Math.PI * 2);
    this.spinV[i] = rand(-(p.spin ?? 0), p.spin ?? 0);
    this.phase[i] = rand(0, Math.PI * 2);
    this.life[i] = 1; this.maxLife[i] = 1;
    this.pickColor(i);
    (this.geo.attributes.aColor as THREE.BufferAttribute).needsUpdate = true;
  }

  /** Emit a burst at `origin`. `spread` scales the start radius (piece size). */
  emit(origin: THREE.Vector3, count?: number, spread = 0.25) {
    const p = this.preset;
    const n = Math.min(this.capacity, Math.round(count ?? p.burstCount ?? 80));
    const speed = p.speed ?? 3;
    for (let k = 0; k < n; k++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.capacity;
      const theta = Math.random() * Math.PI * 2;
      const u = Math.random() * 2 - 1;
      const r = Math.sqrt(1 - u * u);
      const dir = [r * Math.cos(theta), Math.abs(u) * 0.8 + (p.upward ?? 0.5), r * Math.sin(theta)];
      const s = speed * rand(0.35, 1);
      this.pos[i * 3] = origin.x + dir[0] * spread * Math.random();
      this.pos[i * 3 + 1] = origin.y + Math.random() * spread * 2;
      this.pos[i * 3 + 2] = origin.z + dir[2] * spread * Math.random();
      this.vel[i * 3] = dir[0] * s;
      this.vel[i * 3 + 1] = dir[1] * s;
      this.vel[i * 3 + 2] = dir[2] * s;
      this.baseSize[i] = rand(p.size[0], p.size[1]);
      this.size[i] = this.baseSize[i];
      this.alpha[i] = 1;
      this.angle[i] = rand(0, Math.PI * 2);
      this.spinV[i] = rand(-(p.spin ?? 2), p.spin ?? 2);
      this.phase[i] = rand(0, Math.PI * 2);
      const life = rand(...(p.life ?? [0.8, 1.6]));
      this.life[i] = life; this.maxLife[i] = life;
      this.pickColor(i);
    }
    (this.geo.attributes.aColor as THREE.BufferAttribute).needsUpdate = true;
  }

  update(dt: number, time: number) {
    this.mat.uniforms.uScale.value = VIEW_SCALE;
    const p = this.preset;
    const n = this.capacity;
    const sway = p.sway ?? 0, sf = p.swayFreq ?? 1;
    if (this.mode === 'ambient') {
      const v = p.volume ?? { min: [-10, 0, -10], max: [10, 8, 10] };
      for (let i = 0; i < n; i++) {
        const k = i * 3;
        const ph = this.phase[i];
        this.pos[k] += (this.vel[k] + Math.sin(time * sf + ph) * sway) * dt;
        this.pos[k + 1] += this.vel[k + 1] * dt;
        this.pos[k + 2] += (this.vel[k + 2] + Math.cos(time * sf * 0.8 + ph) * sway) * dt;
        this.angle[i] += this.spinV[i] * dt;
        if (p.twinkle) this.alpha[i] = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 2.5 + ph * 3));
        const x = this.pos[k], y = this.pos[k + 1], z = this.pos[k + 2];
        if (y < v.min[1] || y > v.max[1] || x < v.min[0] - 1 || x > v.max[0] + 1 || z < v.min[2] - 1 || z > v.max[2] + 1) {
          this.spawnAmbient(i, false);
        }
      }
    } else {
      const g = p.gravity ?? -6;
      const drag = Math.exp(-(p.drag ?? 1.2) * dt);
      for (let i = 0; i < n; i++) {
        if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
        const k = i * 3;
        this.life[i] -= dt;
        this.vel[k] *= drag; this.vel[k + 1] = this.vel[k + 1] * drag + g * dt; this.vel[k + 2] *= drag;
        const ph = this.phase[i];
        this.pos[k] += (this.vel[k] + Math.sin(time * sf + ph) * sway) * dt;
        this.pos[k + 1] += this.vel[k + 1] * dt;
        this.pos[k + 2] += (this.vel[k + 2] + Math.cos(time * sf + ph) * sway) * dt;
        if (this.pos[k + 1] < 0.02) { this.pos[k + 1] = 0.02; this.vel[k + 1] *= -0.25; this.vel[k] *= 0.6; this.vel[k + 2] *= 0.6; }
        this.angle[i] += this.spinV[i] * dt;
        const t = this.life[i] / this.maxLife[i];
        this.alpha[i] = Math.min(1, t * 2.5);
        this.size[i] = this.baseSize[i] * (0.4 + 0.6 * Math.min(1, t * 1.5));
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
    this.geo.attributes.aAngle.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
  }

  clear() {
    this.life.fill(0);
    this.alpha.fill(0);
    this.geo.attributes.aAlpha.needsUpdate = true;
  }

  dispose() {
    this.geo.dispose();
    this.mat.dispose();
  }
}
