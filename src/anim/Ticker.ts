// Master clock. Everything that moves reads scaled time from here, so slow-motion
// and pausing apply globally.

export type TickFn = (dt: number, time: number, realDt: number) => void;

export class Ticker {
  /** Global time scale (cinematic slow-motion sets this). */
  timeScale = 1;
  /** Accumulated scaled time in seconds. */
  time = 0;
  realTime = 0;
  private subs = new Set<TickFn>();
  private last = 0;
  private raf = 0;
  private frameTimes: number[] = [];
  fps = 60;

  add(fn: TickFn): () => void {
    this.subs.add(fn);
    return () => this.subs.delete(fn);
  }

  start() {
    this.last = performance.now();
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      // Clamp dt so a background tab doesn't explode simulations.
      const realDt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
      this.last = now;
      this.frameTimes.push(realDt);
      if (this.frameTimes.length > 60) this.frameTimes.shift();
      const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
      this.fps = avg > 0 ? 1 / avg : 60;
      const dt = realDt * this.timeScale;
      this.time += dt;
      this.realTime += realDt;
      for (const fn of this.subs) fn(dt, this.time, realDt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() { cancelAnimationFrame(this.raf); }
}

export const ticker = new Ticker();
