// The seven PBR piece materials (MeshPhysicalMaterial) + quality fallbacks.
import * as THREE from 'three';
import { canvasTexture, makePainter, paint } from '../textures/procedural';

export type MaterialId = 'silver' | 'gold' | 'diamond' | 'ruby' | 'obsidian' | 'jade' | 'marble';

export interface MaterialInfo {
  id: MaterialId;
  name: string;
  /** CSS background for UI swatches. */
  swatch: string;
  /** Perceived brightness group, used for contrast warnings. */
  tone: 'light' | 'dark' | 'mid';
  /** Representative sRGB colour for UI icons. */
  ui: string;
}

export const MATERIALS: MaterialInfo[] = [
  { id: 'silver', name: 'Silver', tone: 'light', ui: '#d7dbe0', swatch: 'linear-gradient(135deg,#f5f7fa 0%,#9aa3ad 45%,#e9edf2 70%,#7b848f 100%)' },
  { id: 'gold', name: 'Gold', tone: 'mid', ui: '#f2c14e', swatch: 'linear-gradient(135deg,#fff3b0 0%,#d4a017 40%,#ffe27a 65%,#9c6b00 100%)' },
  { id: 'diamond', name: 'Diamond', tone: 'light', ui: '#e8f6ff', swatch: 'conic-gradient(from 30deg,#ffffff,#bfe9ff,#ffd6f5,#fffbd1,#c9ffe9,#ffffff)' },
  { id: 'ruby', name: 'Ruby', tone: 'mid', ui: '#d0103a', swatch: 'radial-gradient(circle at 30% 30%,#ff8fa3 0%,#d0103a 40%,#5c0010 100%)' },
  { id: 'obsidian', name: 'Obsidian', tone: 'dark', ui: '#22222b', swatch: 'linear-gradient(135deg,#3a3a48 0%,#08080c 45%,#2b2440 70%,#000 100%)' },
  { id: 'jade', name: 'Jade', tone: 'mid', ui: '#3c9d6b', swatch: 'radial-gradient(circle at 35% 30%,#a8e6c1 0%,#3c9d6b 45%,#0e4d2e 100%)' },
  { id: 'marble', name: 'Marble', tone: 'light', ui: '#efece6', swatch: 'linear-gradient(120deg,#ffffff 0%,#ece9e2 40%,#9aa0a8 47%,#f4f2ee 52%,#d9d6cf 100%)' },
];

export const materialInfo = (id: MaterialId) => MATERIALS.find((m) => m.id === id)!;

/** Team accent colours (player 1 / player 2) used for felt underglow and UI. */
export const TEAM_COLORS: [string, string] = ['#3fa7ff', '#ff6a3d'];

let marbleTex: THREE.Texture | null = null;
let jadeTex: THREE.Texture | null = null;

function marbleMap(): THREE.Texture {
  if (!marbleTex) {
    const p = paint(512, 3, makePainter({ style: 'marble', color: '#f4f1ec', color2: '#7d838d', seed: 11 }));
    marbleTex = canvasTexture(p.color);
  }
  return marbleTex;
}
function jadeMap(): THREE.Texture {
  if (!jadeTex) {
    const p = paint(512, 3, makePainter({ style: 'jade', color: '#4fb383', color2: '#0f5233', seed: 5 }));
    jadeTex = canvasTexture(p.color);
  }
  return jadeTex;
}

export interface PieceMaterialSet {
  body: THREE.MeshPhysicalMaterial;
  /** Opaque, fade-able copy for shatter fragments (no transmission). */
  shard: THREE.MeshPhysicalMaterial;
}

