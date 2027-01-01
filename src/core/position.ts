// Board state, FEN I/O, make/unmake and legal move generation.
import {
  BISHOP, BLACK, CASTLE_BK, CASTLE_BQ, CASTLE_WK, CASTLE_WQ, FLAG, KING, KNIGHT, PAWN, QUEEN, ROOK,
  WHITE, type Color, type Move, type Piece, colorOf, fileOf, makePiece, other, parseSq, rankOf, sqName, typeOf,
  FILES, START_FEN,
} from './types';
import { KING_TARGETS, KNIGHT_TARGETS, RAYS, isSquareAttacked } from './attacks';
import { CASTLE_HI, CASTLE_LO, EP_HI, EP_LO, PIECE_HI, PIECE_LO, SIDE_HI, SIDE_LO } from './zobrist';

/** Castling rights that survive a piece leaving/arriving on each square. */
const CASTLE_MASK = new Uint8Array(64).fill(15);
CASTLE_MASK[0] = 15 & ~CASTLE_WQ;
CASTLE_MASK[7] = 15 & ~CASTLE_WK;
CASTLE_MASK[4] = 15 & ~(CASTLE_WK | CASTLE_WQ);
CASTLE_MASK[56] = 15 & ~CASTLE_BQ;
CASTLE_MASK[63] = 15 & ~CASTLE_BK;
CASTLE_MASK[60] = 15 & ~(CASTLE_BK | CASTLE_BQ);

interface Undo {
  move: Move;
  castling: number;
  ep: number;
  halfmove: number;
  fullmove: number;
  hashLo: number;
  hashHi: number;
}

const FEN_PIECES = 'pnbrqk';

export class Position {
  board = new Int8Array(64);
  turn: Color = WHITE;
  castling = 0;
  /** En passant target square (the square passed over), -1 if none. */
  ep = -1;
  halfmove = 0;
  fullmove = 1;
  kings: [number, number] = [-1, -1];
  /** Zobrist hash of pieces + side + castling (ep handled by repetitionKey). */
  hashLo = 0;
  hashHi = 0;
  private stack: Undo[] = [];

  constructor(fen: string = START_FEN) {
    this.loadFen(fen);
  }

  clone(): Position {
    const p = new Position(this.fen());
    return p;
  }

  // ---------------------------------------------------------------- FEN
  loadFen(fen: string) {
    const parts = fen.trim().split(/\s+/);
    if (parts.length < 4) throw new Error(`Invalid FEN: ${fen}`);
    const [placement, side, castle, ep, half = '0', full = '1'] = parts;
    this.board.fill(0);
    this.kings = [-1, -1];
    const rows = placement.split('/');
    if (rows.length !== 8) throw new Error(`Invalid FEN rows: ${fen}`);
    for (let i = 0; i < 8; i++) {
      const rank = 7 - i;
      let file = 0;
      for (const ch of rows[i]) {
        if (/\d/.test(ch)) { file += Number(ch); continue; }
        const t = FEN_PIECES.indexOf(ch.toLowerCase());
        if (t < 0 || file > 7) throw new Error(`Invalid FEN piece: ${fen}`);
        const c: Color = ch === ch.toLowerCase() ? BLACK : WHITE;
        const s = rank * 8 + file;
        this.board[s] = makePiece(c, (t + 1) as 1);
        if (t + 1 === KING) this.kings[c] = s;
        file++;
      }
      if (file !== 8) throw new Error(`Invalid FEN row length: ${fen}`);
    }
    if (this.kings[0] < 0 || this.kings[1] < 0) throw new Error(`FEN missing king: ${fen}`);
    this.turn = side === 'b' ? BLACK : WHITE;
    this.castling = 0;
    if (castle.includes('K')) this.castling |= CASTLE_WK;
    if (castle.includes('Q')) this.castling |= CASTLE_WQ;
    if (castle.includes('k')) this.castling |= CASTLE_BK;
    if (castle.includes('q')) this.castling |= CASTLE_BQ;
    this.ep = ep === '-' ? -1 : parseSq(ep);
    this.halfmove = Number(half) || 0;
    this.fullmove = Number(full) || 1;
    this.stack = [];
    this.recomputeHash();
  }

