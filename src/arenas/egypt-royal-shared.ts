// Small geometry helpers shared by the Egypt and Royal Kingdom arenas (arena-local, not part of the kit).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type Vec3 = [number, number, number];

export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Planar world-space UVs (1 uv unit = 1 world unit), choosing the projection per triangle from its face
 * normal so large boxes/extrusions don't stretch patterned textures. Input must be non-indexed.
 */
export function worldUV(g: THREE.BufferGeometry, scale = 1): THREE.BufferGeometry {
  const p = g.attributes.position;
  const uv = new Float32Array(p.count * 2);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i + 2 < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    n.subVectors(c, b).cross(b.clone().sub(a));
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    for (let k = 0; k < 3; k++) {
      const v = k === 0 ? a : k === 1 ? b : c;
      let u: number, w: number;
      if (ay >= ax && ay >= az) { u = v.x; w = v.z; } else if (ax >= az) { u = v.z; w = v.y; } else { u = v.x; w = v.y; }
      uv[(i + k) * 2] = u * scale; uv[(i + k) * 2 + 1] = w * scale;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/**
 * Bakes primitives into one geometry per material (one draw call each), with an optional base transform
 * so a landmark can be authored in local units and placed/rotated/scaled as a whole.
 */
export class GeoBuilder {
  private buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  base = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();

  /** Set the base transform for subsequent add() calls. */
  at(pos: Vec3 = [0, 0, 0], rotY = 0, scale: number | Vec3 = 1): this {
    const s = typeof scale === 'number' ? [scale, scale, scale] as Vec3 : scale;
    this.base.compose(new THREE.Vector3(...pos), this.q.setFromEuler(this.e.set(0, rotY, 0)), new THREE.Vector3(...s));
    return this;
  }

  /** Add geometry with a local transform. uv: number → world-planar UVs at that scale, 'keep' → geometry UVs. */
  add(geo: THREE.BufferGeometry, material: THREE.Material, pos: Vec3 = [0, 0, 0], rot: Vec3 = [0, 0, 0], scale: Vec3 = [1, 1, 1], uv: number | 'keep' = 1): this {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    geo.dispose();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...pos), this.q.setFromEuler(this.e.set(...rot)), new THREE.Vector3(...scale));
    m.premultiply(this.base);
    g.applyMatrix4(m);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (uv === 'keep') {
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    } else worldUV(g, uv);
    g.clearGroups();
    const arr = this.buckets.get(material) ?? [];
    arr.push(g);
    this.buckets.set(material, arr);
    return this;
  }

  build(name: string, opts: { castShadow?: boolean; receiveShadow?: boolean } = {}): THREE.Group {
    const out = new THREE.Group();
    out.name = name;
    for (const [material, geos] of this.buckets) {
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mm = new THREE.Mesh(merged, material);
      mm.castShadow = opts.castShadow ?? false;
      mm.receiveShadow = opts.receiveShadow ?? true;
      out.add(mm);
    }
    this.buckets.clear();
    return out;
  }
}

/** Canvas helper. */
export function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}

export function texFrom(c: HTMLCanvasElement, srgb = true, repeat: [number, number] = [1, 1]): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

export interface StripSpec {
  /** Attachment point (middle of the fixed edge). */
  origin: Vec3;
  /** Unit vector along the fixed edge (width direction). */
  across: Vec3;
  /** Unit vector from the fixed edge to the free end. */
  along: Vec3;
  width: number;
  length: number;
  /** UV rect in the texture atlas: [u0, v0, u1, v1] (v1 = fixed edge). */
  uv: [number, number, number, number];
  phase?: number;
  amp?: number;
}

/**
 * A batch of cloth strips (banners, pennants) in ONE geometry, gently animated on the CPU by displacing
 * vertices along each strip's normal with a travelling wave that grows towards the free end.
 */
export class ClothStrips {
  readonly mesh: THREE.Mesh;
  private rest: Float32Array;
  private nrm: Float32Array;
  private tAlong: Float32Array;
  private phase: Float32Array;
  private amp: Float32Array;

  constructor(strips: StripSpec[], material: THREE.Material, segW = 2, segL = 8) {
    const perStrip = (segW + 1) * (segL + 1);
    const total = perStrip * strips.length;
    const pos = new Float32Array(total * 3), uv = new Float32Array(total * 2);
    this.nrm = new Float32Array(total * 3);
    this.tAlong = new Float32Array(total);
    this.phase = new Float32Array(total);
    this.amp = new Float32Array(total);
    const idx: number[] = [];
    const A = new THREE.Vector3(), L = new THREE.Vector3(), N = new THREE.Vector3(), O = new THREE.Vector3();
    strips.forEach((s, si) => {
      A.set(...s.across); L.set(...s.along); O.set(...s.origin);
      N.crossVectors(A, L).normalize();
      const off = si * perStrip;
      for (let j = 0; j <= segL; j++) {
        const t = j / segL;
        for (let i = 0; i <= segW; i++) {
          const w = i / segW - 0.5;
          const k = off + j * (segW + 1) + i;
          const P = O.clone().addScaledVector(A, w * s.width).addScaledVector(L, t * s.length);
          pos.set([P.x, P.y, P.z], k * 3);
          this.nrm.set([N.x, N.y, N.z], k * 3);
          uv[k * 2] = s.uv[0] + (w + 0.5) * (s.uv[2] - s.uv[0]);
          uv[k * 2 + 1] = s.uv[3] - t * (s.uv[3] - s.uv[1]);
          this.tAlong[k] = t;
          this.phase[k] = s.phase ?? si * 1.7;
          this.amp[k] = s.amp ?? 0.12;
        }
      }
      for (let j = 0; j < segL; j++) for (let i = 0; i < segW; i++) {
        const a = off + j * (segW + 1) + i, b = a + 1, c = a + segW + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    });
    this.rest = pos.slice();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.userData.keep = true;
  }

  update(time: number, speed = 1.3, waves = 2.2) {
    const p = this.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const arr = p.array as Float32Array;
    for (let k = 0; k < this.tAlong.length; k++) {
      const t = this.tAlong[k];
      const d = Math.sin(time * speed + this.phase[k] - t * waves * Math.PI) * this.amp[k] * Math.pow(t, 1.3);
      arr[k * 3] = this.rest[k * 3] + this.nrm[k * 3] * d;
      arr[k * 3 + 1] = this.rest[k * 3 + 1] + this.nrm[k * 3 + 1] * d;
      arr[k * 3 + 2] = this.rest[k * 3 + 2] + this.nrm[k * 3 + 2] * d;
    }
    p.needsUpdate = true;
  }
}
