// Degenerate-normal repair. A zero-length normal makes the lighting shader's normalize() return NaN; one NaN
// pixel in the HDR buffer is then smeared across the whole screen by bloom, which shows as a one-frame black
// flash. Lathe poles, sliver triangles in extrusions and hand-built meshes can all produce such normals.
import * as THREE from 'three';

/** Replace zero/NaN normals with a vertical fallback (up above the geometry's centre, down below). Returns the count fixed. */
export function repairNormals(g: THREE.BufferGeometry): number {
  const n = g.attributes.normal as THREE.BufferAttribute | undefined;
  const p = g.attributes.position as THREE.BufferAttribute | undefined;
  if (!n || !p) return 0;
  if (!g.boundingBox) g.computeBoundingBox();
  const cy = (g.boundingBox!.min.y + g.boundingBox!.max.y) / 2;
  let fixed = 0;
  for (let i = 0; i < n.count; i++) {
    const x = n.getX(i), y = n.getY(i), z = n.getZ(i);
    const len = Math.hypot(x, y, z);
    if (len > 1e-6 && Number.isFinite(len)) continue;
    n.setXYZ(i, 0, p.getY(i) >= cy ? 1 : -1, 0);
    fixed++;
  }
  if (fixed) n.needsUpdate = true;
  return fixed;
}

/** Repair every mesh geometry under `root` (each geometry once). */
export function repairTreeNormals(root: THREE.Object3D): number {
  const seen = new Set<THREE.BufferGeometry>();
  let fixed = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || seen.has(m.geometry)) return;
    seen.add(m.geometry);
    fixed += repairNormals(m.geometry);
  });
  return fixed;
}
