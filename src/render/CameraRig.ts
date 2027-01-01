// Orbit controls with limits, eased swing to the current player's side, top-down 2D mode,
// and hand-off to the cinematic director.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { tween, type TweenHandle } from '../anim/Tween';
import { angleDelta, easeInOutCubic, easeInOutQuint } from '../anim/ease';
import type { Color } from '../core/types';

export interface CameraPose { position: THREE.Vector3; target: THREE.Vector3; fov: number }

export class CameraRig {
  readonly controls: OrbitControls;
  private swing: TweenHandle | null = null;
  topDown = false;
  side: Color = 0;
  private savedPolar = 0.9;
  private savedRadius = 13;
  private cinematic = false;
  baseFov: number;

  constructor(readonly camera: THREE.PerspectiveCamera, dom: HTMLElement) {
    this.controls = new OrbitControls(camera, dom);
    const c = this.controls;
    c.enableDamping = true;
    c.dampingFactor = 0.08;
    c.enablePan = false;
    c.minDistance = 7.5;
    c.maxDistance = 22;
    c.minPolarAngle = 0.0;
    c.maxPolarAngle = 1.36;
    c.rotateSpeed = 0.6;
    c.zoomSpeed = 0.8;
    c.target.set(0, 0.2, 0);
    this.baseFov = camera.fov;
    this.setSpherical(13, 0.9, 0);
  }

  get isCinematic() { return this.cinematic; }

  private spherical(): THREE.Spherical {
    const off = this.camera.position.clone().sub(this.controls.target);
    return new THREE.Spherical().setFromVector3(off);
  }

  setSpherical(radius: number, polar: number, azimuth: number) {
    const off = new THREE.Vector3().setFromSpherical(new THREE.Spherical(radius, polar, azimuth));
    this.camera.position.copy(this.controls.target).add(off);
    this.camera.lookAt(this.controls.target);
  }

  /** Smoothly return to the default overview from `color`'s side. */
  reset(color: Color, duration = 1.4): Promise<void> {
    this.swing?.cancel();
    this.topDown = false;
    this.controls.enableRotate = true;
    this.side = color;
    const tgt0 = this.controls.target.clone();
    const tgt1 = new THREE.Vector3(0, 0.2, 0);
    const s = this.spherical();
    const a0 = s.theta, a1 = a0 + angleDelta(a0, CameraRig.sideAzimuth(color));
    const portrait = this.camera.aspect < 0.9;
    // Fit the framed board (~10 units wide) horizontally on narrow screens.
    const hHalf = Math.atan(Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.aspect);
    const fit = 4.95 / Math.tan(hHalf);
    const r1 = THREE.MathUtils.clamp(portrait ? fit : 13, 12, this.controls.maxDistance);
    const p1 = portrait ? 0.6 : 0.88;
    const r0 = s.radius, p0 = s.phi;
    this.swing = tween({
      duration, ease: easeInOutCubic, realtime: true,
      onUpdate: (t) => {
        this.controls.target.lerpVectors(tgt0, tgt1, t);
        this.setSpherical(THREE.MathUtils.lerp(r0, r1, t), THREE.MathUtils.lerp(p0, p1, t), THREE.MathUtils.lerp(a0, a1, t));
      },
    });
    return this.swing.promise;
  }

  /** Azimuth looking from `color`'s side of the board. */
  static sideAzimuth(color: Color) { return color === 0 ? 0 : Math.PI; }

  /** Smoothly orbit to `color`'s side (keeps the player's chosen height/zoom). */
  faceSide(color: Color, duration = 1.3): Promise<void> {
    this.side = color;
    if (this.cinematic) return Promise.resolve();
    this.swing?.cancel();
    const s = this.spherical();
    const a0 = s.theta;
    const a1 = a0 + angleDelta(a0, CameraRig.sideAzimuth(color));
    const r0 = s.radius, p0 = s.phi;
    const p1 = this.topDown ? 0.0001 : THREE.MathUtils.clamp(p0, 0.55, 1.15);
    this.swing = tween({
      duration, ease: easeInOutCubic, realtime: true,
      onUpdate: (t) => this.setSpherical(r0, THREE.MathUtils.lerp(p0, p1, t), THREE.MathUtils.lerp(a0, a1, t)),
    });
    return this.swing.promise;
  }

  setTopDown(on: boolean, duration = 0.9): Promise<void> {
    if (this.cinematic) return Promise.resolve();
    this.swing?.cancel();
    const s = this.spherical();
    if (on && !this.topDown) { this.savedPolar = s.phi; this.savedRadius = s.radius; }
    this.topDown = on;
    this.controls.enableRotate = !on;
    const a0 = s.theta;
    const a1 = a0 + angleDelta(a0, CameraRig.sideAzimuth(this.side));
    const p0 = s.phi, p1 = on ? 0.0001 : this.savedPolar;
    const aspect = this.camera.aspect;
    const fitRadius = aspect < 1 ? 15.5 / Math.max(0.55, aspect) * 0.75 : 14.5;
    const r0 = s.radius, r1 = on ? fitRadius : this.savedRadius;
    this.swing = tween({
      duration, ease: easeInOutQuint, realtime: true,
      onUpdate: (t) => this.setSpherical(
        THREE.MathUtils.lerp(r0, r1, t), THREE.MathUtils.lerp(p0, p1, t), THREE.MathUtils.lerp(a0, a1, t)),
    });
    return this.swing.promise;
  }

  getPose(): CameraPose {
    return { position: this.camera.position.clone(), target: this.controls.target.clone(), fov: this.camera.fov };
  }

  /** Hand control to a cinematic: orbit input disabled, camera driven externally. */
  beginCinematic(): CameraPose {
    this.swing?.cancel();
    this.cinematic = true;
    this.controls.enabled = false;
    return this.getPose();
  }

  /** Ease back from wherever the cinematic left the camera to `pose`. */
  async endCinematic(pose: CameraPose, duration = 0.8): Promise<void> {
    const p0 = this.camera.position.clone();
    const look0 = this.currentLookTarget();
    const f0 = this.camera.fov;
    if (duration > 0) {
      await tween({
        duration, ease: easeInOutCubic, realtime: true,
        onUpdate: (t) => {
          this.camera.position.lerpVectors(p0, pose.position, t);
          const look = look0.clone().lerp(pose.target, t);
          this.camera.fov = THREE.MathUtils.lerp(f0, pose.fov, t);
          this.camera.updateProjectionMatrix();
          this.camera.lookAt(look);
        },
      }).promise;
    }
    this.camera.position.copy(pose.position);
    this.camera.fov = pose.fov;
    this.camera.updateProjectionMatrix();
    this.controls.target.copy(pose.target);
    this.camera.lookAt(pose.target);
    this.cinematic = false;
    this.controls.enabled = true;
    this.controls.enableRotate = !this.topDown;
    this.controls.update();
  }

  /** Point ~10 units ahead of the camera, used to blend look targets. */
  currentLookTarget(): THREE.Vector3 {
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    const dist = this.camera.position.distanceTo(this.controls.target);
    return this.camera.position.clone().add(dir.multiplyScalar(dist));
  }

  update() {
    if (!this.cinematic) this.controls.update();
  }
}
