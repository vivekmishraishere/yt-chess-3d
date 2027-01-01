// Builds piece geometry: lathe-turned bodies + extruded details (knight head, crown, cross,
// battlements), bevelled, with a felt base. Geometry is cached per type and shared by both sets.
import * as THREE from 'three';
import { repairNormals } from '../normals';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BISHOP, KING, KNIGHT, PAWN, QUEEN, ROOK, type PieceType } from '../../core/types';
import { BASE_RADIUS, PROFILES, filletProfile } from './profiles';

export interface PieceGeometry {
  body: THREE.BufferGeometry;
  inlay: THREE.BufferGeometry | null;
  felt: THREE.BufferGeometry;
}

/** Strip to position/normal/uv and convert to non-indexed so heterogeneous parts merge. */
function norm(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const ng = g.index ? g.toNonIndexed() : g.clone();
  for (const k of Object.keys(ng.attributes)) if (!['position', 'normal', 'uv'].includes(k)) ng.deleteAttribute(k);
  if (!ng.attributes.uv) {
    const n = ng.attributes.position.count;
    ng.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  }
  ng.clearGroups();
  return ng;
}

function lathe(name: string, segments: number): THREE.BufferGeometry {
  const pts = filletProfile(PROFILES[name]).map(([r, y]) => new THREE.Vector2(Math.max(0, r), y));
  const g = new THREE.LatheGeometry(pts, segments);
  g.computeVertexNormals();
  return g;
}

function knightHead(): THREE.BufferGeometry {
  // Side silhouette: forward = +x, up = +y. Centered roughly over the base.
  const s = new THREE.Shape();
  s.moveTo(-0.25, 0.24);
  s.lineTo(0.17, 0.24);
  s.splineThru([
    new THREE.Vector2(0.15, 0.36),
    new THREE.Vector2(0.17, 0.48),
    new THREE.Vector2(0.24, 0.58),
    new THREE.Vector2(0.33, 0.64),
    new THREE.Vector2(0.38, 0.7),
  ]);
  s.quadraticCurveTo(0.42, 0.76, 0.38, 0.82); // muzzle
  s.splineThru([
    new THREE.Vector2(0.28, 0.88),
    new THREE.Vector2(0.18, 0.93),
    new THREE.Vector2(0.11, 0.98),
  ]);
  // ear
  s.lineTo(0.09, 1.06);
  s.lineTo(0.03, 0.99);
  s.splineThru([
    new THREE.Vector2(-0.06, 0.95),
    new THREE.Vector2(-0.15, 0.86),
    new THREE.Vector2(-0.22, 0.72),
    new THREE.Vector2(-0.27, 0.55),
    new THREE.Vector2(-0.28, 0.4),
  ]);
  s.lineTo(-0.25, 0.24);

  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.15, bevelEnabled: true, bevelThickness: 0.045, bevelSize: 0.035, bevelSegments: 2,
    curveSegments: 6,
  });
  g.translate(0, 0, -0.085);
  // Scale UVs (extrude UVs are in shape units) for texture-mapped materials.
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.5, uv.getY(i) * 1.5);
  // Mane ridge: a squashed bevelled spine along the back of the neck.
  const mane = new THREE.TorusGeometry(0.34, 0.04, 5, 10, Math.PI * 0.55);
  mane.scale(1, 1, 0.9);
  mane.rotateZ(Math.PI * 0.42);
  mane.translate(0.06, 0.6, 0);
  return mergeGeometries([norm(g), norm(mane)])!;
}

function knightEyes(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const z of [-0.13, 0.13]) {
    const e = new THREE.SphereGeometry(0.028, 8, 6);
    e.translate(0.2, 0.86, z);
    parts.push(norm(e));
  }
  // Nostril groove
  const n = new THREE.SphereGeometry(0.02, 8, 6);
  n.translate(0.395, 0.78, 0.06);
  parts.push(norm(n));
  const n2 = n.clone(); n2.translate(0, 0, -0.12);
  parts.push(norm(n2));
  return mergeGeometries(parts)!;
}

function battlements(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const count = 6;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const b = new RoundedBoxGeometry(0.13, 0.1, 0.075, 1, 0.018);
    b.rotateY(-a);
    b.translate(Math.cos(a) * 0.232, 0.9, Math.sin(a) * 0.232);
    parts.push(norm(b));
  }
  return mergeGeometries(parts)!;
}

function crown(): THREE.BufferGeometry {
  // Ring of pearls around the queen's coronet.
  const parts: THREE.BufferGeometry[] = [];
  const count = 9;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const p = new THREE.SphereGeometry(0.034, 8, 6);
    p.translate(Math.cos(a) * 0.2, 1.155, Math.sin(a) * 0.2);
    parts.push(norm(p));
  }
  return mergeGeometries(parts)!;
}

function cross(): THREE.BufferGeometry {
  const w = 0.045, arm = 0.11, top = 0.17, bottom = 0.06;
  const s = new THREE.Shape();
  s.moveTo(-w, -bottom);
  s.lineTo(w, -bottom);
  s.lineTo(w, 0.06);
  s.lineTo(arm, 0.06);
  s.lineTo(arm, 0.06 + 2 * w);
  s.lineTo(w, 0.06 + 2 * w);
  s.lineTo(w, top);
  s.lineTo(-w, top);
  s.lineTo(-w, 0.06 + 2 * w);
  s.lineTo(-arm, 0.06 + 2 * w);
  s.lineTo(-arm, 0.06);
  s.lineTo(-w, 0.06);
  s.lineTo(-w, -bottom);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.05, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.016, bevelSegments: 2, curveSegments: 4,
  });
  g.translate(0, 1.3, -0.025);
  return g;
}

function bishopSlit(): THREE.BufferGeometry {
  // A dark diagonal groove set into the mitre surface.
  const g = new RoundedBoxGeometry(0.035, 0.2, 0.11, 1, 0.012);
  g.rotateZ(-0.6);
  g.translate(0.135, 0.875, 0);
  return g;
}

function feltDisc(r: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r + 0.01, r + 0.01, 0.022, 32, 1);
  g.translate(0, 0.011, 0);
  return g;
}

const cache = new Map<string, PieceGeometry>();

export function getPieceGeometry(type: PieceType, segments: number): PieceGeometry {
  const key = `${type}:${segments}`;
  const hit = cache.get(key);
  if (hit) return hit;
  let body: THREE.BufferGeometry;
  let inlay: THREE.BufferGeometry | null = null;
  switch (type) {
    case PAWN: body = lathe('pawn', segments); break;
    case ROOK: body = mergeGeometries([norm(lathe('rook', segments)), norm(battlements())])!; break;
    case KNIGHT:
      body = mergeGeometries([norm(lathe('knightBase', segments)), norm(knightHead())])!;
      inlay = knightEyes();
      break;
    case BISHOP: body = lathe('bishop', segments); inlay = norm(bishopSlit()); break;
    case QUEEN: body = mergeGeometries([norm(lathe('queen', segments)), norm(crown())])!; break;
    case KING: default: body = mergeGeometries([norm(lathe('king', segments)), norm(cross())])!; break;
  }
  body.computeBoundingBox();
  body.computeBoundingSphere();
  repairNormals(body);
  if (inlay) repairNormals(inlay);
  const pg: PieceGeometry = { body, inlay, felt: feltDisc(BASE_RADIUS[type]) };
  cache.set(key, pg);
  return pg;
}

export function triangleCount(g: THREE.BufferGeometry): number {
  return (g.index ? g.index.count : g.attributes.position.count) / 3;
}
