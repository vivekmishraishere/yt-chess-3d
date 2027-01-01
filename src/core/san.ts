// Standard Algebraic Notation (SAN) generation and parsing.
import { Position, uci } from './position';
import { FLAG, KING, PAWN, PIECE_LETTER, type Move, fileOf, rankOf, sqName, typeOf, FILES } from './types';

/** SAN for `m` in `pos` (must be legal). `legal` may be passed to avoid regeneration. */
export function toSan(pos: Position, m: Move, legal: Move[] = pos.legalMoves()): string {
  let san: string;
  if (m.flags & FLAG.CASTLE_K) san = 'O-O';
  else if (m.flags & FLAG.CASTLE_Q) san = 'O-O-O';
  else {
    const t = typeOf(m.piece);
    const isCapture = !!m.captured;
    if (t === PAWN) {
      san = isCapture ? FILES[fileOf(m.from)] + 'x' + sqName(m.to) : sqName(m.to);
      if (m.promotion) san += '=' + PIECE_LETTER[m.promotion];
    } else {
      san = PIECE_LETTER[t];
      // Disambiguation among same-type pieces that can reach the same square.
      const rivals = legal.filter((o) => o.piece === m.piece && o.to === m.to && o.from !== m.from && t !== KING);
      if (rivals.length) {
        const sameFile = rivals.some((o) => fileOf(o.from) === fileOf(m.from));
        const sameRank = rivals.some((o) => rankOf(o.from) === rankOf(m.from));
        if (!sameFile) san += FILES[fileOf(m.from)];
        else if (!sameRank) san += String(rankOf(m.from) + 1);
        else san += sqName(m.from);
      }
      if (isCapture) san += 'x';
      san += sqName(m.to);
    }
  }
  pos.make(m);
  if (pos.inCheck()) san += pos.legalMoves().length === 0 ? '#' : '+';
  pos.unmake();
  return san;
}

const clean = (s: string) => s.replace(/[+#!?]/g, '').replace(/0/g, 'O').replace(/e\.p\.$/, '').trim();

/** Parse SAN (or UCI as a fallback) to a legal move in `pos`, or null. */
export function parseSan(pos: Position, text: string): Move | null {
  const legal = pos.legalMoves();
  const want = clean(text);
  for (const m of legal) {
    if (clean(toSan(pos, m, legal)) === want) return m;
  }
  const u = text.trim().toLowerCase();
  for (const m of legal) if (uci(m) === u) return m;
  // Tolerate missing "=" in promotions (e8Q) and lowercase promotion letters.
  const promo = want.match(/^([a-h]x)?([a-h][18])=?([NBRQnbrq])$/);
  if (promo) {
    const norm = `${promo[1] ?? ''}${promo[2]}=${promo[3].toUpperCase()}`;
    return legal.find((m) => clean(toSan(pos, m, legal)) === norm) ?? null;
  }
  return null;
}
