// Arena contract. Each arena = board style + background + landmarks + lighting + particles + ambience + UI theme.
import type * as THREE from 'three';
import type { QualityProfile } from '../app/quality';
import type { PatternSpec } from '../render/textures/procedural';
import type { ParticlePreset } from '../fx/Particles';

export type ArenaId = 'esports' | 'traditional' | 'japan' | 'india' | 'usa' | 'egypt' | 'royal' | 'shadow';

export const ARENA_ORDER: ArenaId[] = ['esports', 'traditional', 'japan', 'india', 'usa', 'egypt', 'royal', 'shadow'];

export interface BoardTheme {
  light: PatternSpec;
  dark: PatternSpec;
  frame: PatternSpec;
  frameRoughness: number;
  frameMetalness?: number;
  /** Thin metallic inlay line on the frame (e.g. gold). */
  inlay?: string;
  roughness: number;
  clearcoat: number;
  metalness?: number;
  /** Emissive grid line colour (LED board). */
  ledGrid?: string;
  /** Coordinate label colour. */
  coord: string;
  /** Colour of selection / legal move markers. */
  marker: string;
  /** Last-move highlight colour. */
  lastMove: string;
}

export interface ArenaUI {
  accent: string;
  accent2: string;
  /** Panel background (rgba). */
  panel: string;
  panelBorder: string;
  text: string;
  muted: string;
  font: string;
  titleFont: string;
  /** CSS background for menu screens / arena card. */
  backdrop: string;
}

export interface ArenaInstance {
  /** Everything the arena adds to the scene (landmarks, lights, particles). */
  root: THREE.Group;
  environment: THREE.Texture;
  background: THREE.Color | THREE.Texture | null;
  fog: THREE.Fog | THREE.FogExp2 | null;
  /** Main shadow-casting light aimed at the board. */
  keyLight: THREE.DirectionalLight;
  update(dt: number, time: number): void;
  dispose(): void;
}

export interface ArenaBuildContext {
  quality: QualityProfile;
  renderer: THREE.WebGLRenderer;
  pmrem: THREE.PMREMGenerator;
}

export interface ArenaDef {
  id: ArenaId;
  name: string;
  tagline: string;
  ui: ArenaUI;
  board: BoardTheme;
  /** Themed particles emitted when a piece shatters. */
  captureFx: ParticlePreset;
  exposure: number;
  bloom: { strength: number; radius: number; threshold: number };
  vignette?: number;
  heatHaze?: boolean;
  /** Optional camera limit for interiors (default max orbit distance is 22). */
  camera?: { maxDistance?: number };
  build(ctx: ArenaBuildContext): ArenaInstance;
}
