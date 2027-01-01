// Pre-fractured piece shatter: the lathe body is cut into cylindrical cells (height bands ×
// angular sectors, jittered), each becoming a rigid shard with simple physics; plus small chunks.
import * as THREE from 'three';
import type { PieceObject } from '../render/PieceManager';

interface FragmentDef { geo: THREE.BufferGeometry; center: THREE.Vector3 }

const fractureCache = new Map<THREE.BufferGeometry, FragmentDef[]>();

function fracture(src: THREE.BufferGeometry): FragmentDef[] {
  const hit = fractureCache.get(src);
  if (hit) return hit;
  const g = src.index ? src.toNonIndexed() : src;
  const pos = g.attributes.position as THREE.BufferAttribute;
  const nrm = g.attributes.normal as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute | undefined;
  g.computeBoundingBox();
  const bb = g.boundingBox!;
  const height = bb.max.y - bb.min.y;
  const bands = 5, sectors = 5;
  const jitterH = (a: number) => Math.sin(a * 3.1) * 0.06 * height;
  const cells = new Map<number, number[]>();
  const triCount = pos.count / 3;
  for (let t = 0; t < triCount; t++) {
    let cx = 0, cy = 0, cz = 0;
    for (let k = 0; k < 3; k++) { cx += pos.getX(t * 3 + k); cy += pos.getY(t * 3 + k); cz += pos.getZ(t * 3 + k); }
    cx /= 3; cy /= 3; cz /= 3;
    const a = Math.atan2(cz, cx) + Math.PI;
    const sector = Math.floor((a / (Math.PI * 2)) * sectors + Math.sin(cy * 9) * 0.35 + 5) % sectors;
    const band = Math.max(0, Math.min(bands - 1, Math.floor(((cy - bb.min.y + jitterH(a)) / height) * bands)));
    const id = band * sectors + ((sector + band) % sectors);
    const list = cells.get(id) ?? [];
    list.push(t);
    cells.set(id, list);
  }
  const out: FragmentDef[] = [];
  for (const tris of cells.values()) {
    const n = tris.length * 3;
    const p = new Float32Array(n * 3), no = new Float32Array(n * 3), u = new Float32Array(n * 2);
    const center = new THREE.Vector3();
    tris.forEach((t, i) => {
      for (let k = 0; k < 3; k++) {
        const s = t * 3 + k, d = i * 3 + k;
        p[d * 3] = pos.getX(s); p[d * 3 + 1] = pos.getY(s); p[d * 3 + 2] = pos.getZ(s);
        no[d * 3] = nrm.getX(s); no[d * 3 + 1] = nrm.getY(s); no[d * 3 + 2] = nrm.getZ(s);
        if (uv) { u[d * 2] = uv.getX(s); u[d * 2 + 1] = uv.getY(s); }
        center.x += p[d * 3]; center.y += p[d * 3 + 1]; center.z += p[d * 3 + 2];
      }
    });
    center.divideScalar(n);
    for (let i = 0; i < n; i++) { p[i * 3] -= center.x; p[i * 3 + 1] -= center.y; p[i * 3 + 2] -= center.z; }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.BufferAttribute(p, 3));
    fg.setAttribute('normal', new THREE.BufferAttribute(no, 3));
    fg.setAttribute('uv', new THREE.BufferAttribute(u, 2));
    fg.computeBoundingSphere();
    out.push({ geo: fg, center });
  }
  fractureCache.set(src, out);
  return out;
}

interface Shard {
  mesh: THREE.Object3D;
  vel: THREE.Vector3;
  spin: THREE.Vector3;
  radius: number;
}

interface ShatterEvent {
  group: THREE.Group;
  shards: Shard[];
  material: THREE.MeshPhysicalMaterial;
  chunks: THREE.InstancedMesh;
  chunkState: { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; s: number; spin: THREE.Vector3 }[];
  age: number;
  life: number;
}

const chunkGeo = new THREE.TetrahedronGeometry(0.06, 0);
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3();

export class Shatter {
  private events: ShatterEvent[] = [];
  constructor(private scene: THREE.Scene) {}

