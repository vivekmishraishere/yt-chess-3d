// Arena debug harness: /debug.html?arena=japan&q=high&m=gold,silver
// Exposes window.view(radius, polarRad, azimuthRad, targetY) and window.stats().
import { World } from '../app/World';
import { PROFILES, type Tier } from '../app/quality';
import { Position } from '../core/position';
import { ticker } from '../anim/Ticker';
import type { ArenaId } from '../arenas/types';
import type { MaterialId } from '../render/pieces/materials';
import '../arenas/all';

const params = new URLSearchParams(location.search);
const arena = (params.get('arena') ?? 'traditional') as ArenaId;
const tier = (params.get('q') ?? 'high') as Tier;
const mats = (params.get('m') ?? 'gold,silver').split(',') as [MaterialId, MaterialId];
const canvas = document.getElementById('scene') as HTMLCanvasElement;
const world = new World(canvas, PROFILES[tier], mats);
ticker.start();
world.rig.controls.minDistance = 1;
world.rig.controls.maxDistance = 400;
world.rig.controls.maxPolarAngle = Math.PI * 0.6;
await world.loadArena(arena);
world.pieces.sync(new Position(params.get('fen') ?? undefined));
const w = window as any;
w.world = world;
w.view = (r: number, polar: number, az: number, ty = 0.2) => {
  world.rig.controls.target.set(0, ty, 0);
  world.rig.setSpherical(r, polar, az);
};
w.stats = () => world.stats();
const el = document.getElementById('stats')!;
setInterval(() => {
  const s = world.stats();
  el.textContent = `${arena} [${tier}]  fps ${s.fps}\narena tris ${s.arena.toLocaleString()}  board ${s.board}  pieces ${s.pieces.toLocaleString()}\nTOTAL ${s.total.toLocaleString()}  calls ${world.stage.renderer.info.render.calls}`;
}, 500);
