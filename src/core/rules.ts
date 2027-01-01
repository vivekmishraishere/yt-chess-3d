// Material-based draw rules.
import type { Position } from './position';
import { BISHOP, KING, KNIGHT, type Color, colorOf, isLightSquare, typeOf } from './types';

/**
 * Dead position by insufficient material (FIDE-standard cases):
 * K v K, K+minor v K, and any number of bishops (either side) all on one square colour.
 */
export function isInsufficientMaterial(pos: Position): boolean {
  let minors = 0, knights = 0;
  const bishopColours = new Set<boolean>();
  for (let s = 0; s < 64; s++) {
    const p = pos.board[s];
    if (!p) continue;
    const t = typeOf(p);
    if (t === KING) continue;
    if (t === KNIGHT) { knights++; minors++; continue; }
    if (t === BISHOP) { minors++; bishopColours.add(isLightSquare(s)); continue; }
    return false; // pawn, rook or queen
  }
  if (minors <= 1) return true;
  return knights === 0 && bishopColours.size === 1;
}

/**
 * Can `c` possibly deliver checkmate by any sequence of legal moves (used when the
 * opponent's flag falls)? Conservative: returns false only for clear-cut cases.
 */
export function canEverMate(pos: Position, c: Color): boolean {
  let mine = 0, mineMinor = 0, theirsNonKing = 0, theirKnights = 0;
  const mineBishopLight = new Set<boolean>();
  let theirOnlyBishopsSameColour = true;
  for (let s = 0; s < 64; s++) {
    const p = pos.board[s];
    if (!p || typeOf(p) === KING) continue;
    const t = typeOf(p);
    if (colorOf(p) === c) {
      mine++;
      if (t === KNIGHT || t === BISHOP) mineMinor++;
      if (t === BISHOP) mineBishopLight.add(isLightSquare(s));
    } else {
      theirsNonKing++;
      if (t === KNIGHT) theirKnights++;
      if (t !== BISHOP) theirOnlyBishopsSameColour = false;
    }
  }
  if (mine === 0) return false; // lone king never mates
  if (mine === 1 && mineMinor === 1) {
    if (theirsNonKing === 0) return false; // K+minor v K
    // K+B v K+B(s) on the same colour complex: no mate possible.
    if (theirKnights === 0 && theirOnlyBishopsSameColour && mineBishopLight.size === 1) {
      let allSame = true;
      for (let s = 0; s < 64; s++) {
        const p = pos.board[s];
        if (p && typeOf(p) === BISHOP && !mineBishopLight.has(isLightSquare(s))) allSame = false;
      }
      if (allSame) return false;
    }
  }
  return true;
}