  fen(): string {
    let out = '';
    for (let r = 7; r >= 0; r--) {
      let empty = 0;
      for (let f = 0; f < 8; f++) {
        const p = this.board[r * 8 + f];
        if (!p) { empty++; continue; }
        if (empty) { out += empty; empty = 0; }
        const ch = FEN_PIECES[typeOf(p) - 1];
        out += colorOf(p) === WHITE ? ch.toUpperCase() : ch;
      }
      if (empty) out += empty;
      if (r) out += '/';
    }
    let c = '';
    if (this.castling & CASTLE_WK) c += 'K';
    if (this.castling & CASTLE_WQ) c += 'Q';
    if (this.castling & CASTLE_BK) c += 'k';
    if (this.castling & CASTLE_BQ) c += 'q';
    return `${out} ${this.turn === WHITE ? 'w' : 'b'} ${c || '-'} ${this.ep >= 0 ? sqName(this.ep) : '-'} ${this.halfmove} ${this.fullmove}`;
  }

  private recomputeHash() {
    let lo = 0, hi = 0;
    for (let s = 0; s < 64; s++) {
      const p = this.board[s];
      if (p) { lo ^= PIECE_LO[p * 64 + s]; hi ^= PIECE_HI[p * 64 + s]; }
    }
    if (this.turn === BLACK) { lo ^= SIDE_LO; hi ^= SIDE_HI; }
    lo ^= CASTLE_LO[this.castling]; hi ^= CASTLE_HI[this.castling];
    this.hashLo = lo >>> 0; this.hashHi = hi >>> 0;
  }

  // ------------------------------------------------------------ queries
  pieceAt(s: number): Piece { return this.board[s]; }

  isAttacked(s: number, by: Color) { return isSquareAttacked(this.board, s, by); }

  inCheck(c: Color = this.turn) { return isSquareAttacked(this.board, this.kings[c], other(c)); }

  // ---------------------------------------------------------- make/unmake
  private toggle(p: Piece, s: number) {
    this.hashLo = (this.hashLo ^ PIECE_LO[p * 64 + s]) >>> 0;
    this.hashHi = (this.hashHi ^ PIECE_HI[p * 64 + s]) >>> 0;
  }

  make(m: Move) {
    const b = this.board;
    const us = this.turn;
    this.stack.push({
      move: m, castling: this.castling, ep: this.ep, halfmove: this.halfmove,
      fullmove: this.fullmove, hashLo: this.hashLo, hashHi: this.hashHi,
    });

    // Remove captured piece.
    if (m.flags & FLAG.EP) {
      const cs = m.to + (us === WHITE ? -8 : 8);
      this.toggle(b[cs], cs);
      b[cs] = 0;
    } else if (m.captured) {
      this.toggle(b[m.to], m.to);
      b[m.to] = 0;
    }

    // Move the piece.
    this.toggle(m.piece, m.from);
    b[m.from] = 0;
    const placed = m.promotion ? makePiece(us, m.promotion as 2) : m.piece;
    b[m.to] = placed;
    this.toggle(placed, m.to);

    if (typeOf(m.piece) === KING) {
      this.kings[us] = m.to;
      if (m.flags & FLAG.CASTLE_K) {
        const rf = m.from + 3, rt = m.from + 1;
        const rook = b[rf];
        this.toggle(rook, rf); b[rf] = 0; b[rt] = rook; this.toggle(rook, rt);
      } else if (m.flags & FLAG.CASTLE_Q) {
        const rf = m.from - 4, rt = m.from - 1;
        const rook = b[rf];
        this.toggle(rook, rf); b[rf] = 0; b[rt] = rook; this.toggle(rook, rt);
      }
    }

    const oldCastle = this.castling;
    this.castling &= CASTLE_MASK[m.from] & CASTLE_MASK[m.to];
    if (oldCastle !== this.castling) {
      this.hashLo = (this.hashLo ^ CASTLE_LO[oldCastle] ^ CASTLE_LO[this.castling]) >>> 0;
      this.hashHi = (this.hashHi ^ CASTLE_HI[oldCastle] ^ CASTLE_HI[this.castling]) >>> 0;
    }

    this.ep = m.flags & FLAG.DOUBLE ? (m.from + m.to) >> 1 : -1;
    this.halfmove = typeOf(m.piece) === PAWN || m.captured ? 0 : this.halfmove + 1;
    if (us === BLACK) this.fullmove++;
    this.turn = other(us);
    this.hashLo = (this.hashLo ^ SIDE_LO) >>> 0;
    this.hashHi = (this.hashHi ^ SIDE_HI) >>> 0;
  }

