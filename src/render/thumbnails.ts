// Offscreen piece icons (for the promotion picker, captured trays and material picker).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { PieceType } from '../core/types';
import { getPieceGeometry } from './pieces/PieceFactory';
import { createPieceMaterial, inlayMaterial, type MaterialId } from './pieces/materials';

let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene;
let camera: THREE.PerspectiveCamera;
const cache = new Map<string, string>();
const SIZE = 160;

function setup() {
  if (renderer) return;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(SIZE, SIZE, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.setClearColor(0x000000, 0);
  scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
  const key = new THREE.DirectionalLight('#ffffff', 2);
  key.position.set(2, 4, 3);
  scene.add(key, new THREE.AmbientLight('#ffffff', 0.4));
  camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
}

/** Data URL of a piece rendered in the given material. */
export function pieceIcon(type: PieceType, material: MaterialId): string {
  const key = `${type}:${material}`;
  const hit = cache.get(key);
  if (hit) return hit;
  setup();
  const geo = getPieceGeometry(type, 28);
  const mats = createPieceMaterial(material, false);
  const group = new THREE.Group();
  group.add(new THREE.Mesh(geo.body, mats.body));
  if (geo.inlay) group.add(new THREE.Mesh(geo.inlay, inlayMaterial));
  if (type === 2 || type === 3) group.rotation.y = -Math.PI / 2.6;
  scene.add(group);
  const top = { 1: 0.8, 2: 1.1, 3: 1.12, 4: 0.98, 5: 1.34, 6: 1.52 }[type];
  const dist = 0.9 + top * 1.75;
  camera.position.set(0, top * 0.62, dist);
  camera.lookAt(0, top * 0.47, 0);
  renderer!.render(scene, camera);
  const url = renderer!.domElement.toDataURL('image/png');
  scene.remove(group);
  mats.body.dispose();
  mats.shard.dispose();
  cache.set(key, url);
  return url;
}
