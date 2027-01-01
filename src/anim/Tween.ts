// Lightweight promise-based tweens driven by the master Ticker (scaled time).
import { ticker } from './Ticker';
import { type Ease, easeInOutCubic } from './ease';

export interface TweenOpts {
  duration: number;
  ease?: Ease;
  delay?: number;
  /** Use real (unscaled) time — for UI/camera that should ignore slow-mo. */
  realtime?: boolean;
  onUpdate: (t: number, raw: number) => void;
  onComplete?: () => void;
}

export interface TweenHandle {
  promise: Promise<void>;
  /** Jump to the end state immediately. */
  finish(): void;
  /** Stop without applying the end state. */
  cancel(): void;
  done: boolean;
}

const active = new Set<TweenHandle>();

export function tween(o: TweenOpts): TweenHandle {
  const ease = o.ease ?? easeInOutCubic;
  let elapsed = -(o.delay ?? 0);
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  let off: () => void = () => {};
  const handle: TweenHandle = {
    promise,
    done: false,
    finish() {
      if (handle.done) return;
      o.onUpdate(1, 1);
      end();
    },
    cancel() {
      if (handle.done) return;
      end(false);
    },
  };
  const end = (complete = true) => {
    handle.done = true;
    off();
    active.delete(handle);
    if (complete) o.onComplete?.();
    resolve();
  };
  if (o.duration <= 0 && (o.delay ?? 0) <= 0) {
    o.onUpdate(1, 1);
    queueMicrotask(() => end());
    active.add(handle);
    return handle;
  }
  off = ticker.add((dt, _t, realDt) => {
    elapsed += o.realtime ? realDt : dt;
    if (elapsed < 0) return;
    const raw = Math.min(1, elapsed / o.duration);
    o.onUpdate(ease(raw), raw);
    if (raw >= 1) end();
  });
  active.add(handle);
  return handle;
}

/** Wait in scaled (or real) seconds. */
export function wait(seconds: number, realtime = false): Promise<void> {
  return tween({ duration: seconds, realtime, onUpdate: () => {} }).promise;
}

/** Fast-forward every running tween (used when skipping). */
export function finishAllTweens() {
  for (const h of [...active]) h.finish();
}
