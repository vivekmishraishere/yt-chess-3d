// 64-bit Zobrist keys split into two 32-bit halves (fast, no BigInt).

function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  };
}

const rnd = mulberry32(0xc0ffee);

/** PIECE_LO[pieceCode * 64 + sq] */
export const PIECE_LO = new Uint32Array(16 * 64).map(() => rnd());
export const PIECE_HI = new Uint32Array(16 * 64).map(() => rnd());
export const CASTLE_LO = new Uint32Array(16).map(() => rnd());
export const CASTLE_HI = new Uint32Array(16).map(() => rnd());
export const EP_LO = new Uint32Array(8).map(() => rnd());
export const EP_HI = new Uint32Array(8).map(() => rnd());
export const SIDE_LO = rnd();
export const SIDE_HI = rnd();
