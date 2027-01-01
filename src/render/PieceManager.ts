// Owns the 3D piece objects: builds them, keeps them in sync with the rules engine, and
// animates moves (slides, knight hops, castling, en passant, promotion morphs).
import * as THREE from 'three';
import {
  BLACK, FLAG, KNIGHT, WHITE, type Color, type Move, type PieceType, colorOf, typeOf,
} from '../core/types';
import type { Position } from '../core/position';
import { getPieceGeometry } from './pieces/PieceFactory';
import {
  type MaterialId, type PieceMaterialSet, createFeltMaterial, createPieceMaterial, inlayMaterial,
} from './pieces/materials';
import { BASE_RADIUS, PIECE_HEIGHT } from './pieces/profiles';
import { squareToWorld } from './BoardView';
import { tween } from '../anim/Tween';
import { easeInOutCubic, easeInOutSine, easeOutBack, easeOutCubic, easeInCubic } from '../anim/ease';
import { spriteTexture } from './textures/procedural';

export interface PieceObject {
  group: THREE.Group;
  /** Inner pivot used for squash/stretch and topple without disturbing placement. */
  pivot: THREE.Group;
  body: THREE.Mesh;
  type: PieceType;
  color: Color;
  square: number;
}

const SPARKLE_VERT = /* glsl */ `
  attribute float aPhase;
  uniform float uTime;
  uniform float uScale;
  varying float vA;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float tw = pow(max(0.0, sin(uTime * (1.3 + fract(aPhase * 7.3)) + aPhase * 6.283)), 14.0);
    vA = tw;
    gl_PointSize = (0.05 + 0.13 * tw) * uScale / max(0.1, -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`;
const SPARKLE_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  varying float vA;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float star = max(0.0, 1.0 - abs(p.x) * 10.0 * (abs(p.y) * 8.0 + 0.3)) + max(0.0, 1.0 - abs(p.y) * 10.0 * (abs(p.x) * 8.0 + 0.3));
    float core = texture2D(uMap, gl_PointCoord).a;
    float a = (star * 0.8 + core) * vA;
    if (a < 0.02) discard;
    gl_FragColor = vec4(vec3(1.4, 1.5, 1.8) * a, a);
  }