  unmake() {
    const u = this.stack.pop();
    if (!u) throw new Error('unmake with empty stack');
    const m = u.move;
    const b = this.board;
    const us = other(this.turn);
    this.turn = us;

    b[m.from] = m.piece;
    b[m.to] = 0;
    if (m.flags & FLAG.EP) {
      b[m.to + (us === WHITE ? -8 : 8)] = m.captured;
    } else if (m.captured) {
      b[m.to] = m.captured;
    }
    if (typeOf(m.piece) === KING) {
      this.kings[us] = m.from;
      if (m.flags & FLAG.CASTLE_K) { b[m.from + 3] = b[m.from + 1]; b[m.from + 1] = 0; }
      else if (m.flags & FLAG.CASTLE_Q) { b[m.from - 4] = b[m.from - 1]; b[m.from - 1] = 0; }
    }
    this.castling = u.castling;
    this.ep = u.ep;
    this.halfmove = u.halfmove;
    this.fullmove = u.fullmove;
    this.hashLo = u.hashLo;
    this.hashHi = u.hashHi;
  }

  // ------------------------------------------------------- move generation
  private add(out: Move[], from: number, to: number, piece: Piece, captured: Piece, flags: number) {
    out.push({ from, to, piece, captured, promotion: 0, flags });
  }

  private addPawn(out: Move[], from: number, to: number, piece: Piece, captured: Piece, flags: number) {
    const r = rankOf(to);
    if (r === 7 || r === 0) {
      for (const pr of [QUEEN, ROOK, BISHOP, KNIGHT]) {
        out.push({ from, to, piece, captured, promotion: pr, flags: flags | FLAG.PROMO });
      }
    } else {
      out.push({ from, to, piece, captured, promotion: 0, flags });
    }
  }

  /** Pseudo-legal moves (may leave own king in check). Castling is fully validated here. */
  pseudoMoves(out: Move[] = []): Move[] {
    const b = this.board;
    const us = this.turn, them = other(us);
    for (let s = 0; s < 64; s++) {
      const p = b[s];
      if (!p || colorOf(p) !== us) continue;
      const t = typeOf(p);
      if (t === PAWN) {
        const dir = us === WHITE ? 8 : -8;
        const startRank = us === WHITE ? 1 : 6;
        const one = s + dir;
        if (one >= 0 && one < 64 && !b[one]) {
          this.addPawn(out, s, one, p, 0, FLAG.NORMAL);
          const two = one + dir;
          if (rankOf(s) === startRank && !b[two]) this.add(out, s, two, p, 0, FLAG.DOUBLE);
        }
        const f = fileOf(s);
        for (const df of [-1, 1]) {
          if ((df < 0 && f === 0) || (df > 0 && f === 7)) continue;
          const to = one + df;
          if (to < 0 || to >= 64) continue;
          const c = b[to];
          if (c && colorOf(c) === them) this.addPawn(out, s, to, p, c, FLAG.CAPTURE);
          else if (to === this.ep && !c) this.add(out, s, to, p, PAWN | (them << 3), FLAG.CAPTURE | FLAG.EP);
        }
      } else if (t === KNIGHT || t === KING) {
        const targets = t === KNIGHT ? KNIGHT_TARGETS[s] : KING_TARGETS[s];
        for (const to of targets) {
          const c = b[to];
          if (!c) this.add(out, s, to, p, 0, FLAG.NORMAL);
          else if (colorOf(c) === them) this.add(out, s, to, p, c, FLAG.CAPTURE);
        }
        if (t === KING) this.castleMoves(out, s, p);
      } else {
        const d0 = t === BISHOP ? 4 : 0;
        const d1 = t === ROOK ? 4 : 8;
        for (let d = d0; d < d1; d++) {
          const ray = RAYS[d][s];
          for (let i = 0; i < ray.length; i++) {
            const to = ray[i];
            const c = b[to];
            if (!c) { this.add(out, s, to, p, 0, FLAG.NORMAL); continue; }
            if (colorOf(c) === them) this.add(out, s, to, p, c, FLAG.CAPTURE);
            break;
          }
        }
      }
    }
    return out;
  }

