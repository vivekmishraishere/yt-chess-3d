// Pointer → board square. Distinguishes taps from orbit drags (mouse and touch).
import * as THREE from 'three';
import { worldToSquare } from './BoardView';

export interface PickerHandlers {
  onSquare(sq: number): void;
  onHover?(sq: number): void;
  /** Return meshes that should be hit-tested before the board plane (pieces). */
  pickables(): THREE.Object3D[];
  /** If true for the board square under the cursor, it wins over a piece hit (legal-move targets). */
  preferSquare?(sq: number): boolean;
}

export class Picker {
  private ray = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private down: { x: number; y: number; t: number; id: number } | null = null;
  enabled = true;
  private lastHover = -2;

  constructor(private camera: THREE.Camera, private dom: HTMLElement, private h: PickerHandlers) {
    dom.addEventListener('pointerdown', this.onDown);
    dom.addEventListener('pointerup', this.onUp);
    dom.addEventListener('pointermove', this.onMove);
    dom.addEventListener('pointerleave', () => this.hover(-1));
  }

  private onDown = (e: PointerEvent) => {
    if (!e.isPrimary) { this.down = null; return; }
    this.down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
  };

  private onUp = (e: PointerEvent) => {
    const d = this.down;
    this.down = null;
    if (!d || d.id !== e.pointerId || !this.enabled) return;
    const moved = Math.hypot(e.clientX - d.x, e.clientY - d.y);
    const slop = e.pointerType === 'touch' ? 14 : 6;
    if (moved > slop || performance.now() - d.t > 700) return;
    const sq = this.squareAt(e.clientX, e.clientY);
    this.h.onSquare(sq);
  };

  private onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || !this.enabled) return;
    if (this.down) return;
    this.hover(this.squareAt(e.clientX, e.clientY));
  };

  private hover(sq: number) {
    if (sq === this.lastHover) return;
    this.lastHover = sq;
    this.h.onHover?.(sq);
    this.dom.style.cursor = sq >= 0 ? 'pointer' : '';
  }

  squareAt(clientX: number, clientY: number): number {
    const r = this.dom.getBoundingClientRect();
    this.ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    const p = new THREE.Vector3();
    const planeSq = this.ray.ray.intersectPlane(this.plane, p) ? worldToSquare(p.x, p.z) : -1;
    if (planeSq >= 0 && this.h.preferSquare?.(planeSq)) return planeSq;
    const hits = this.ray.intersectObjects(this.h.pickables(), false);
    for (const hit of hits) {
      let o: THREE.Object3D | null = hit.object;
      while (o && o.userData.square === undefined) o = o.parent;
      if (o && o.userData.square !== undefined) return o.userData.square as number;
    }
    return planeSq;
  }
}
