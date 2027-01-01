// The board: procedural square textures, bevelled frame with inlay + coordinates, and all
// overlay markers (selection, legal-move dots, capture rings, last move, check glow).
import * as THREE from 'three';
import type { BoardTheme } from '../arenas/types';
import { canvasTexture, makePainter, surfaceTextures } from './textures/procedural';
import { FILES, fileOf, rankOf } from '../core/types';

export const SQUARE = 1;
export const BOARD_HALF = 4;
export const FRAME_HALF = 4.72;
export const FRAME_TOP = 0.045;

export function squareToWorld(sq: number, out = new THREE.Vector3()): THREE.Vector3 {
  return out.set(fileOf(sq) - 3.5, 0, 3.5 - rankOf(sq));
}
export function worldToSquare(x: number, z: number): number {
  const f = Math.floor(x + 4), r = Math.floor(4 - z);
  if (f < 0 || f > 7 || r < 0 || r > 7) return -1;
  return r * 8 + f;
}

function boardCanvases(theme: BoardTheme, size: number) {
  const light = makePainter({ ...theme.light, seed: theme.light.seed ?? 3 });
  const dark = makePainter({ ...theme.dark, seed: theme.dark.seed ?? 9 });
  const color = document.createElement('canvas');
  const height = document.createElement('canvas');
  const emissive = theme.ledGrid ? document.createElement('canvas') : null;
  color.width = color.height = height.width = height.height = size;
  const cctx = color.getContext('2d')!, hctx = height.getContext('2d')!;
  const cimg = cctx.createImageData(size, size), himg = hctx.createImageData(size, size);
  const out = new Float32Array(4);
  const px = size / 8;
  const lin2s = (c: number) => {
    c = Math.max(0, c);
    const v = c < 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
    return Math.max(0, Math.min(255, Math.round(v * 255)));
  };
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const fx = i / px, fy = j / px;
      const f = Math.floor(fx), rTop = Math.floor(fy);
      const rank = 7 - rTop; // canvas top = rank 8
      const isLight = ((f + rank) & 1) === 1;
      const lx = fx - f, ly = fy - rTop;
      const idx = rank * 8 + f;
      const ox = idx * 3.17, oy = idx * 1.93;
      // Alternate grain direction for wood parquet.
      const swap = theme.light.style === 'wood' && ((f + rank) & 1) === 0;
      const ux = swap ? ly : lx, uy = swap ? lx : ly;
      (isLight ? light : dark)(ux + ox, uy + oy, out);
      const edge = Math.min(lx, ly, 1 - lx, 1 - ly);
      const groove = edge < 0.012 ? 0.55 : edge < 0.025 ? 0.85 : 1;
      const k = (j * size + i) * 4;
      cimg.data[k] = lin2s(out[0] * groove);
      cimg.data[k + 1] = lin2s(out[1] * groove);
      cimg.data[k + 2] = lin2s(out[2] * groove);
      cimg.data[k + 3] = 255;
      const h = Math.max(0, Math.min(255, Math.round(out[3] * (groove < 1 ? 0.3 : 1) * 255)));
      himg.data[k] = himg.data[k + 1] = himg.data[k + 2] = h;
      himg.data[k + 3] = 255;
    }
  }
  cctx.putImageData(cimg, 0, 0);
  hctx.putImageData(himg, 0, 0);
  if (emissive) {
    emissive.width = emissive.height = size;
    const e = emissive.getContext('2d')!;
    e.fillStyle = '#000';
    e.fillRect(0, 0, size, size);
    e.strokeStyle = theme.ledGrid!;
    e.lineWidth = Math.max(2, size / 256);
    e.shadowColor = theme.ledGrid!;
    e.shadowBlur = size / 64;
    for (let i = 0; i <= 8; i++) {
      e.beginPath(); e.moveTo(i * px, 0); e.lineTo(i * px, size); e.stroke();
      e.beginPath(); e.moveTo(0, i * px); e.lineTo(size, i * px); e.stroke();
    }
  }
  return { color, height, emissive };
}

function roundedRect(s: THREE.Shape | THREE.Path, half: number, r: number) {
  s.moveTo(-half + r, -half);
  s.lineTo(half - r, -half);
  s.quadraticCurveTo(half, -half, half, -half + r);
  s.lineTo(half, half - r);
  s.quadraticCurveTo(half, half, half - r, half);
  s.lineTo(-half + r, half);
  s.quadraticCurveTo(-half, half, -half, half - r);
  s.lineTo(-half, -half + r);
  s.quadraticCurveTo(-half, -half, -half + r, -half);
}

