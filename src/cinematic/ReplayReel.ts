// Best Moments reel: re-stages each recorded moment from its stored board state and replays it
// through the same cinematic system, with captions.
import { Position, captionFor, type Moment, type Color, other } from '../core';
import type { World } from '../app/World';
import type { Director } from './Director';
import { wait } from '../anim/Tween';

export interface ReelCallbacks {
  caption(text: string | null, index: number, total: number): void;
}

export class ReplayReel {
  private stopped = false;
  playing = false;

  constructor(private world: World, private director: Director) {}

  /** Stop the whole reel (current cinematic is skipped too). */
  stop() {
    this.stopped = true;
    this.director.skip();
  }

  /** Skip just the current moment. */
  next() { this.director.skip(); }

  async play(moments: Moment[], names: [string, string], cb: ReelCallbacks): Promise<void> {
    this.stopped = false;
    this.playing = true;
    const w = this.world;
    try {
      for (let i = 0; i < moments.length && !this.stopped; i++) {
        const m = moments[i];
        const before = new Position(m.entry.fenBefore);
        const after = new Position(m.entry.fenAfter);
        w.pieces.sync(before);
        w.board?.setLastMove(-1, -1);
        w.board?.setCheck(before.inCheck() ? before.kings[before.turn] : -1);
        cb.caption(captionFor(m, names), i, moments.length);
        await wait(0.7, true);
        if (this.stopped) break;
        const mv = m.entry.move;
        const mover = m.color as Color;
        const oppKing = after.kings[other(mover)];
        const animate = () => w.pieces.animateMove(mv, { onLand: () => {} });
        if (mv.captured) {
          await this.director.capture(mv, { mate: m.entry.mate, kingSq: oppKing });
        } else if (m.entry.mate) {
          await this.director.checkmate(mv, oppKing, animate);
        } else {
          await this.director.focusMove(mv, animate, m.entry.check ? oppKing : mv.to, m.entry.check);
        }
        w.pieces.sync(after);
        if (m.entry.mate) this.director.restoreToppled(oppKing, mv.to);
        w.board?.setLastMove(mv.from, mv.to);
        w.board?.setCheck(after.inCheck() ? oppKing : -1);
        if (!this.stopped) await wait(0.9, true);
      }
    } finally {
      cb.caption(null, moments.length, moments.length);
      this.playing = false;
    }
  }
}
