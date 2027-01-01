// Renderer, scene, camera, post-processing (bloom + grade/vignette/haze + ACES output).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { QualityProfile } from '../app/quality';
import type { ArenaDef, ArenaInstance } from '../arenas/types';
import { setParticleViewport } from '../fx/Particles';

/** Drops NaN/Inf pixels and soft-clamps extreme HDR highlights (sun glints on metal) so bloom doesn't smear them. */
const ClampShader = {
  uniforms: { tDiffuse: { value: null }, uMax: { value: 4.0 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uMax;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      // A single NaN/Inf pixel would be spread over the whole frame by bloom (one-frame black flash).
      if (any(isnan(c)) || any(isinf(c))) c = vec4(0.0, 0.0, 0.0, 1.0);
      c.rgb = clamp(c.rgb, 0.0, 1e4);
      float l = max(c.r, max(c.g, c.b));
      if (l > uMax * 0.5) {
        float target = uMax * 0.5 + (uMax * 0.5) * (1.0 - exp(-(l - uMax * 0.5) / (uMax * 0.5)));
        c.rgb *= target / l;
      }
      gl_FragColor = c;
    }
  `,
};

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.35 },
    uHaze: { value: 0 },
    uFlash: { value: 0 },
    uFlashColor: { value: new THREE.Color('#ffffff') },
    uDesat: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime, uVignette, uHaze, uFlash, uDesat;
    uniform vec3 uFlashColor;
    varying vec2 vUv;
    void main() {
      vec2 uv = vUv;
      if (uHaze > 0.0) {
        // Heat shimmer, strongest near the horizon band.
        float band = smoothstep(0.15, 0.45, uv.y) * (1.0 - smoothstep(0.45, 0.8, uv.y));
        uv.x += sin(uv.y * 90.0 + uTime * 3.0) * 0.0018 * uHaze * band;
        uv.y += cos(uv.x * 70.0 + uTime * 2.3) * 0.0012 * uHaze * band;
      }
      vec4 c = texture2D(tDiffuse, uv);
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(c.rgb, vec3(l), uDesat);
      vec2 d = vUv - 0.5;
      float v = 1.0 - dot(d, d) * uVignette * 2.2;
      c.rgb *= clamp(v, 0.0, 1.0);
      c.rgb += uFlashColor * uFlash;
      gl_FragColor = c;
    }
  `,
};

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly pmrem: THREE.PMREMGenerator;
  private composer!: EffectComposer;
  private bloom!: UnrealBloomPass;
  private grade!: ShaderPass;
  private renderPass!: RenderPass;
  quality: QualityProfile;
  arena: ArenaInstance | null = null;
  arenaDef: ArenaDef | null = null;
  /** Camera shake offset applied on top of the camera each frame. */
  shake = new THREE.Vector3();
  private baseVignette = 0.35;
  private baseBloom = 0.35;
  bloomBoost = 0;
  /** Extra exposure multiplier for cinematic flashes. */
  exposureBoost = 1;
  private baseExposure = 1;
  private hazeOn = false;
  /** Horizontal projection shift in CSS px (keeps the board centred beside side panels). */
  private viewShift = 0;

  constructor(readonly canvas: HTMLCanvasElement, quality: QualityProfile) {
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({
      canvas, antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.renderer.shadowMap.enabled = quality.shadows;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.info.autoReset = false;
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 600);
    this.camera.position.set(0, 9, 11);
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.buildComposer();
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  private buildComposer() {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(Math.max(1, size.x), Math.max(1, size.y), {
      type: THREE.HalfFloatType,
      samples: this.quality.antialias ? 4 : 0,
    });
    this.composer?.dispose();
    this.composer = new EffectComposer(this.renderer, rt);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);
    this.composer.addPass(new ShaderPass(ClampShader));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.35, 0.4, 0.85);
    this.bloom.enabled = this.quality.bloom;
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());
  }

  setQuality(q: QualityProfile) {
    this.quality = q;
    this.renderer.shadowMap.enabled = q.shadows;
    this.buildComposer();
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const pr = Math.min(window.devicePixelRatio || 1, this.quality.maxPixelRatio);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    const bs = this.quality.bloomResolutionScale;
    this.bloom.resolution.set(w * pr * bs, h * pr * bs);
    this.camera.aspect = w / h;
    // Keep the whole board visible on tall (portrait) screens.
    this.camera.fov = Stage.fovFor(w / h);
    if (this.viewShift) this.camera.setViewOffset(w, h, this.viewShift, 0, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    setParticleViewport(h, this.camera.fov);
  }

  /** Vertical FOV per aspect so the board stays fully in frame on tall phone screens. */
  static fovFor(aspect: number) { return aspect < 0.6 ? 66 : aspect < 0.8 ? 58 : aspect < 1.2 ? 50 : 42; }

  /** Updates only the camera projection (no render-target reallocation, so it's free mid-game). */
  setViewShift(px: number) {
    if (px === this.viewShift) return;
    this.viewShift = px;
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    if (px) this.camera.setViewOffset(w, h, px, 0, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  setArena(def: ArenaDef, inst: ArenaInstance) {
    if (this.arena) {
      this.scene.remove(this.arena.root);
      this.arena.dispose();
    }
    this.arena = inst;
    this.arenaDef = def;
    this.scene.add(inst.root);
    this.scene.environment = inst.environment;
    this.scene.background = inst.background;
    this.scene.fog = inst.fog;
    this.baseExposure = def.exposure;
    this.baseBloom = def.bloom.strength;
    this.bloom.radius = def.bloom.radius;
    this.bloom.threshold = def.bloom.threshold;
    this.baseVignette = def.vignette ?? 0.35;
    this.hazeOn = !!def.heatHaze;
  }

  set flash(v: number) { this.grade.uniforms.uFlash.value = v; }
  set flashColor(c: string) { (this.grade.uniforms.uFlashColor.value as THREE.Color).set(c); }
  set desaturate(v: number) { this.grade.uniforms.uDesat.value = v; }

  render(time: number) {
    this.renderer.toneMappingExposure = this.baseExposure * this.exposureBoost;
    this.bloom.strength = this.baseBloom + this.bloomBoost;
    this.grade.uniforms.uTime.value = time;
    this.grade.uniforms.uVignette.value = this.baseVignette;
    this.grade.uniforms.uHaze.value = this.hazeOn ? 1 : 0;
    this.renderer.info.reset();
    const hasShake = this.shake.lengthSq() > 0;
    if (hasShake) this.camera.position.add(this.shake);
    this.composer.render();
    if (hasShake) this.camera.position.sub(this.shake);
  }

  /** Total triangles of meshes under `root` (geometry-based, counts instances). */
  static countTriangles(root: THREE.Object3D): number {
    let tris = 0;
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.visible) return;
      const g = m.geometry;
      const per = (g.index ? g.index.count : g.attributes.position.count) / 3;
      const inst = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1;
      tris += per * inst;
    });
    return Math.round(tris);
  }
}
