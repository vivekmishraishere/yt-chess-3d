// Game: history, undo, results and all end-of-game rules.
import { Position } from './position';
import { canEverMate, isInsufficientMaterial } from './rules';
import { toSan } from './san';
import { type Color, type Move, START_FEN, other, typeOf, PAWN, rankOf } from './types';

export type ResultReason =
  | 'checkmate' | 'resignation' | 'timeout'
  | 'stalemate' | 'threefold' | 'fifty-move' | 'insufficient' | 'agreement' | 'timeout-insufficient';

export interface GameResult {
  /** Winning colour, or null for a draw. */
  winner: Color | null;
  reason: ResultReason;
}

export interface HistoryEntry {
  ply: number;
  color: Color;
  move: Move;
  san: string;
  fenBefore: string;
  fenAfter: string;
  check: boolean;
  mate: boolean;
  key: string;
}

export interface MoveInput { from: number; to: number; promotion?: number }

export class Game {
  readonly pos: Position;
  readonly startFen: string;
  history: HistoryEntry[] = [];
  result: GameResult | null = null;
  private repCounts = new Map<string, number>();
  private legalCache: Move[] | null = null;

  constructor(fen: string = START_FEN) {
    this.startFen = fen;
    this.pos = new Position(fen);
    this.bump(this.pos.repetitionKey(this.legalMoves()), 1);
    this.evaluateEnd();
  }

  get turn(): Color { return this.pos.turn; }
  get ply(): number { return this.history.length; }
  get isOver(): boolean { return this.result !== null; }

  legalMoves(): Move[] {
    if (!this.legalCache) this.legalCache = this.pos.legalMoves();
    return this.legalCache;
  }

  movesFrom(sq: number): Move[] {
    if (this.result) return [];
    return this.legalMoves().filter((m) => m.from === sq);
  }

  /** Find a legal move; promotion defaults to undefined which matches only non-promotions. */
  findMove(input: MoveInput): Move | null {
    return this.legalMoves().find((m) => m.from === input.from && m.to === input.to &&
      (m.promotion || 0) === (input.promotion || 0)) ?? null;
  }

  /** True when from→to is a legal pawn move needing a promotion choice. */
  needsPromotion(from: number, to: number): boolean {
    const p = this.pos.pieceAt(from);
    if (typeOf(p) !== PAWN) return false;
    const r = rankOf(to);
    return (r === 7 || r === 0) && this.legalMoves().some((m) => m.from === from && m.to === to);
  }

  inCheck(): boolean { return this.pos.inCheck(); }

  play(input: MoveInput | Move): HistoryEntry {
    if (this.result) throw new Error('Game is over');
    const move = this.findMove(input);
    if (!move) throw new Error('Illegal move');
    const legal = this.legalMoves();
    const san = toSan(this.pos, move, legal);
    const fenBefore = this.pos.fen();
    const color = this.pos.turn;
    this.pos.make(move);
    this.legalCache = null;
    const after = this.legalMoves();
    const check = this.pos.inCheck();
    const key = this.pos.repetitionKey(after);
    this.bump(key, 1);
    const entry: HistoryEntry = {
      ply: this.history.length + 1, color, move, san, fenBefore, fenAfter: this.pos.fen(),
      check, mate: check && after.length === 0, key,
    };
    this.history.push(entry);
    this.evaluateEnd();
    return entry;
  }

  /** Undo the last ply. Clears any result (including resign/draw/timeout). */
  undo(): HistoryEntry | null {
    const last = this.history.pop();
    if (!last) return null;
    this.bump(last.key, -1);
    this.pos.unmake();
    this.legalCache = null;
    this.result = null;
    this.evaluateEnd();
    return last;
  }

  repetitionCount(): number {
    return this.repCounts.get(this.pos.repetitionKey(this.legalMoves())) ?? 0;
  }

  resign(color: Color) { if (!this.result) this.result = { winner: other(color), reason: 'resignation' }; }
  agreeDraw() { if (!this.result) this.result = { winner: null, reason: 'agreement' }; }

  /** `color`'s flag fell. FIDE: draw if the opponent cannot possibly mate. */
  flag(color: Color) {
    if (this.result) return;
    const opp = other(color);
    this.result = canEverMate(this.pos, opp)
      ? { winner: opp, reason: 'timeout' }
      : { winner: null, reason: 'timeout-insufficient' };
  }

  private bump(key: string, d: number) {
    const n = (this.repCounts.get(key) ?? 0) + d;
    if (n <= 0) this.repCounts.delete(key); else this.repCounts.set(key, n);
  }

  /** Automatic end detection after every move. Checkmate takes precedence over draws. */
  private evaluateEnd() {
    const legal = this.legalMoves();
    if (legal.length === 0) {
      this.result = this.pos.inCheck()
        ? { winner: other(this.pos.turn), reason: 'checkmate' }
        : { winner: null, reason: 'stalemate' };
      return;
    }
    if (isInsufficientMaterial(this.pos)) { this.result = { winner: null, reason: 'insufficient' }; return; }
    if (this.repetitionCount() >= 3) { this.result = { winner: null, reason: 'threefold' }; return; }
    if (this.pos.halfmove >= 100) { this.result = { winner: null, reason: 'fifty-move' }; return; }
  }

  /** PGN-style move text: "1. e4 e5 2. Nf3 ..." */
  moveText(): string {
    const startBlack = this.startFen.split(' ')[1] === 'b';
    const fullStart = Number(this.startFen.split(' ')[5] ?? 1) || 1;
    let out = '';
    this.history.forEach((h, i) => {
      const idx = i + (startBlack ? 1 : 0);
      const num = fullStart + Math.floor(idx / 2);
      if (idx % 2 === 0) out += `${num}. `;
      else if (i === 0) out += `${num}... `;
      out += h.san + ' ';
    });
    return out.trim();
  }
}

export const RESULT_TEXT: Record<ResultReason, string> = {
  checkmate: 'Checkmate',
  resignation: 'Resignation',
  timeout: 'Time out',
  stalemate: 'Stalemate',
  threefold: 'Threefold repetition',
  'fifty-move': '50-move rule',
  insufficient: 'Insufficient material',
  agreement: 'Draw agreed',
  'timeout-insufficient': 'Time out vs insufficient material',
};