function frameRing(outer: number, inner: number, depth: number, bevel: number, radius = 0.2): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  roundedRect(s, outer, radius);
  const hole = new THREE.Path();
  hole.moveTo(-inner, -inner);
  hole.lineTo(-inner, inner);
  hole.lineTo(inner, inner);
  hole.lineTo(inner, -inner);
  hole.lineTo(-inner, -inner);
  s.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(s, {
    depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 6,
  });
  g.rotateX(-Math.PI / 2);
  return g;
}

function coordsTexture(color: string): THREE.CanvasTexture {
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, S, S);
  const unit = S / (FRAME_HALF * 2);
  g.fillStyle = color;
  g.font = `600 ${Math.round(unit * 0.32)}px "Inter", system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const mid = (BOARD_HALF + FRAME_HALF) / 2;
  for (let i = 0; i < 8; i++) {
    const x = (i - 3.5 + FRAME_HALF) * unit;
    g.fillText(FILES[i], x, (FRAME_HALF + mid) * unit);
    g.save(); g.translate(x, (FRAME_HALF - mid) * unit); g.rotate(Math.PI); g.fillText(FILES[i], 0, 0); g.restore();
    const y = (FRAME_HALF - (i - 3.5)) * unit;
    g.fillText(String(i + 1), (FRAME_HALF - mid) * unit, y);
    g.save(); g.translate((FRAME_HALF + mid) * unit, y); g.rotate(Math.PI); g.fillText(String(i + 1), 0, 0); g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Glowing rounded-square outline with a faint fill (selected square). */
function squareFrameTexture(): THREE.CanvasTexture {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(255,255,255,0.22)';
  g.fillRect(6, 6, S - 12, S - 12);
  g.strokeStyle = 'white';
  g.lineWidth = 9;
  g.shadowColor = 'white';
  g.shadowBlur = 10;
  g.beginPath();
  g.roundRect(9, 9, S - 18, S - 18, 14);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function radialTexture(inner: string, outer: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.5, inner.replace(/[\d.]+\)$/, '0.45)'));
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class BoardView {
  readonly root = new THREE.Group();
  private disposables: { dispose(): void }[] = [];
  private lastFrom: THREE.Mesh;
  private lastTo: THREE.Mesh;
  private selected: THREE.Mesh;
  private hover: THREE.Mesh;
  private dots: THREE.InstancedMesh;
  private rings: THREE.InstancedMesh;
  private dotShadows: THREE.InstancedMesh;
  private ringShadows: THREE.InstancedMesh;
  private checkGlow: THREE.Mesh;
  readonly checkLight: THREE.PointLight;
  private checkSq = -1;
  private markerMat: THREE.MeshBasicMaterial;
  readonly surface: THREE.Mesh;

  constructor(theme: BoardTheme, textureSize: number) {
    this.root.name = 'board';
    // Playing surface.
    const tex = boardCanvases(theme, textureSize);
    const map = canvasTexture(tex.color);
    map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
    const bump = canvasTexture(tex.height, false);
    bump.wrapS = bump.wrapT = THREE.ClampToEdgeWrapping;
    const surfMat = new THREE.MeshPhysicalMaterial({
      map, bumpMap: bump, bumpScale: 1.2, roughness: theme.roughness, metalness: theme.metalness ?? 0,
      clearcoat: theme.clearcoat, clearcoatRoughness: 0.22, specularIntensity: 0.35,
    });
    if (tex.emissive) {
      const em = canvasTexture(tex.emissive);
      em.wrapS = em.wrapT = THREE.ClampToEdgeWrapping;
      surfMat.emissiveMap = em;
      surfMat.emissive.set('#ffffff');
      surfMat.emissiveIntensity = 1.4;
      this.disposables.push(em);
    }
    const surfGeo = new THREE.PlaneGeometry(8, 8);
    surfGeo.rotateX(-Math.PI / 2);
    this.surface = new THREE.Mesh(surfGeo, surfMat);
    this.surface.receiveShadow = true;
    this.surface.name = 'board-surface';
    this.root.add(this.surface);
    this.disposables.push(map, bump, surfMat, surfGeo);

    // Frame.
    const ft = surfaceTextures(theme.frame, 512, 3);
    const frameMat = new THREE.MeshPhysicalMaterial({
      map: ft.map, bumpMap: ft.bump, bumpScale: 0.8, roughness: theme.frameRoughness,
      metalness: theme.frameMetalness ?? 0, clearcoat: theme.clearcoat * 0.8, clearcoatRoughness: 0.12,
    });
    ft.map.repeat.set(0.35, 0.35);
    ft.bump.repeat.set(0.35, 0.35);
    const frameGeo = frameRing(FRAME_HALF - 0.04, BOARD_HALF + 0.04, 0.34, 0.04);
    frameGeo.translate(0, -0.34 + FRAME_TOP - 0.04, 0);
    const frame = new THREE.Mesh(frameGeo, frameMat);
    frame.castShadow = false;
    frame.receiveShadow = true;
    this.root.add(frame);
    // Under-slab so the board reads as a solid object.
    const slabGeo = new THREE.BoxGeometry(8, 0.3, 8);
    slabGeo.translate(0, -0.16, 0);
    const slab = new THREE.Mesh(slabGeo, frameMat);
    this.root.add(slab);
    this.disposables.push(frameMat, frameGeo, slabGeo);

    if (theme.inlay) {
      const inlayMat = new THREE.MeshPhysicalMaterial({
        color: theme.inlay, metalness: 1, roughness: 0.25, emissive: theme.inlay, emissiveIntensity: 0.08,
      });
      const ig = frameRing(BOARD_HALF + 0.13, BOARD_HALF + 0.08, 0.004, 0, 0.02);
      ig.translate(0, FRAME_TOP + 0.002, 0);
      const outer = frameRing(FRAME_HALF - 0.14, FRAME_HALF - 0.18, 0.004, 0, 0.12);
      outer.translate(0, FRAME_TOP + 0.002, 0);
      this.root.add(new THREE.Mesh(ig, inlayMat), new THREE.Mesh(outer, inlayMat));
      this.disposables.push(inlayMat, ig, outer);
    }

    // Coordinates.
    const ct = coordsTexture(theme.coord);
    const coordMat = new THREE.MeshBasicMaterial({ map: ct, transparent: true, depthWrite: false, toneMapped: false });
    const cg = new THREE.PlaneGeometry(FRAME_HALF * 2, FRAME_HALF * 2);
    cg.rotateX(-Math.PI / 2);
    const coords = new THREE.Mesh(cg, coordMat);
    coords.position.y = FRAME_TOP + 0.004;
    coords.renderOrder = 2;
    this.root.add(coords);
    this.disposables.push(ct, coordMat, cg);

    // Markers. Bright HDR colour (blooms slightly) over a dark underlay so they read on light AND dark squares.
    const sqGeo = new THREE.PlaneGeometry(0.98, 0.98);
    sqGeo.rotateX(-Math.PI / 2);
    const hdr = (c: string, k: number) => new THREE.Color(c).multiplyScalar(k);
    const mk = (color: THREE.Color, opacity: number, y: number, map?: THREE.Texture, geo = sqGeo) => {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false });
      if (map) mat.map = map;
      const m = new THREE.Mesh(geo, mat);
      m.position.y = y;
      m.visible = false;
      m.renderOrder = 3;
      this.root.add(m);
      this.disposables.push(m.material as THREE.Material);
      return m;
    };
    const frameTex = squareFrameTexture();
    this.disposables.push(frameTex);
    this.lastFrom = mk(hdr(theme.lastMove, 1.25), 0.42, 0.003);
    this.lastTo = mk(hdr(theme.lastMove, 1.4), 0.58, 0.003);
    this.selected = mk(hdr(theme.marker, 2.2), 1, 0.004, frameTex);
    this.hover = mk(new THREE.Color('#ffffff'), 0.14, 0.0035);
    this.disposables.push(sqGeo);

    this.markerMat = new THREE.MeshBasicMaterial({
      color: hdr(theme.marker, 1.9), transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false,
    });
    const shadowMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.45, depthWrite: false });
    const dotGeo = new THREE.CircleGeometry(0.15, 28);
    dotGeo.rotateX(-Math.PI / 2);
    const dotShadowGeo = new THREE.CircleGeometry(0.2, 28);
    dotShadowGeo.rotateX(-Math.PI / 2);
    this.dots = new THREE.InstancedMesh(dotGeo, this.markerMat, 64);
    this.dotShadows = new THREE.InstancedMesh(dotShadowGeo, shadowMat, 64);
    const ringGeo = new THREE.RingGeometry(0.39, 0.47, 40);
    ringGeo.rotateX(-Math.PI / 2);
    const ringShadowGeo = new THREE.RingGeometry(0.35, 0.49, 40);
    ringShadowGeo.rotateX(-Math.PI / 2);
    this.rings = new THREE.InstancedMesh(ringGeo, this.markerMat, 64);
    this.ringShadows = new THREE.InstancedMesh(ringShadowGeo, shadowMat, 64);
    for (const [im, y, order] of [[this.dotShadows, 0.005, 3], [this.ringShadows, 0.005, 3], [this.dots, 0.007, 4], [this.rings, 0.007, 4]] as const) {
      im.count = 0;
      im.position.y = y;
      im.renderOrder = order;
      this.root.add(im);
    }
    this.disposables.push(dotGeo, dotShadowGeo, ringGeo, ringShadowGeo, this.markerMat, shadowMat);

    const glowTex = radialTexture('rgba(255,40,30,1)', 'rgba(255,0,0,0)');
    const glowMat = new THREE.MeshBasicMaterial({
      map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      color: new THREE.Color(2.2, 0.35, 0.3),
    });
    const glowGeo = new THREE.PlaneGeometry(1.7, 1.7);
    glowGeo.rotateX(-Math.PI / 2);
    this.checkGlow = new THREE.Mesh(glowGeo, glowMat);
    this.checkGlow.position.y = 0.008;
    this.checkGlow.visible = false;
    this.checkGlow.renderOrder = 5;
    this.root.add(this.checkGlow);
    this.checkLight = new THREE.PointLight('#ff2a1a', 0, 3.2, 1.6);
    this.root.add(this.checkLight);
    this.disposables.push(glowTex, glowMat, glowGeo);
  }

  private hasLastMove = false;

  setLastMove(from: number, to: number) {
    this.hasLastMove = from >= 0;
    if (from < 0) { this.lastFrom.visible = this.lastTo.visible = false; return; }
    squareToWorld(from, this.lastFrom.position).setY(0.003);
    squareToWorld(to, this.lastTo.position).setY(0.003);
    this.lastFrom.visible = this.lastTo.visible = true;
  }

  setSelected(sq: number) {
    this.selected.visible = sq >= 0;
    if (sq >= 0) squareToWorld(sq, this.selected.position).setY(0.004);
  }

  setHover(sq: number) {
    this.hover.visible = sq >= 0;
    if (sq >= 0) squareToWorld(sq, this.hover.position).setY(0.0035);
  }

  /** quiet = empty target squares; captures = occupied (or en passant) targets. */
  setLegal(quiet: number[], captures: number[]) {
    const m = new THREE.Matrix4();
    const v = new THREE.Vector3();
    const fill = (list: number[], ims: THREE.InstancedMesh[]) => {
      list.forEach((s, i) => { squareToWorld(s, v); m.makeTranslation(v.x, 0, v.z); for (const im of ims) im.setMatrixAt(i, m); });
      for (const im of ims) { im.count = list.length; im.instanceMatrix.needsUpdate = true; }
    };
    fill(quiet, [this.dots, this.dotShadows]);
    fill(captures, [this.rings, this.ringShadows]);
  }

  setCheck(sq: number) {
    this.checkSq = sq;
    this.checkGlow.visible = sq >= 0;
    if (sq >= 0) {
      squareToWorld(sq, this.checkGlow.position).setY(0.008);
      squareToWorld(sq, this.checkLight.position).setY(0.7);
    } else {
      this.checkLight.intensity = 0;
    }
  }

  setMarkersVisible(v: boolean) {
    this.dots.visible = this.rings.visible = this.dotShadows.visible = this.ringShadows.visible = v;
    this.lastFrom.visible = this.lastTo.visible = v && this.hasLastMove;
    if (!v) this.selected.visible = this.hover.visible = false;
  }

  update(_dt: number, time: number) {
    if (this.checkSq >= 0) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 6);
      this.checkGlow.scale.setScalar(0.9 + pulse * 0.25);
      (this.checkGlow.material as THREE.MeshBasicMaterial).opacity = 0.65 + pulse * 0.35;
      this.checkLight.intensity = 3 + pulse * 5;
    }
    this.markerMat.opacity = 0.82 + Math.sin(time * 3.2) * 0.13;
    (this.selected.material as THREE.MeshBasicMaterial).opacity = 0.8 + Math.sin(time * 3.2) * 0.2;
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
  }
}