  /**
   * Shatter `piece` (removed from its parent). `dir` = attacker travel direction (pushes shards),
   * `power` ~1 normal, 1.5 for checkmate.
   */
  explode(piece: PieceObject, shardMaterial: THREE.MeshPhysicalMaterial, dir: THREE.Vector3, power = 1) {
    piece.group.updateMatrixWorld(true);
    const world = piece.body.matrixWorld.clone();
    const frags = fracture(piece.body.geometry);
    piece.group.removeFromParent();

    const material = shardMaterial.clone();
    material.opacity = 1;
    const group = new THREE.Group();
    group.name = 'shatter';
    this.scene.add(group);
    const shards: Shard[] = [];
    const push = dir.clone().setY(0).normalize();
    for (const f of frags) {
      const m = new THREE.Mesh(f.geo, material);
      m.castShadow = true;
      const c = f.center.clone().applyMatrix4(world);
      m.position.copy(c);
      m.quaternion.setFromRotationMatrix(world);
      const radial = new THREE.Vector3(c.x - world.elements[12], 0, c.z - world.elements[14]);
      if (radial.lengthSq() < 1e-6) radial.set(Math.random() - 0.5, 0, Math.random() - 0.5);
      radial.normalize();
      const v = radial.multiplyScalar(1.4 + Math.random() * 2.2)
        .addScaledVector(push, 2.2 + Math.random() * 1.5)
        .add(new THREE.Vector3(0, 1.8 + Math.random() * 3 + f.center.y * 1.5, 0))
        .multiplyScalar(power);
      const spin = new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
      shards.push({ mesh: m, vel: v, spin, radius: f.geo.boundingSphere?.radius ?? 0.05 });
      group.add(m);
    }
    const chunkCount = 36;
    const chunks = new THREE.InstancedMesh(chunkGeo, material, chunkCount);
    chunks.castShadow = true;
    const origin = new THREE.Vector3().setFromMatrixPosition(world);
    const chunkState = [];
    for (let i = 0; i < chunkCount; i++) {
      const p = origin.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.15 + Math.random() * 0.6, (Math.random() - 0.5) * 0.3));
      const v = new THREE.Vector3().randomDirection().multiplyScalar(2 + Math.random() * 3).addScaledVector(push, 2).multiplyScalar(power);
      v.y = Math.abs(v.y) + 1.5;
      chunkState.push({ p, v, r: new THREE.Euler(), s: 0.5 + Math.random() * 1.3, spin: new THREE.Vector3().randomDirection().multiplyScalar(12) });
    }
    group.add(chunks);
    this.events.push({ group, shards, material, chunks, chunkState, age: 0, life: 2.2 });
  }

  update(dt: number) {
    if (!this.events.length) return;
    const g = -9.8;
    for (const ev of this.events) {
      ev.age += dt;
      const fade = Math.min(1, Math.max(0, (ev.age - ev.life * 0.55) / (ev.life * 0.45)));
      ev.material.opacity = 1 - fade;
      const shrink = 1 - fade * 0.7;
      for (const s of ev.shards) {
        s.vel.y += g * dt;
        s.mesh.position.addScaledVector(s.vel, dt);
        const floor = 0.01 + s.radius * 0.4;
        if (s.mesh.position.y < floor) {
          s.mesh.position.y = floor;
          s.vel.y *= -0.32;
          s.vel.x *= 0.62; s.vel.z *= 0.62;
          s.spin.multiplyScalar(0.6);
        }
        s.mesh.rotation.x += s.spin.x * dt;
        s.mesh.rotation.y += s.spin.y * dt;
        s.mesh.rotation.z += s.spin.z * dt;
        s.mesh.scale.setScalar(shrink);
      }
      ev.chunkState.forEach((c, i) => {
        c.v.y += g * dt;
        c.p.addScaledVector(c.v, dt);
        if (c.p.y < 0.03) { c.p.y = 0.03; c.v.y *= -0.3; c.v.x *= 0.6; c.v.z *= 0.6; }
        c.r.x += c.spin.x * dt; c.r.y += c.spin.y * dt;
        tmpQ.setFromEuler(c.r);
        tmpM.compose(c.p, tmpQ, tmpS.setScalar(c.s * shrink));
        ev.chunks.setMatrixAt(i, tmpM);
      });
      ev.chunks.instanceMatrix.needsUpdate = true;
    }
    const done = this.events.filter((e) => e.age >= e.life);
    for (const e of done) this.disposeEvent(e);
    this.events = this.events.filter((e) => e.age < e.life);
  }

  /** Remove all fragments immediately (skip). */
  clear() {
    for (const e of this.events) this.disposeEvent(e);
    this.events = [];
  }

  get active() { return this.events.length > 0; }

  private disposeEvent(e: ShatterEvent) {
    this.scene.remove(e.group);
    e.material.dispose();
    e.chunks.dispose();
  }
}
