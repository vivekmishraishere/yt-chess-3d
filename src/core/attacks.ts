// Precomputed attack tables and square-attack detection.
import { BISHOP, KING, KNIGHT, PAWN, QUEEN, ROOK, WHITE, type Color, colorOf, typeOf, fileOf, rankOf } from './types';

const inBoard = (f: number, r: number) => f >= 0 && f < 8 && r >= 0 && r < 8;

function stepTable(deltas: [number, number][]): number[][] {
  const t: number[][] = [];
  for (let s = 0; s < 64; s++) {
    const f = fileOf(s), r = rankOf(s);
    t.push(deltas.filter(([df, dr]) => inBoard(f + df, r + dr)).map(([df, dr]) => (r + dr) * 8 + f + df));
  }
  return t;
}

export const KNIGHT_TARGETS = stepTable([[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]);
export const KING_TARGETS = stepTable([[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]);

/** Directions 0-3 are orthogonal (rook), 4-7 diagonal (bishop). */
export const DIRS: [number, number][] = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]];

/** RAYS[dir][sq] = squares from sq outward in direction dir (exclusive of sq). */
export const RAYS: number[][][] = DIRS.map(([df, dr]) => {
  const t: number[][] = [];
  for (let s = 0; s < 64; s++) {
    const ray: number[] = [];
    let f = fileOf(s) + df, r = rankOf(s) + dr;
    while (inBoard(f, r)) { ray.push(r * 8 + f); f += df; r += dr; }
    t.push(ray);
  }
  return t;
});

/** Is `target` attacked by any piece of colour `by`? */
export function isSquareAttacked(board: Int8Array, target: number, by: Color): boolean {
  const f = fileOf(target);
  // Pawns
  if (by === WHITE) {
    if (f > 0 && target - 9 >= 0 && board[target - 9] === PAWN) return true;
    if (f < 7 && target - 7 >= 0 && board[target - 7] === PAWN) return true;
  } else {
    const bp = PAWN | 8;
    if (f > 0 && target + 7 < 64 && board[target + 7] === bp) return true;
    if (f < 7 && target + 9 < 64 && board[target + 9] === bp) return true;
  }
  const side = by << 3;
  const kn = KNIGHT | side;
  for (const s of KNIGHT_TARGETS[target]) if (board[s] === kn) return true;
  const kg = KING | side;
  for (const s of KING_TARGETS[target]) if (board[s] === kg) return true;
  const q = QUEEN | side, r = ROOK | side, b = BISHOP | side;
  for (let d = 0; d < 8; d++) {
    const ray = RAYS[d][target];
    for (let i = 0; i < ray.length; i++) {
      const p = board[ray[i]];
      if (p === 0) continue;
      if (p === q || (d < 4 ? p === r : p === b)) return true;
      break;
    }
  }
  return false;
}

/** All squares of colour `by` that attack `target` (used for UI/highlights). */
export function attackersOf(board: Int8Array, target: number, by: Color): number[] {
  const out: number[] = [];
  for (let s = 0; s < 64; s++) {
    const p = board[s];
    if (!p || colorOf(p) !== by) continue;
    const t = typeOf(p);
    if (t === PAWN) {
      const dir = by === WHITE ? 8 : -8;
      if (Math.abs(fileOf(s) - fileOf(target)) === 1 && s + dir === target - (fileOf(target) - fileOf(s))) out.push(s);
    } else if (t === KNIGHT) {
      if (KNIGHT_TARGETS[s].includes(target)) out.push(s);
    } else if (t === KING) {
      if (KING_TARGETS[s].includes(target)) out.push(s);
    } else {
      for (let d = t === ROOK ? 0 : t === BISHOP ? 4 : 0; d < (t === ROOK ? 4 : 8); d++) {
        for (const x of RAYS[d][s]) {
          if (x === target) { out.push(s); break; }
          if (board[x]) break;
        }
      }
    }
  }
  return out;
}
