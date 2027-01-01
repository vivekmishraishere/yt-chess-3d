// Cinematic director: capture leap (crouch → parabolic arc → 0.3x slow-mo impact + shake + shatter →
// ease back), the longer checkmate orbit, and focus shots used by the Best Moments reel.
// Rules are already committed when a cinematic runs; cinematics only present that state, so
// skipping simply fast-forwards to the final pose.
import * as THREE from 'three';
import type { World } from '../app/World';
import { ticker } from '../anim/Ticker';
import { tween } from '../anim/Tween';
import { clamp01, easeInOutCubic, easeInOutSine, easeOutCubic, easeOutQuad, lerp, span, easeInQuad } from '../anim/ease';
import { FLAG, KING, KNIGHT, type Move, colorOf, WHITE } from '../core/types';
import { PieceManager, type PieceObject } from '../render/PieceManager';
import { squareToWorld } from '../render/BoardView';
import { audio } from '../audio/AudioEngine';
import type { CameraPose } from '../render/CameraRig';

export interface CinematicHooks {
  /** Show/hide letterbox bars and the skip hint. */
  letterbox(on: boolean): void;
}

type SpeedFn = (T: number) => number;

/** Smooth pseudo-noise for camera shake. */
const shakeNoise = (t: number, seed: number) =>
  Math.sin(t * 37.1 + seed) * 0.5 + Math.sin(t * 61.7 + seed * 2.3) * 0.3 + Math.sin(t * 13.3 + seed * 4.1) * 0.2;

export class Director {
  running = false;
  private skipFlag = false;

  constructor(private world: World, private hooks: CinematicHooks) {}

  skip() { if (this.running) this.skipFlag = true; }
  get skipping() { return this.skipFlag; }

  /**
   * Drive a timeline in local time T until `duration`. Local time advances at real dt × speed(T),
   * and the global timeScale follows speed(T), so particles/shards slow down with it.
   * Returns true if it completed, false if skipped.
   */
  private run(duration: number, speed: SpeedFn, update: (T: number, dT: number) => void): Promise<boolean> {
    return new Promise((resolve) => {
      let T = 0;
      const off = this.world.addFrameListener((_dt, _t, realDt) => {
        if (this.skipFlag) {
          off();
          ticker.timeScale = 1;
          resolve(false);
          return;
        }
        const s = speed(T);
        ticker.timeScale = s;
        const dT = realDt * s;
        T = Math.min(duration, T + dT);
        update(T, dT);
        if (T >= duration) {
          off();
          ticker.timeScale = 1;
          resolve(true);
        }
      });
    });
  }

  private resetFx() {
    const st = this.world.stage;
    st.shake.set(0, 0, 0);
    st.flash = 0;
    st.bloomBoost = 0;
    st.exposureBoost = 1;
    st.desaturate = 0;
    ticker.timeScale = 1;
  }

  private begin(): CameraPose {
    this.running = true;
    this.skipFlag = false;
    this.hooks.letterbox(true);
    audio.duck(0.6);
    this.world.board?.setMarkersVisible(false);
    return this.world.rig.beginCinematic();
  }

  private async end(pose: CameraPose, easeBack = 0.75) {
    const skipped = this.skipFlag;
    this.resetFx();
    if (skipped) { this.world.shatter.clear(); this.world.burst?.clear(); }
    this.hooks.letterbox(false);
    audio.duck(0);
    await this.world.rig.endCinematic(pose, skipped ? 0.25 : easeBack);
    this.world.board?.setMarkersVisible(true);
    this.running = false;
    this.skipFlag = false;
  }

  /** How many pieces sit between the camera and the look target (line-of-sight blockers). */
  private occlusion(cam: THREE.Vector3, target: THREE.Vector3, ignore: Set<number>): number {
    let score = 0;
    const seg = target.clone().sub(cam);
    const len = seg.length();
    seg.divideScalar(len);
    const p = new THREE.Vector3();
    for (const piece of this.world.pieces.all()) {
      if (ignore.has(piece.square)) continue;
      piece.group.getWorldPosition(p);
      if (Math.hypot(p.x - cam.x, p.z - cam.z) < 0.75 && cam.y < 1.8) score += 4; // camera inside/next to a piece
      for (const hy of [0.25, 0.6, 0.95]) {
        const q = p.clone().setY(hy).sub(cam);
        const t = q.dot(seg);
        if (t < 0 || t > len - 0.3) continue;
        const d = q.sub(seg.clone().multiplyScalar(t)).length();
        // Blockers close to the lens cover more of the frame.
        const near = 1 + Math.max(0, 1.5 - t);
        if (d < 0.45) score += (hy > 0.6 ? 1.5 : 1) * near;
      }
    }
    return score;
  }

