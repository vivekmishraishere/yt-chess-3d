// Match controller: one game between two hot-seat players. Rules are committed first,
// then the 3D view (animation or cinematic) catches up.
import * as THREE from 'three';
import {
  ChessClock, type ClockSnapshot, Game, type GameResult, type HistoryEntry, KING, type Move,
  type PieceType, Position, colorOf, typeOf, type Color, FLAG, other,
} from '../core';
import { EventBus } from './EventBus';
import type { World } from './World';
import type { Director } from '../cinematic/Director';
import { PieceManager } from '../render/PieceManager';
import { audio } from '../audio/AudioEngine';
import { settings } from './settings';
import type { MaterialId } from '../render/pieces/materials';
import { squareToWorld } from '../render/BoardView';

export interface Player { name: string; material: MaterialId }

export type MatchEvents = {
  update: void;
  move: HistoryEntry;
  toast: { text: string; kind?: 'check' | 'info' | 'warn' };
  gameOver: GameResult;
  clock: [number, number];
};

export class Match {
  readonly game: Game;
  readonly events = new EventBus<MatchEvents>();
  clock: ChessClock | null;
  private clockStack: ClockSnapshot[] = [];
  selected = -1;
  private legal: Move[] = [];
  busy = false;
  /** Set by the UI: resolves the promotion choice (null = cancelled). */
  pickPromotion: (color: Color) => Promise<PieceType | null> = async () => 5;
  private offFrame: () => void;
  private lowTimeWarned: [boolean, boolean] = [false, false];
  private disposed = false;

  constructor(
    readonly players: [Player, Player],
    clockMinutes: number,
    private world: World,
    private director: Director,
    fen?: string,
  ) {
    this.game = new Game(fen);
    this.clock = clockMinutes > 0 ? new ChessClock(clockMinutes) : null;
    world.pieces.sync(this.game.pos);
    world.board?.setLastMove(-1, -1);
    world.board?.setCheck(-1);
    world.board?.setSelected(-1);
    world.board?.setLegal([], []);
    this.offFrame = world.addFrameListener((_dt, _t, realDt) => this.tick(realDt));
  }

  start() {
    this.clock?.start(this.game.turn);
    audio.gameStart();
    if (settings.get().autoRotate) void this.world.rig.faceSide(this.game.turn, 1.6);
    this.events.emit('update', undefined);
  }

  dispose() {
    this.disposed = true;
    this.offFrame();
  }

  get turn(): Color { return this.game.turn; }
  get over(): boolean { return this.game.isOver; }

  private tick(realDt: number) {
    if (!this.clock || this.over || this.disposed) return;
    // Clock pauses during cinematics and while a promotion choice is pending.
    if (this.director.running || this.busy) return;
    const flagged = this.clock.tick(realDt * 1000);
    this.events.emit('clock', this.clock.remaining);
    const c = this.clock.active;
    if (c !== null && this.clock.remaining[c] < 10_000 && !this.lowTimeWarned[c]) {
      this.lowTimeWarned[c] = true;
      audio.clockLow();
      this.events.emit('toast', { text: `${this.players[c].name}: 10 seconds left!`, kind: 'warn' });
    }
    if (flagged !== null) {
      this.game.flag(flagged);
      this.finish();
    }
  }

  // ----------------------------------------------------------------- input
  onSquare(sq: number) {
    if (this.busy || this.over || this.director.running) return;
    const pos = this.game.pos;
    if (sq < 0) { this.deselect(); return; }
    const piece = pos.pieceAt(sq);
    if (this.selected >= 0) {
      if (sq === this.selected) { this.deselect(); return; }
      const targets = this.legal.filter((m) => m.to === sq);
      if (targets.length) { void this.tryMove(this.selected, sq); return; }
      if (piece && colorOf(piece) === this.turn) { this.select(sq); return; }
      audio.illegal();
      this.deselect();
      return;
    }
    if (piece && colorOf(piece) === this.turn) this.select(sq);
    else if (piece) audio.illegal();
  }