  private castleMoves(out: Move[], s: number, king: Piece) {
    const us = this.turn, them = other(us);
    const home = us === WHITE ? 4 : 60;
    if (s !== home) return;
    const rook = ROOK | (us << 3);
    const kRight = us === WHITE ? CASTLE_WK : CASTLE_BK;
    const qRight = us === WHITE ? CASTLE_WQ : CASTLE_BQ;
    if (!(this.castling & (kRight | qRight))) return;
    const b = this.board;
    if (isSquareAttacked(b, s, them)) return; // cannot castle out of check
    if (this.castling & kRight && b[s + 3] === rook && !b[s + 1] && !b[s + 2] &&
        !isSquareAttacked(b, s + 1, them) && !isSquareAttacked(b, s + 2, them)) {
      this.add(out, s, s + 2, king, 0, FLAG.CASTLE_K);
    }
    if (this.castling & qRight && b[s - 4] === rook && !b[s - 1] && !b[s - 2] && !b[s - 3] &&
        !isSquareAttacked(b, s - 1, them) && !isSquareAttacked(b, s - 2, them)) {
      this.add(out, s, s - 2, king, 0, FLAG.CASTLE_Q);
    }
  }

  /** Fully legal moves for the side to move. */
  legalMoves(): Move[] {
    const pseudo = this.pseudoMoves();
    const legal: Move[] = [];
    const us = this.turn, them = other(us);
    for (const m of pseudo) {
      this.make(m);
      if (!isSquareAttacked(this.board, this.kings[us], them)) legal.push(m);
      this.unmake();
    }
    return legal;
  }

  /** Repetition key: pieces + side + castling + ep file only if an ep capture is actually legal. */
  repetitionKey(legal: Move[] = this.legalMoves()): string {
    let lo = this.hashLo, hi = this.hashHi;
    if (this.ep >= 0 && legal.some((m) => m.flags & FLAG.EP)) {
      lo = (lo ^ EP_LO[fileOf(this.ep)]) >>> 0;
      hi = (hi ^ EP_HI[fileOf(this.ep)]) >>> 0;
    }
    return hi.toString(16) + ':' + lo.toString(16);
  }

  /** Count leaf nodes to the given depth (perft). */
  perft(depth: number): number {
    if (depth === 0) return 1;
    const moves = this.legalMoves();
    if (depth === 1) return moves.length;
    let n = 0;
    for (const m of moves) { this.make(m); n += this.perft(depth - 1); this.unmake(); }
    return n;
  }

  /** Perft split by root move — debugging aid. */
  divide(depth: number): Record<string, number> {
    const out: Record<string, number> = {};
    for (const m of this.legalMoves()) {
      this.make(m);
      out[uci(m)] = this.perft(depth - 1);
      this.unmake();
    }
    return out;
  }
}

export function uci(m: Move): string {
  return sqName(m.from) + sqName(m.to) + (m.promotion ? 'nbrq'[m.promotion - 2] : '');
}

export { FILES };