`;

export class PieceManager {
  readonly root = new THREE.Group();
  private pieces = new Map<number, PieceObject>();
  private mats: [PieceMaterialSet, PieceMaterialSet];
  private felts: [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
  private materialIds: [MaterialId, MaterialId];
  private sparkleMat: THREE.ShaderMaterial;
  private sparkleGeos = new Map<number, THREE.BufferGeometry>();
  private segments: number;
  private transmission: boolean;

  constructor(materials: [MaterialId, MaterialId], segments: number, transmission: boolean) {
    this.root.name = 'pieces';
    this.segments = segments;
    this.transmission = transmission;
    this.materialIds = materials;
    this.mats = [createPieceMaterial(materials[0], transmission), createPieceMaterial(materials[1], transmission)];
    this.felts = [createFeltMaterial(0), createFeltMaterial(1)];
    this.sparkleMat = new THREE.ShaderMaterial({
      vertexShader: SPARKLE_VERT, fragmentShader: SPARKLE_FRAG,
      uniforms: { uTime: { value: 0 }, uScale: { value: 800 }, uMap: { value: spriteTexture('dot') } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
  }

  get materialsIds() { return this.materialIds; }
  materialSet(c: Color) { return this.mats[c]; }

  setMaterials(materials: [MaterialId, MaterialId], transmission = this.transmission) {
    this.materialIds = materials;
    this.transmission = transmission;
    const old = this.mats;
    this.mats = [createPieceMaterial(materials[0], transmission), createPieceMaterial(materials[1], transmission)];
    for (const p of this.pieces.values()) this.applyMaterial(p);
    for (const s of old) { s.body.dispose(); s.shard.dispose(); }
  }

  setSegments(segments: number, pos: Position) {
    this.segments = segments;
    this.sync(pos);
  }

  private sparkleGeo(type: PieceType): THREE.BufferGeometry {
    let g = this.sparkleGeos.get(type);
    if (g) return g;
    const body = getPieceGeometry(type, this.segments).body;
    const pos = body.attributes.position as THREE.BufferAttribute;
    const nrm = body.attributes.normal as THREE.BufferAttribute;
    const n = 22;
    const arr = new Float32Array(n * 3);
    const ph = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const k = Math.floor(Math.random() * pos.count);
      arr[i * 3] = pos.getX(k) + nrm.getX(k) * 0.01;
      arr[i * 3 + 1] = Math.max(0.15, pos.getY(k) + nrm.getY(k) * 0.01);
      arr[i * 3 + 2] = pos.getZ(k) + nrm.getZ(k) * 0.01;
      ph[i] = Math.random();
    }
    g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    this.sparkleGeos.set(type, g);
    return g;
  }

  private applyMaterial(p: PieceObject) {
    p.body.material = this.mats[p.color].body;
    const old = p.pivot.getObjectByName('sparkle');
    if (old) p.pivot.remove(old);
    const id = this.materialIds[p.color];
    if (id === 'diamond' || id === 'ruby') {
      const pts = new THREE.Points(this.sparkleGeo(p.type), this.sparkleMat);
      pts.name = 'sparkle';
      pts.renderOrder = 11;
      p.pivot.add(pts);
    }
  }

  create(type: PieceType, color: Color, square: number): PieceObject {
    const geo = getPieceGeometry(type, this.segments);
    const group = new THREE.Group();
    const pivot = new THREE.Group();
    group.add(pivot);
    const body = new THREE.Mesh(geo.body, this.mats[color].body);
    body.castShadow = true;
    body.receiveShadow = true;
    body.name = 'body';
    pivot.add(body);
    const felt = new THREE.Mesh(geo.felt, this.felts[color]);
    felt.name = 'felt';
    pivot.add(felt);
    if (geo.inlay) {
      const inl = new THREE.Mesh(geo.inlay, inlayMaterial);
      inl.name = 'inlay';
      pivot.add(inl);
    }
    if (type === KNIGHT) pivot.rotation.y = color === WHITE ? Math.PI / 2 : -Math.PI / 2;
    else if (type === 3) pivot.rotation.y = color === WHITE ? Math.PI / 2 : -Math.PI / 2;
    squareToWorld(square, group.position);
    group.userData.square = square;
    const p: PieceObject = { group, pivot, body, type, color, square };
    group.userData.piece = p;
    this.applyMaterial(p);
    this.root.add(group);
    return p;
  }

  /** Rebuild all piece objects to match `pos` exactly (no animation). */
  sync(pos: Position) {
    for (const p of this.pieces.values()) this.root.remove(p.group);
    this.pieces.clear();
    for (let s = 0; s < 64; s++) {
      const code = pos.board[s];
      if (code) this.pieces.set(s, this.create(typeOf(code), colorOf(code), s));
    }
  }

  get(sq: number): PieceObject | undefined { return this.pieces.get(sq); }
  /** Body meshes for ray picking (userData.square lives on the group). */
  bodies(): THREE.Object3D[] { return [...this.pieces.values()].map((p) => p.body); }
  all(): PieceObject[] { return [...this.pieces.values()]; }

  /** Detach the piece on `sq` from the board map (caller animates/removes it). */
  take(sq: number): PieceObject | undefined {
    const p = this.pieces.get(sq);
    this.pieces.delete(sq);
    return p;
  }

  remove(p: PieceObject) { this.root.remove(p.group); }

  place(p: PieceObject, sq: number) {
    p.square = sq;
    p.group.userData.square = sq;
    squareToWorld(sq, p.group.position);
    this.pieces.set(sq, p);
  }

  /** Squares involved when `move` is applied: moving piece, captured piece square, rook (castling). */
  static capturedSquare(m: Move): number {
    if (m.flags & FLAG.EP) return m.to + (colorOf(m.piece) === WHITE ? -8 : 8);
    return m.captured ? m.to : -1;
  }

  /** Quick (non-cinematic) capture: sink, spin and fade. */
  vanish(p: PieceObject, duration = 0.35): Promise<void> {
    const start = p.group.position.y;
    return tween({
      duration, ease: easeInCubic,
      onUpdate: (t) => {
        p.pivot.scale.setScalar(1 - t * 0.9);
        p.group.position.y = start - t * 0.2;
        p.pivot.rotation.y += 0.25;
      },
      onComplete: () => this.remove(p),
    }).promise;
  }

  /**
   * Animate `move` (already validated). Captured piece is removed via `onCapture`
   * (lets callers run shatter FX). Resolves when everything has settled.
   */
  async animateMove(
    m: Move,
    opts: { onCapture?: (victim: PieceObject) => Promise<void> | void; onLand?: () => void; speed?: number } = {},
  ): Promise<void> {
    const mover = this.take(m.from);
    if (!mover) return;
    const capSq = PieceManager.capturedSquare(m);
    const victim = capSq >= 0 ? this.take(capSq) : undefined;
    const speed = opts.speed ?? 1;

    const from = squareToWorld(m.from), to = squareToWorld(m.to);
    const dist = from.distanceTo(to);
    const knight = mover.type === KNIGHT;
    const duration = (knight ? 0.55 : Math.min(0.62, 0.3 + dist * 0.05)) / speed;
    const lift = knight ? 0.75 : 0.12 + Math.min(0.2, dist * 0.03);

    const jobs: Promise<void>[] = [];
    // Castling rook moves alongside.
    if (m.flags & (FLAG.CASTLE_K | FLAG.CASTLE_Q)) {
      const rf = m.flags & FLAG.CASTLE_K ? m.from + 3 : m.from - 4;
      const rt = m.flags & FLAG.CASTLE_K ? m.from + 1 : m.from - 1;
      const rook = this.take(rf);
      if (rook) jobs.push(this.slide(rook, rt, duration * 1.1, 0.35, 0.12 * duration));
    }

    let captured = false;
    const doCapture = () => {
      if (captured || !victim) return;
      captured = true;
      const r = opts.onCapture?.(victim);
      if (r instanceof Promise) jobs.push(r);
      else if (!opts.onCapture) jobs.push(this.vanish(victim));
    };

    await tween({
      duration, ease: easeInOutCubic,
      onUpdate: (t, raw) => {
        mover.group.position.lerpVectors(from, to, t);
        mover.group.position.y = Math.sin(Math.PI * raw) * lift;
        if (knight) mover.pivot.rotation.z = Math.sin(Math.PI * raw) * 0.25 * (mover.color === WHITE ? 1 : -1);
        if (raw > 0.72) doCapture();
      },
    }).promise;
    doCapture();
    this.place(mover, m.to);
    mover.pivot.rotation.z = 0;
    opts.onLand?.();
    jobs.push(this.squash(mover));

    if (m.promotion) jobs.push(this.promote(mover, m.promotion as PieceType));
    await Promise.all(jobs);
  }

  private slide(p: PieceObject, to: number, duration: number, lift: number, delay = 0): Promise<void> {
    const a = p.group.position.clone();
    const b = squareToWorld(to);
    return tween({
      duration, delay, ease: easeInOutCubic,
      onUpdate: (t, raw) => {
        p.group.position.lerpVectors(a, b, t);
        p.group.position.y = Math.sin(Math.PI * raw) * lift;
      },
      onComplete: () => this.place(p, to),
    }).promise;
  }

  /** Landing squash & stretch. */
  squash(p: PieceObject, amount = 0.1): Promise<void> {
    return tween({
      duration: 0.28, ease: easeOutCubic,
      onUpdate: (t) => {
        const s = Math.sin(t * Math.PI) * amount * (1 - t);
        p.pivot.scale.set(1 + s * 0.6, 1 - s, 1 + s * 0.6);
      },
      onComplete: () => p.pivot.scale.set(1, 1, 1),
    }).promise;
  }

  /** Morph a pawn into the promoted piece in place. */
  async promote(pawn: PieceObject, type: PieceType): Promise<void> {
    const sq = pawn.square;
    await tween({
      duration: 0.25, ease: easeInCubic,
      onUpdate: (t) => { pawn.pivot.scale.setScalar(1 - t); pawn.pivot.rotation.y += 0.3; },
    }).promise;
    this.remove(pawn);
    this.pieces.delete(sq);
    const np = this.create(type, pawn.color, sq);
    this.pieces.set(sq, np);
    np.pivot.scale.setScalar(0.01);
    await tween({
      duration: 0.45, ease: easeOutBack,
      onUpdate: (t) => np.pivot.scale.setScalar(Math.max(0.01, t)),
      onComplete: () => np.pivot.scale.setScalar(1),
    }).promise;
  }

  /** King topple for checkmate. */
  topple(p: PieceObject, dirX = 1, duration = 1.1): Promise<void> {
    return tween({
      duration, ease: (t) => (t < 0.7 ? easeInOutSine(t / 0.7) * 0.92 : 0.92 + 0.08 * easeOutBack((t - 0.7) / 0.3)),
      onUpdate: (t) => {
        p.pivot.rotation.z = -dirX * t * (Math.PI / 2 - 0.12);
        p.pivot.position.x = dirX * t * BASE_RADIUS[p.type] * 0.9;
        p.pivot.position.y = Math.sin(t * Math.PI) * 0.05;
      },
    }).promise;
  }

  height(p: PieceObject) { return PIECE_HEIGHT[p.type]; }

  update(_dt: number, time: number, viewScale: number) {
    this.sparkleMat.uniforms.uTime.value = time;
    this.sparkleMat.uniforms.uScale.value = viewScale;
  }

  dispose() {
    for (const s of this.mats) { s.body.dispose(); s.shard.dispose(); }
    for (const f of this.felts) f.dispose();
    this.sparkleMat.dispose();
    for (const g of this.sparkleGeos.values()) g.dispose();
  }
}

export { BLACK };