  private select(sq: number) {
    this.selected = sq;
    this.legal = this.game.movesFrom(sq);
    audio.select();
    const b = this.world.board;
    b?.setSelected(sq);
    if (settings.get().showLegalMoves) {
      const quiet = new Set<number>(), caps = new Set<number>();
      for (const m of this.legal) (m.captured ? caps : quiet).add(m.to);
      b?.setLegal([...quiet], [...caps]);
    }
    // Little lift on the selected piece.
    const p = this.world.pieces.get(sq);
    if (p) p.group.position.y = 0.08;
    this.events.emit('update', undefined);
  }

  /** Is `sq` a legal destination of the currently selected piece? */
  isTarget(sq: number) { return this.selected >= 0 && this.legal.some((m) => m.to === sq); }

  deselect() {
    const p = this.selected >= 0 ? this.world.pieces.get(this.selected) : undefined;
    if (p) p.group.position.y = 0;
    this.selected = -1;
    this.legal = [];
    this.world.board?.setSelected(-1);
    this.world.board?.setLegal([], []);
  }

  private async tryMove(from: number, to: number) {
    let promotion: PieceType | undefined;
    if (this.game.needsPromotion(from, to)) {
      this.busy = true;
      const choice = await this.pickPromotion(this.turn);
      this.busy = false;
      if (!choice) { this.deselect(); return; }
      promotion = choice;
    }
    await this.play({ from, to, promotion });
  }

  // ------------------------------------------------------------------ moves
  /** Commit a move to the rules engine, then present it. Returns false if illegal. */
  async play(input: { from: number; to: number; promotion?: number }): Promise<boolean> {
    if (this.busy || this.over) return false;
    const move = this.game.findMove(input);
    if (!move) { audio.illegal(); return false; }
    const lifted = this.world.pieces.get(input.from);
    if (lifted) lifted.group.position.y = 0;
    this.deselect();
    this.busy = true;
    if (this.clock) this.clockStack.push(this.clock.snapshot());
    const entry = this.game.play(move);
    this.events.emit('move', entry);
    this.events.emit('update', undefined);
    try {
      await this.present(entry);
    } finally {
      this.busy = false;
    }
    this.afterMove(entry);
    return true;
  }

  private kingSquare(color: Color, pos: Position = this.game.pos) { return pos.kings[color]; }

  /** Animate (or cinematically present) a move that the engine has already applied. */
  private async present(entry: HistoryEntry) {
    const m = entry.move;
    const w = this.world;
    const cinematic = settings.get().cinematics;
    const isCapture = !!m.captured;
    const mover = colorOf(m.piece);
    const promote = () => { if (m.promotion) audio.promote(); };
    if (entry.mate) {
      const ks = this.kingSquare(other(mover));
      if (cinematic) {
        if (isCapture) await this.director.capture(m, { mate: true, kingSq: ks, afterLand: promote });
        else await this.director.checkmate(m, ks, () => w.pieces.animateMove(m, { onLand: () => audio.move() }));
        w.pieces.sync(this.game.pos);
        this.director.restoreToppled(ks, m.to);
      } else {
        await w.pieces.animateMove(m, { onCapture: (v) => this.quickShatter(v, m), onLand: () => audio.move() });
        w.pieces.sync(this.game.pos);
        this.director.restoreToppled(ks, m.to);
        audio.checkmate();
      }
      return;
    }
    if (isCapture && cinematic) {
      await this.director.capture(m, { afterLand: promote });
      if (m.promotion) {
        const p = w.pieces.get(m.to);
        if (p && p.type !== m.promotion) await w.pieces.promote(p, m.promotion as PieceType);
      }
    } else {
      const castle = m.flags & (FLAG.CASTLE_K | FLAG.CASTLE_Q);
      await w.pieces.animateMove(m, {
        onCapture: (v) => this.quickShatter(v, m),
        onLand: () => { if (castle) audio.castle(); else if (!isCapture) audio.move(); promote(); },
      });
    }
    w.pieces.sync(this.game.pos);
  }

