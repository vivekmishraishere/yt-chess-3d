// The 3D world: stage + camera rig + current arena + board + pieces + shared FX.
import * as THREE from 'three';
import { Stage } from '../render/Stage';
import { CameraRig } from '../render/CameraRig';
import { BoardView } from '../render/BoardView';
import { PieceManager } from '../render/PieceManager';
import { ticker } from '../anim/Ticker';
import type { ArenaDef, ArenaId } from '../arenas/types';
import { getArena } from '../arenas/registry';
import type { QualityProfile } from './quality';
import type { MaterialId } from '../render/pieces/materials';
import type { Position } from '../core/position';
import { ParticleSystem } from '../fx/Particles';
import { Shatter } from '../fx/Shatter';
import { repairTreeNormals } from '../render/normals';

export class World {
  readonly stage: Stage;
  readonly rig: CameraRig;
  readonly pieces: PieceManager;
  board: BoardView | null = null;
  arena: ArenaDef | null = null;
  burst: ParticleSystem | null = null;
  readonly shatter: Shatter;
  /** Slow idle orbit used on menu screens. */
  idleOrbit = false;
  private idleSpeed = 0.06;
  private loading: Promise<void> | null = null;
  private onFrame = new Set<(dt: number, t: number, realDt: number) => void>();

  constructor(canvas: HTMLCanvasElement, public quality: QualityProfile, materials: [MaterialId, MaterialId]) {
    this.stage = new Stage(canvas, quality);
    this.rig = new CameraRig(this.stage.camera, canvas);
    this.pieces = new PieceManager(materials, quality.latheSegments, quality.transmission);
    this.stage.scene.add(this.pieces.root);
    this.shatter = new Shatter(this.stage.scene);
    ticker.add((dt, t, realDt) => this.frame(dt, t, realDt));
  }

  addFrameListener(fn: (dt: number, t: number, realDt: number) => void) { this.onFrame.add(fn); return () => this.onFrame.delete(fn); }

  async loadArena(id: ArenaId): Promise<void> {
    if (this.loading) await this.loading;
    const def = getArena(id);
    if (this.arena?.id === def.id && this.board) return;
    this.loading = (async () => {
      // Yield a frame so any loading UI can paint before the heavy procedural build.
      await new Promise((r) => setTimeout(r, 30));
      const inst = def.build({ quality: this.quality, renderer: this.stage.renderer, pmrem: this.stage.pmrem });
      const board = new BoardView(def.board, this.quality.textureSize);
      repairTreeNormals(inst.root);
      repairTreeNormals(board.root);
      if (this.board) { this.stage.scene.remove(this.board.root); this.board.dispose(); }
      this.board = board;
      this.stage.scene.add(board.root);
      this.stage.setArena(def, inst);
      this.arena = def;
      this.rig.controls.maxDistance = Math.max(this.rig.controls.minDistance + 1, def.camera?.maxDistance ?? 22);
      if (this.burst) { this.stage.scene.remove(this.burst.points); this.burst.dispose(); }
      this.burst = new ParticleSystem(def.captureFx, 'burst', Math.round(700 * Math.max(0.5, this.quality.particleScale)));
      this.stage.scene.add(this.burst.points);
      // Pre-compile shaders (incl. shatter shards and their shadow variants) to avoid hitches.
      this.warmUp();
    })();
    await this.loading;
    this.loading = null;
  }

  setMaterials(m: [MaterialId, MaterialId]) {
    this.pieces.setMaterials(m, this.quality.transmission);
    if (this.board) this.warmUp();
  }

  /**
   * Render one frame with every transient material present (shard meshes, instanced chunks, burst
   * particles) so their programs - including shadow-depth variants - compile now, not mid-cinematic.
   */
  warmUp() {
    const st = this.stage;
    const temp = new THREE.Group();
    for (const c of [0, 1] as const) {
      const mat = this.pieces.materialSet(c).shard.clone();
      const m = new THREE.Mesh(new THREE.TetrahedronGeometry(0.05), mat);
      m.castShadow = true;
      m.position.set(0, -5, 0);
      const im = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.05), mat, 1);
      im.castShadow = true;
      im.position.set(0, -5, 0);
      temp.add(m, im);
    }
    st.scene.add(temp);
    st.renderer.compile(st.scene, st.camera);
    st.render(0);
    st.scene.remove(temp);
    temp.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
    // Materials are clones that share programs with future shards; disposing them keeps programs cached
    // only while referenced, so keep them alive for the arena's lifetime.
    const previous = this.warmMaterials;
    this.warmMaterials = temp.children.map((o) => (o as THREE.Mesh).material as THREE.Material);
    for (const m of previous) if (!this.warmMaterials.includes(m)) m.dispose();
  }
  private warmMaterials: THREE.Material[] = [];

  setQuality(q: QualityProfile, pos: Position) {
    const arena = this.arena?.id;
    this.quality = q;
    this.stage.setQuality(q);
    this.pieces.setMaterials(this.pieces.materialsIds, q.transmission);
    this.pieces.setSegments(q.latheSegments, pos);
    if (arena) { this.arena = null; void this.loadArena(arena); }
  }

  emitCaptureFx(at: THREE.Vector3, count?: number) {
    this.burst?.emit(at, count ? Math.round(count * Math.max(0.5, this.quality.particleScale)) : undefined, 0.3);
  }

  private frame(dt: number, t: number, realDt: number) {
    if (this.idleOrbit && !this.rig.isCinematic) {
      const c = this.stage.camera;
      const tgt = this.rig.controls.target;
      const off = c.position.clone().sub(tgt);
      off.applyAxisAngle(new THREE.Vector3(0, 1, 0), realDt * this.idleSpeed);
      c.position.copy(tgt).add(off);
    }
    this.stage.arena?.update(dt, t);
    this.board?.update(dt, t);
    const viewScale = this.stage.renderer.domElement.clientHeight / (2 * Math.tan((this.stage.camera.fov * Math.PI) / 360));
    this.pieces.update(dt, t, viewScale);
    this.burst?.update(dt, t);
    this.shatter.update(dt);
    for (const fn of this.onFrame) fn(dt, t, realDt);
    this.rig.update();
    this.stage.render(t);
  }

  /** Triangle counts: arena-only, board, pieces, and total scene. */
  stats() {
    const arena = this.stage.arena ? Stage.countTriangles(this.stage.arena.root) : 0;
    const board = this.board ? Stage.countTriangles(this.board.root) : 0;
    const pieces = Stage.countTriangles(this.pieces.root);
    const info = this.stage.renderer.info;
    return { arena, board, pieces, total: arena + board + pieces, drawCalls: info.render.calls, fps: Math.round(ticker.fps) };
  }
}