export function createPieceMaterial(id: MaterialId, transmission: boolean): PieceMaterialSet {
  const m = new THREE.MeshPhysicalMaterial();
  m.name = `piece-${id}`;
  switch (id) {
    case 'silver':
      m.color.set('#e4e8ee'); m.metalness = 1; m.roughness = 0.19; m.envMapIntensity = 1.1;
      m.clearcoat = 0.25; m.clearcoatRoughness = 0.12;
      break;
    case 'gold':
      m.color.set('#f2bd55'); m.metalness = 1; m.roughness = 0.24; m.envMapIntensity = 1.0;
      m.clearcoat = 0.3; m.clearcoatRoughness = 0.1;
      break;
    case 'diamond':
      if (transmission) {
        m.color.set('#ffffff'); m.metalness = 0; m.roughness = 0;
        m.transmission = 1; m.ior = 2.4; m.thickness = 1.6; m.dispersion = 9;
        m.attenuationColor.set('#ffffff'); m.attenuationDistance = 10;
        m.specularIntensity = 1; m.specularColor.set('#ffffff'); m.envMapIntensity = 2.6;
        m.iridescence = 0.35; m.iridescenceIOR = 2.0; m.iridescenceThicknessRange = [300, 800];
        m.clearcoat = 1; m.clearcoatRoughness = 0;
      } else {
        m.color.set('#dcefff'); m.metalness = 0.35; m.roughness = 0.03;
        m.iridescence = 1; m.iridescenceIOR = 2.0; m.iridescenceThicknessRange = [200, 700];
        m.clearcoat = 1; m.clearcoatRoughness = 0; m.envMapIntensity = 2.6; m.specularIntensity = 1;
      }
      break;
    case 'ruby':
      if (transmission) {
        m.color.set('#ff5a78'); m.metalness = 0; m.roughness = 0.04;
        m.transmission = 0.85; m.ior = 1.77; m.thickness = 0.8; m.dispersion = 1;
        m.attenuationColor.set('#a3001c'); m.attenuationDistance = 0.32;
        m.clearcoat = 1; m.clearcoatRoughness = 0.02; m.envMapIntensity = 1.8; m.specularIntensity = 1;
      } else {
        m.color.set('#b00d2a'); m.metalness = 0.15; m.roughness = 0.08;
        m.clearcoat = 1; m.clearcoatRoughness = 0.02; m.sheen = 0.6; m.sheenColor.set('#ff4d6d');
        m.envMapIntensity = 1.8;
      }
      break;
    case 'obsidian':
      m.color.set('#0b0b10'); m.metalness = 0.05; m.roughness = 0.07;
      m.clearcoat = 1; m.clearcoatRoughness = 0.03; m.specularIntensity = 1;
      m.iridescence = 0.45; m.iridescenceIOR = 1.6; m.iridescenceThicknessRange = [250, 600];
      m.envMapIntensity = 1.6;
      break;
    case 'jade':
      m.map = jadeMap(); m.color.set('#ffffff'); m.metalness = 0; m.roughness = 0.3;
      m.clearcoat = 0.6; m.clearcoatRoughness = 0.15; m.sheen = 0.4; m.sheenColor.set('#bff5d6');
      if (transmission) {
        m.transmission = 0.3; m.thickness = 1.2; m.ior = 1.62;
        m.attenuationColor.set('#1f7a4c'); m.attenuationDistance = 0.8;
      }
      m.envMapIntensity = 1.1;
      break;
    case 'marble':
      m.map = marbleMap(); m.color.set('#ffffff'); m.metalness = 0; m.roughness = 0.22;
      m.clearcoat = 0.7; m.clearcoatRoughness = 0.08; m.envMapIntensity = 1.0;
      break;
  }

  const shard = m.clone();
  shard.transmission = 0;
  shard.transparent = true;
  shard.side = THREE.DoubleSide;
  if (id === 'diamond') { shard.color.set('#e6f4ff'); shard.metalness = 0.4; shard.iridescence = 1; }
  if (id === 'ruby') { shard.color.set('#c0102e'); shard.metalness = 0.1; }
  return { body: m, shard };
}

export function createFeltMaterial(team: 0 | 1): THREE.MeshStandardMaterial {
  const c = new THREE.Color(TEAM_COLORS[team]);
  const mat = new THREE.MeshStandardMaterial({
    color: c.clone().multiplyScalar(0.55),
    roughness: 0.95,
    emissive: c,
    emissiveIntensity: 0.32,
  });
  mat.name = `felt-${team}`;
  return mat;
}

export const inlayMaterial = new THREE.MeshPhysicalMaterial({
  color: '#0d0d10', roughness: 0.35, metalness: 0.2, clearcoat: 0.5,
});
