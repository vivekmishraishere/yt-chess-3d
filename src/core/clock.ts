// Pure chess clock. Time is injected via tick(dtMs), so it is deterministic and testable.
import type { Color } from './types';

export interface ClockSnapshot { remaining: [number, number]; active: Color | null }

export class ChessClock {
  readonly initialMs: number;
  remaining: [number, number];
  active: Color | null = null;
  paused = false;
  flagged: Color | null = null;

  constructor(minutes: number) {
    this.initialMs = minutes * 60_000;
    this.remaining = [this.initialMs, this.initialMs];
  }

  start(color: Color) { this.active = color; this.paused = false; }

  /** Advance time; returns the colour whose flag just fell, if any. */
  tick(dtMs: number): Color | null {
    if (this.active === null || this.paused || this.flagged !== null) return null;
    const c = this.active;
    this.remaining[c] = Math.max(0, this.remaining[c] - dtMs);
    if (this.remaining[c] === 0) { this.flagged = c; return c; }
    return null;
  }

  switchTo(color: Color) { if (this.flagged === null) this.active = color; }
  pause() { this.paused = true; }
  resume() { this.paused = false; }
  stop() { this.active = null; }

  snapshot(): ClockSnapshot { return { remaining: [...this.remaining] as [number, number], active: this.active }; }
  restore(s: ClockSnapshot) { this.remaining = [...s.remaining] as [number, number]; this.active = s.active; this.flagged = null; }

  static format(ms: number): string {
    const total = Math.ceil(ms / 1000);
    const m = Math.floor(total / 60), s = total % 60;
    if (ms < 10_000) return `${Math.floor(ms / 1000)}.${Math.floor((ms % 1000) / 100)}`;
    return `${m}:${String(s).padStart(2, '0')}`;
  }
}
