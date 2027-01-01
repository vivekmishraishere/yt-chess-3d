// Core chess types. Pure data — no DOM, no Three.js.

export type Color = 0 | 1;
export const WHITE: Color = 0;
export const BLACK: Color = 1;

export type PieceType = 1 | 2 | 3 | 4 | 5 | 6;
export const PAWN = 1 as const;
export const KNIGHT = 2 as const;
export const BISHOP = 3 as const;
export const ROOK = 4 as const;
export const QUEEN = 5 as const;
export const KING = 6 as const;

/** Piece code = type | (color << 3). 0 = empty square. */
export type Piece = number;
export const EMPTY = 0;

export const makePiece = (c: Color, t: PieceType): Piece => t | (c << 3);
export const typeOf = (p: Piece): PieceType => (p & 7) as PieceType;
export const colorOf = (p: Piece): Color => (p >> 3) as Color;
export const other = (c: Color): Color => (c ^ 1) as Color;

export const FLAG = {
  NORMAL: 0,
  CAPTURE: 1,
  DOUBLE: 2,
  EP: 4,
  CASTLE_K: 8,
  CASTLE_Q: 16,
  PROMO: 32,
} as const;

export interface Move {
  from: number;
  to: number;
  /** Moving piece code (before promotion). */
  piece: Piece;
  /** Captured piece code (pawn for en passant), 0 if none. */
  captured: Piece;
  /** Promotion piece type, 0 if none. */
  promotion: number;
  flags: number;
}

export const CASTLE_WK = 1;
export const CASTLE_WQ = 2;
export const CASTLE_BK = 4;
export const CASTLE_BQ = 8;

export const fileOf = (sq: number) => sq & 7;
export const rankOf = (sq: number) => sq >> 3;
export const sq = (file: number, rank: number) => rank * 8 + file;

export const FILES = 'abcdefgh';
export const sqName = (s: number) => FILES[fileOf(s)] + (rankOf(s) + 1);
export const parseSq = (name: string): number => {
  const f = FILES.indexOf(name[0]);
  const r = Number(name[1]) - 1;
  if (f < 0 || !(r >= 0 && r < 8) || name.length !== 2) return -1;
  return sq(f, r);
};

export const PIECE_VALUE: Record<number, number> = { 1: 1, 2: 3, 3: 3, 4: 5, 5: 9, 6: 0 };
export const PIECE_NAME: Record<number, string> = {
  1: 'pawn', 2: 'knight', 3: 'bishop', 4: 'rook', 5: 'queen', 6: 'king',
};
export const PIECE_LETTER: Record<number, string> = { 1: '', 2: 'N', 3: 'B', 4: 'R', 5: 'Q', 6: 'K' };

export const isLightSquare = (s: number) => ((fileOf(s) + rankOf(s)) & 1) === 1;

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
