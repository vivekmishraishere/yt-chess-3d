// Lathe profiles for Staunton-style pieces. Units: 1 = one board square.
// Each control point is [radius, height, fillet]; fillet rounds the corner (bevel).

export type CP = [number, number, number?];

/** Sample an arc of a circle centred on the axis (for ball heads). */
export function arc(cy: number, R: number, a0: number, a1: number, steps: number, cr = 0): CP[] {
  const out: CP[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    out.push([cr + Math.cos(a) * R, cy + Math.sin(a) * R, 0]);
  }
  return out;
}

const deg = Math.PI / 180;

/** Shared foot: wide bevelled base with two rings. */
function foot(R: number): CP[] {
  return [
    [0, 0.02],
    [R, 0.02, 0.015],
    [R, 0.075, 0.02],
    [R - 0.03, 0.095, 0.01],
    [R - 0.02, 0.125, 0.02],
    [R - 0.07, 0.15, 0.03],
  ];
}

export const PROFILES: Record<string, CP[]> = {
  pawn: [
    ...foot(0.31),
    [0.17, 0.2, 0.07],
    [0.115, 0.33, 0.06],
    [0.1, 0.43, 0.02],
    [0.175, 0.455, 0.015],
    [0.175, 0.48, 0.015],
    [0.09, 0.505, 0.02],
    ...arc(0.62, 0.135, -60 * deg, 90 * deg, 14),
  ],
  rook: [
    ...foot(0.34),
    [0.24, 0.2, 0.06],
    [0.215, 0.3, 0.05],
    [0.2, 0.6, 0.02],
    [0.25, 0.63, 0.01],
    [0.25, 0.66, 0.01],
    [0.225, 0.68, 0.02],
    [0.255, 0.74, 0.05],
    [0.27, 0.86, 0.012],
    [0.195, 0.86, 0.012],
    [0.195, 0.8, 0.01],
    [0, 0.8],
  ],
  knightBase: [
    ...foot(0.33),
    [0.25, 0.2, 0.04],
    [0.255, 0.25, 0.015],
    [0.21, 0.27, 0.015],
    [0, 0.27],
  ],
  bishop: [
    ...foot(0.32),
    [0.18, 0.21, 0.07],
    [0.11, 0.42, 0.06],
    [0.095, 0.56, 0.02],
    [0.175, 0.585, 0.015],
    [0.175, 0.61, 0.012],
    [0.12, 0.625, 0.012],
    [0.15, 0.645, 0.012],
    [0.09, 0.67, 0.02],
    [0.155, 0.76, 0.06],
    [0.16, 0.83, 0.07],
    [0.11, 0.95, 0.06],
    [0.035, 1.01, 0.02],
    ...arc(1.055, 0.045, -55 * deg, 90 * deg, 8),
  ],
  queen: [
    ...foot(0.36),
    [0.2, 0.22, 0.08],
    [0.115, 0.5, 0.08],
    [0.095, 0.72, 0.03],
    [0.19, 0.75, 0.015],
    [0.19, 0.78, 0.012],
    [0.12, 0.8, 0.012],
    [0.165, 0.82, 0.012],
    [0.1, 0.85, 0.03],
    [0.13, 0.95, 0.06],
    [0.215, 1.1, 0.02],
    [0.205, 1.13, 0.01],
    [0.14, 1.12, 0.03],
    [0.12, 1.17, 0.04],
    [0.03, 1.215, 0.01],
    ...arc(1.26, 0.055, -60 * deg, 90 * deg, 8),
  ],
  king: [
    ...foot(0.37),
    [0.21, 0.22, 0.08],
    [0.125, 0.52, 0.08],
    [0.105, 0.76, 0.03],
    [0.2, 0.79, 0.015],
    [0.2, 0.82, 0.012],
    [0.13, 0.84, 0.012],
    [0.175, 0.86, 0.012],
    [0.11, 0.89, 0.03],
    [0.14, 0.98, 0.06],
    [0.215, 1.12, 0.02],
    [0.205, 1.15, 0.01],
    [0.15, 1.15, 0.03],
    [0.14, 1.2, 0.06],
    [0.05, 1.24, 0.02],
    [0, 1.24],
  ],
};

/** Overall heights (top of piece), used for cinematics and picking. */
export const PIECE_HEIGHT: Record<number, number> = { 1: 0.76, 2: 1.06, 3: 1.1, 4: 0.96, 5: 1.32, 6: 1.52 };
/** Base radius per type (for felt discs and fracture). */
export const BASE_RADIUS: Record<number, number> = { 1: 0.31, 2: 0.33, 3: 0.32, 4: 0.34, 5: 0.36, 6: 0.37 };

/** Expand control points with quadratic fillets into a smooth polyline of Vector2-like pairs. */
export function filletProfile(cps: CP[]): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < cps.length; i++) {
    const [x, y, f = 0] = cps[i];
    if (i === 0 || i === cps.length - 1 || f <= 0) { out.push([x, y]); continue; }
    const [px, py] = cps[i - 1];
    const [nx, ny] = cps[i + 1];
    const d1 = Math.hypot(x - px, y - py), d2 = Math.hypot(nx - x, ny - y);
    const r = Math.min(f, d1 * 0.5, d2 * 0.5);
    // Adaptive sampling: big curves get more points, tiny bevels just a chamfer.
    const stepsPerFillet = r > 0.05 ? 3 : r > 0.02 ? 2 : 1;
    const ax = x + ((px - x) / d1) * r, ay = y + ((py - y) / d1) * r;
    const bx = x + ((nx - x) / d2) * r, by = y + ((ny - y) / d2) * r;
    for (let s = 0; s <= stepsPerFillet; s++) {
      const t = s / stepsPerFillet;
      const u = 1 - t;
      out.push([u * u * ax + 2 * u * t * x + t * t * bx, u * u * ay + 2 * u * t * y + t * t * by]);
    }
  }
  // Remove near-duplicates which create degenerate triangles.
  return out.filter((p, i) => i === 0 || Math.hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1]) > 1e-4);
}