  private quickShatter(victim: import('../render/PieceManager').PieceObject, m: Move) {
    const dir = squareToWorld(m.to).sub(squareToWorld(m.from));
    this.world.shatter.explode(victim, this.world.pieces.materialSet(victim.color).shard, dir, 0.8);
    this.world.emitCaptureFx(victim.group.position.clone().setY(0.35), 90);
    audio.impact(false, false);
  }

  private afterMove(entry: HistoryEntry) {
    const b = this.world.board;
    b?.setLastMove(entry.move.from, entry.move.to);
    const inCheck = this.game.inCheck();
    b?.setCheck(inCheck ? this.kingSquare(this.turn) : -1);
    if (inCheck && !entry.mate) {
      audio.check();
      this.events.emit('toast', { text: `Check! ${this.players[this.turn].name}'s king is under attack`, kind: 'check' });
    }
    if (this.over) { this.finish(); return; }
    this.clock?.switchTo(this.turn);
    if (settings.get().autoRotate) void this.world.rig.faceSide(this.turn);
    this.events.emit('update', undefined);
  }

  private finished = false;
  private finish() {
    if (this.finished || !this.game.result) return;
    this.finished = true;
    this.clock?.stop();
    this.deselect();
    const r = this.game.result;
    if (r.winner === null) audio.draw(); else if (r.reason !== 'checkmate') audio.victory();
    this.events.emit('update', undefined);
    this.events.emit('gameOver', r);
  }

  // ---------------------------------------------------------------- actions
  canUndo() { return !this.busy && !this.director.running && this.game.history.length > 0 && !this.over; }

  undo(): boolean {
    if (!this.canUndo()) return false;
    const last = this.game.undo();
    if (!last) return false;
    if (this.clock) {
      const snap = this.clockStack.pop();
      if (snap) this.clock.restore(snap);
      this.clock.switchTo(this.turn);
    }
    this.deselect();
    this.world.pieces.sync(this.game.pos);
    const prev = this.game.history.at(-1);
    this.world.board?.setLastMove(prev ? prev.move.from : -1, prev ? prev.move.to : -1);
    this.world.board?.setCheck(this.game.inCheck() ? this.kingSquare(this.turn) : -1);
    audio.uiClick();
    if (settings.get().autoRotate) void this.world.rig.faceSide(this.turn);
    this.events.emit('update', undefined);
    return true;
  }

  resign(color: Color = this.turn) {
    if (this.over) return;
    this.game.resign(color);
    this.finish();
  }

  agreeDraw() {
    if (this.over) return;
    this.game.agreeDraw();
    this.finish();
  }

  /** Captured pieces (type list) taken BY each colour, plus material balance for white. */
  captured(): { byColor: [PieceType[], PieceType[]]; balance: number } {
    const by: [PieceType[], PieceType[]] = [[], []];
    for (const h of this.game.history) if (h.move.captured) by[h.color].push(typeOf(h.move.captured));
    const val = (t: PieceType) => ({ 1: 1, 2: 3, 3: 3, 4: 5, 5: 9, 6: 0 })[t];
    let balance = 0;
    for (const t of by[0]) balance += val(t);
    for (const t of by[1]) balance -= val(t);
    for (const h of this.game.history) if (h.move.promotion) balance += (h.color === 0 ? 1 : -1) * (val(h.move.promotion as PieceType) - 1);
    by[0].sort((a, b) => b - a);
    by[1].sort((a, b) => b - a);
    return { byColor: by, balance };
  }

  /** Position helper for replay and UI. */
  static kingOf(pos: Position, c: Color) { return pos.kings[c]; }
  static isKing(p: number) { return typeOf(p) === KING; }
  static capturedSq(m: Move) { return PieceManager.capturedSquare(m); }
  static vec(sq: number) { return squareToWorld(sq, new THREE.Vector3()); }
}