  /**
   * Choose a low, dramatic camera beside the attack line. Tries both sides and a few heights and
   * keeps the one with the clearest line of sight (pieces would otherwise block the action).
   */
  private lowAngle(from: THREE.Vector3, to: THREE.Vector3, dist: number, ignore: number[] = []) {
    const cam = this.world.stage.camera;
    const dir = to.clone().sub(from).setY(0);
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1);
    dir.normalize();
    const basePerp = new THREE.Vector3(-dir.z, 0, dir.x);
    const mid = from.clone().lerp(to, 0.6);
    const toCam = cam.position.clone().sub(mid).setY(0);
    const preferred = basePerp.dot(toCam) >= 0 ? 1 : -1;
    const look = from.clone().lerp(to, 0.4).setY(0.45);
    const ign = new Set(ignore);
    let best: { pos: THREE.Vector3; perp: THREE.Vector3; score: number } | null = null;
    for (const sign of [preferred, -preferred]) {
      for (const [hBase, back] of [[0.75, 0.9], [1.25, 1.2], [1.85, 1.5]] as const) {
        const perp = basePerp.clone().multiplyScalar(sign);
        const side = 2.5 + dist * 0.32;
        const pos = mid.clone().addScaledVector(perp, side).addScaledVector(dir, -back - dist * 0.12);
        pos.y = hBase + dist * 0.08;
        const flat = new THREE.Vector2(pos.x, pos.z);
        if (flat.length() > 8.2) { flat.setLength(8.2); pos.x = flat.x; pos.z = flat.y; }
        // Prefer low + the viewer's current side; penalise blockers heavily.
        const score = this.occlusion(pos, look, ign) * 3 + this.occlusion(pos, to.clone().setY(0.45), ign) * 3 +
          (sign === preferred ? 0 : 0.8) + (hBase - 0.75) * 0.9;
        if (!best || score < best.score) best = { pos, perp, score };
      }
    }
    return { pos: best!.pos, look, perp: best!.perp, dir };
  }

  // ------------------------------------------------------------------ capture
  /**
   * The signature capture cinematic. Pieces for `m` must still be in their pre-move squares.
   * When `mate` is set, the impact is heavier and the checkmate orbit follows.
   */
  async capture(m: Move, opts: { mate?: boolean; kingSq?: number; afterLand?: () => void } = {}): Promise<void> {
    const w = this.world;
    const pieces = w.pieces;
    const attacker = pieces.take(m.from);
    const capSq = PieceManager.capturedSquare(m);
    const victim = capSq >= 0 ? pieces.take(capSq) : undefined;
    if (!attacker) return;
    const pose = this.begin();
    const cam = w.stage.camera;

    const from = squareToWorld(m.from);
    const to = squareToWorld(m.to);
    const victimPos = victim ? victim.group.position.clone() : to.clone();
    const dist = from.distanceTo(to);
    const shot = this.lowAngle(from, to, dist, [m.from, capSq]);
    const camStart = shot.pos.clone();
    const camEnd = shot.pos.clone().lerp(shot.look, 0.18).setY(shot.pos.y + 0.25);
    cam.fov = 36;
    cam.updateProjectionMatrix();
    cam.position.copy(camStart);
    cam.lookAt(shot.look);

    const arcH = 0.9 + dist * 0.17;
    const tCrouch0 = 0.12, tCrouch1 = 0.42, tLift = 0.42, tLand = 1.12;
    const tImpact = 1.0;
    const slowHold = 0.26;
    const power = opts.mate ? 1.5 : 1;
    const speed: SpeedFn = (T) => {
      if (T < tImpact - 0.06) return 1;
      if (T < tImpact) return lerp(1, 0.3, (T - (tImpact - 0.06)) / 0.06);
      if (T < tImpact + slowHold) return 0.3;
      if (T < tImpact + slowHold + 0.22) return lerp(0.3, 1, easeInOutSine((T - tImpact - slowHold) / 0.22));
      return 1;
    };
    const duration = 1.75;
    const tilt = new THREE.Vector3(shot.dir.z, 0, -shot.dir.x); // axis perpendicular to travel
    let impacted = false, whooshed = false, landed = false;
    const st = w.stage;

    const impact = () => {
      impacted = true;
      if (victim) {
        w.shatter.explode(victim, pieces.materialSet(victim.color).shard, shot.dir, power);
        w.emitCaptureFx(victimPos.clone().setY(0.35), opts.mate ? 200 : 130);
      }
      audio.impact(victim?.type === 5 || !!opts.mate, true);
    };

    await this.run(duration, speed, (T) => {
      // Crouch
      const c = span(T, tCrouch0, tCrouch1);
      const rel = span(T, tLift, tLift + 0.1);
      const crouch = easeOutCubic(c) * (1 - rel);
      // Leap
      const lt = span(T, tLift, tLand);
      if (lt > 0 && !whooshed) { whooshed = true; audio.whoosh(0.7); }
      const e = easeInOutCubic(lt) * 0.35 + lt * 0.65; // nearly ballistic, softened at ends
      attacker.group.position.lerpVectors(from, to, e);
      attacker.group.position.y = 4 * arcH * e * (1 - e);
      const stretch = lt > 0 && lt < 1 ? Math.sin(lt * Math.PI) * 0.1 : 0;
      const land = span(T, tLand, tLand + 0.3);
      const squash = land > 0 && land < 1 ? Math.sin(land * Math.PI) * 0.14 * (1 - land) : 0;
      const sy = 1 - crouch * 0.2 + stretch - squash;
      const sxz = 1 + crouch * 0.1 - stretch * 0.4 + squash * 0.6;
      attacker.pivot.scale.set(sxz, sy, sxz);
      // Forward tilt during flight (knights get a little extra flourish).
      const tiltAmt = (lt > 0 && lt < 1 ? Math.sin(lt * Math.PI) : 0) * (attacker.type === KNIGHT ? 0.5 : 0.28);
      attacker.group.quaternion.setFromAxisAngle(tilt, -tiltAmt);
      if (!impacted && T >= tImpact) impact();
      if (!landed && T >= tLand) { landed = true; audio.move(); opts.afterLand?.(); }

      // Camera: slow dolly + shake after impact.
      const camT = easeInOutSine(span(T, 0, duration));
      cam.position.lerpVectors(camStart, camEnd, camT);
      const look = shot.look.clone().lerp(to.clone().setY(0.45), easeOutQuad(span(T, 0.45, 1.25)) * 0.75);
      cam.lookAt(look);
      if (impacted) {
        const k = Math.exp(-(T - tImpact) * 7) * 0.13 * power;
        st.shake.set(shakeNoise(T, 1) * k, shakeNoise(T, 2) * k * 0.7, shakeNoise(T, 3) * k);
        const f = Math.exp(-(T - tImpact) * 14);
        st.flash = f * 0.06;
        st.bloomBoost = f * 0.35;
      }
    });

    // Final state (also reached when skipped).
    attacker.group.quaternion.identity();
    attacker.pivot.scale.set(1, 1, 1);
    if (!impacted && victim) victim.group.removeFromParent();
    pieces.place(attacker, m.to);
    if (!landed) opts.afterLand?.();

    if (opts.mate && opts.kingSq !== undefined && !this.skipFlag) {
      this.hooks.letterbox(true);
      await this.mateOrbit(opts.kingSq, m);
    }
    await this.end(pose);
  }

  // ------------------------------------------------------------------- mate
  /** Checkmate for a non-capturing move: play the move, then the orbit. */
  async checkmate(m: Move, kingSq: number, animate: () => Promise<void>): Promise<void> {
    const pose = this.begin();
    // Push the camera in a little while the mating move plays.
    await animate();
    if (!this.skipFlag) await this.mateOrbit(kingSq, m);
    await this.end(pose, 1.0);
  }

  /** Orbit around the mated king while it trembles and topples, in slow motion. */
  private async mateOrbit(kingSq: number, m: Move): Promise<void> {
    const w = this.world;
    const king = w.pieces.get(kingSq);
    if (!king) return;
    audio.checkmate();
    const cam = w.stage.camera;
    const kp = squareToWorld(kingSq);
    const attackFrom = squareToWorld(m.to);
    const away = kp.clone().sub(attackFrom).setY(0);
    if (away.lengthSq() < 1e-6) away.set(1, 0, 0);
    away.normalize();
    const startAz = Math.atan2(cam.position.x - kp.x, cam.position.z - kp.z);
    const sweep = Math.PI * 1.1;
    const st = w.stage;
    cam.fov = 34;
    cam.updateProjectionMatrix();
    let toppled = false;
    const duration = 3.3;
    // Topple direction in the king's local frame (pivot may be rotated for some piece types).
    const localAway = away.clone().applyQuaternion(king.pivot.quaternion.clone().invert());
    await this.run(duration, (T) => (T < 0.25 ? lerp(1, 0.45, T / 0.25) : T > duration - 0.4 ? lerp(0.45, 1, (T - duration + 0.4) / 0.4) : 0.45), (T) => {
      const u = easeInOutSine(span(T, 0, duration));
      const az = startAz + sweep * u;
      const r = lerp(4.2, 3.3, u);
      const h = lerp(1.7, 2.9, easeInOutCubic(u));
      cam.position.set(kp.x + Math.sin(az) * r, h, kp.z + Math.cos(az) * r);
      const ring = new THREE.Vector2(cam.position.x, cam.position.z);
      if (ring.length() > 8.5) { ring.setLength(8.5); cam.position.x = ring.x; cam.position.z = ring.y; }
      cam.lookAt(kp.x, lerp(0.75, 0.35, u), kp.z);
      st.desaturate = 0.3 * clamp01(T / 0.6);
      st.bloomBoost = 0.08 * clamp01(T / 0.6);
      // Trembling king, then topple.
      if (T < 1.4) {
        const k = clamp01(T / 1.2) * 0.04;
        king.pivot.rotation.x = Math.sin(T * 41) * k;
      } else if (!toppled) {
        toppled = true;
        king.pivot.rotation.x = 0;
        void this.toppleKing(king, localAway);
      }
    });
    if (!toppled) {
      king.pivot.rotation.set(0, king.pivot.rotation.y, 0);
      void this.toppleKing(king, localAway, true);
    }
  }

  /** Topple `king` away along local direction `dirLocal` (instant for restoring final states). */
  async toppleKing(king: PieceObject, dirLocal: THREE.Vector3, instant = false) {
    const axis = new THREE.Vector3(dirLocal.z, 0, -dirLocal.x).normalize();
    const target = new THREE.Quaternion().setFromAxisAngle(axis, Math.PI / 2 - 0.1);
    const apply = (t: number) => {
      const q = new THREE.Quaternion().slerpQuaternions(new THREE.Quaternion(), target, t);
      king.body.quaternion.copy(q);
      king.body.position.copy(dirLocal).multiplyScalar(0.3 * t).setY(0.05 * Math.sin(t * Math.PI));
      for (const c of king.pivot.children) if (c !== king.body && c.name !== 'felt') { c.quaternion.copy(q); c.position.copy(king.body.position); }
    };
    if (instant) { apply(1); return; }
    await tween({
      duration: 0.9, ease: (t) => (t < 0.8 ? easeInQuad(t / 0.8) : 1 - Math.sin((t - 0.8) / 0.2 * Math.PI) * 0.04),
      onUpdate: (t) => apply(t),
      onComplete: () => { audio.impact(true, true); this.world.emitCaptureFx(new THREE.Vector3().setFromMatrixPosition(king.body.matrixWorld).setY(0.2), 60); },
    }).promise;
  }

  // ------------------------------------------------------------- replay shots
  /** Hero shot for non-capture replay moments: camera pushes in on the action. */
  async focusMove(m: Move, animate: () => Promise<void>, focusSq: number, check: boolean): Promise<void> {
    const w = this.world;
    const pose = this.begin();
    const cam = w.stage.camera;
    const from = squareToWorld(m.from), to = squareToWorld(m.to);
    const focus = squareToWorld(focusSq);
    const shot = this.lowAngle(from, to, from.distanceTo(to), [m.from, m.to]);
    const start = shot.pos.clone().setY(shot.pos.y + 0.8);
    const endPos = focus.clone().add(shot.pos.clone().sub(focus).setY(0).setLength(3.1)).setY(1.4);
    cam.fov = 38;
    cam.updateProjectionMatrix();
    let played = false;
    let anim: Promise<void> = Promise.resolve();
    await this.run(2.4, (T) => (check && T > 1.1 && T < 1.9 ? 0.45 : 1), (T) => {
      if (!played && T > 0.15) { played = true; anim = animate(); }
      const u = easeInOutCubic(span(T, 0, 2.4));
      cam.position.lerpVectors(start, endPos, u);
      cam.lookAt(focus.x, 0.5, focus.z);
      if (check && T > 1.0) w.stage.bloomBoost = 0.3 * clamp01((T - 1.0) / 0.3);
    });
    if (!played) anim = animate();
    await anim;
    await this.end(pose, 0.6);
  }

  /** Leave the mated king lying down after the board is re-synced. */
  restoreToppled(kingSq: number, attackerSq: number) {
    const king = this.world.pieces.get(kingSq);
    if (!king || king.type !== KING) return;
    const away = squareToWorld(kingSq).sub(squareToWorld(attackerSq)).setY(0);
    if (away.lengthSq() < 1e-6) away.set(1, 0, 0);
    away.normalize().applyQuaternion(king.pivot.quaternion.clone().invert());
    void this.toppleKing(king, away, true);
  }

  static isCapture(m: Move) { return !!m.captured || !!(m.flags & FLAG.EP); }
  static moverColor(m: Move) { return colorOf(m.piece) === WHITE ? 0 : 1; }
}
