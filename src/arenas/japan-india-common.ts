// Small helpers shared by the Japan and India arenas (own file — not part of the shared kit).
import * as THREE from 'three';
import { Simplex } from '../render/textures/noise';

/** Planar UVs in world units from (x, z) — use with `mat(..., { tile })` so one texture tile = `tile` units. */
export function planarUV(g: THREE.BufferGeometry, scale = 1): THREE.BufferGeometry {
  const p = g.attributes.position;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / scale; uv[i * 2 + 1] = p.getZ(i) / scale; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/** Box-projected UVs in world units (dominant normal axis picks the projection plane). */
export function boxUV(g: THREE.BufferGeometry, scale = 1): THREE.BufferGeometry {
  if (!g.attributes.normal) g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u: number, v: number;
    if (ay >= ax && ay >= az) { u = p.getX(i); v = p.getZ(i); }
    else if (ax >= az) { u = p.getZ(i); v = p.getY(i); }
    else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = u / scale; uv[i * 2 + 1] = v / scale;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/** Faceted normals (low-poly look; also fixes smooth-shaded 4-segment lathe roofs). */
export function faceted(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const ng = g.index ? g.toNonIndexed() : g;
  ng.computeVertexNormals();
  if (ng !== g) g.dispose();
  return ng;
}

export function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, srgb = true): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

export interface RidgeOpts {
  radius: number;
  y0: number;
  minH: number;
  maxH: number;
  seed: number;
  segments?: number;
  top: string;
  bottom: string;
  /** Noise frequency around the ring. */
  freq?: number;
  /** Arc (radians, centre/halfwidth) where heights are suppressed (e.g. to frame another landmark). */
  dip?: { at: number; width: number; to: number };
}

/** Distant mountain ridge: a vertical ring strip with a noisy skyline, vertex-coloured haze, unlit, no fog. */
export function ridgeRing(o: RidgeOpts): THREE.Mesh {
  const seg = o.segments ?? 160;
  const n = new Simplex(o.seed);
  const pos: number[] = [], col: number[] = [];
  const ct = new THREE.Color(o.top), cb = new THREE.Color(o.bottom);
  const f = o.freq ?? 1;
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    let t = n.fbm(ca * 1.6 * f + 5, sa * 1.6 * f + 5, 4) * 0.5 + 0.5;
    t = Math.pow(Math.min(1, Math.max(0, t)), 1.3);
    let h = o.minH + (o.maxH - o.minH) * t;
    if (o.dip) {
      let d = Math.abs(Math.atan2(Math.sin(a - o.dip.at), Math.cos(a - o.dip.at)));
      d = Math.min(1, d / o.dip.width);
      h = THREE.MathUtils.lerp(o.dip.to, h, d * d * (3 - 2 * d));
    }
    pos.push(ca * o.radius, o.y0, sa * o.radius, ca * o.radius, o.y0 + h, sa * o.radius);
    col.push(cb.r, cb.g, cb.b, ct.r, ct.g, ct.b);
  }
  const idx: number[] = [];
  for (let i = 0; i < seg; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, m);
  mesh.userData.keep = true;
  mesh.frustumCulled = false;
  return mesh;
}

/** Soft horizontal cloud-streak texture (white, alpha). Tint via material colour. */
export function cloudTexture(seed: number): THREE.CanvasTexture {
  const n = new Simplex(seed);
  return canvasTex(256, 64, (g, w, h) => {
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = x / w, v = y / h;
        const edge = Math.sin(u * Math.PI) * Math.pow(Math.sin(v * Math.PI), 1.6);
        const c = n.fbm(u * 6, v * 2.5, 5) * 0.5 + 0.5;
        const a = Math.max(0, Math.min(1, (c - 0.42) * 2.6)) * edge;
        const k = (y * w + x) * 4;
        // Lighter top, darker underside.
        const shade = 0.75 + 0.25 * (1 - v);
        img.data[k] = img.data[k + 1] = img.data[k + 2] = Math.round(255 * shade);
        img.data[k + 3] = Math.round(255 * a);
      }
    }
    g.putImageData(img, 0, 0);
  });
}

/** A ring of camera-facing cloud streak cards at `radius` (each faces the origin). */
export function cloudBank(tex: THREE.Texture, cards: { az: number; y: number; w: number; h: number; color: string; opacity: number }[], radius: number): THREE.Group {
  const grp = new THREE.Group();
  for (const c of cards) {
    const m = new THREE.MeshBasicMaterial({
      map: tex, color: c.color, transparent: true, opacity: c.opacity, depthWrite: false, fog: false, side: THREE.DoubleSide,
    });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(c.w, c.h), m);
    p.position.set(Math.sin(c.az) * radius, c.y, -Math.cos(c.az) * radius);
    p.lookAt(0, c.y, 0);
    p.renderOrder = -5;
    p.userData.keep = true;
    grp.add(p);
  }
  return grp;
}

/** Sun-glitter streak texture for water (additive). */
export function glitterTexture(seed: number): THREE.CanvasTexture {
  const n = new Simplex(seed);
  return canvasTex(128, 512, (g, w, h) => {
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = x / w - 0.5, v = y / h;
        const width = 0.08 + v * 0.42;
        const core = Math.exp(-(u * u) / (2 * width * width * 0.25));
        const ripple = Math.max(0, n.noise(x * 0.12, y * 0.9)) * 1.6;
        const a = Math.min(1, core * (0.25 + ripple) * (0.3 + 0.7 * (1 - v)));
        const k = (y * w + x) * 4;
        img.data[k] = img.data[k + 1] = img.data[k + 2] = 255;
        img.data[k + 3] = Math.round(255 * a);
      }
    }
    g.putImageData(img, 0, 0);
  });
}

/** Rotate an XY-plane extruded shape so its outline lies in XZ (y up = extrude direction). */
export function layFlat(g: THREE.BufferGeometry): THREE.BufferGeometry {
  return g.rotateX(-Math.PI / 2);
}
