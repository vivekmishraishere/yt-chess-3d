// Persistent settings (localStorage, versioned, tolerant of blocked storage).
import type { MaterialId } from '../render/pieces/materials';
import type { ArenaId } from '../arenas/types';

export type QualitySetting = 'auto' | 'high' | 'medium' | 'low';
export type ClockSetting = 0 | 5 | 10;

export interface Settings {
  version: 1;
  masterVolume: number;
  muted: boolean;
  ambientVolume: number;
  autoRotate: boolean;
  cinematics: boolean;
  showLegalMoves: boolean;
  quality: QualitySetting;
  clock: ClockSetting;
  showFps: boolean;
  lastNames: [string, string];
  lastMaterials: [MaterialId, MaterialId];
  lastArena: ArenaId;
}

const KEY = 'chess-realms:settings';

export const DEFAULT_SETTINGS: Settings = {
  version: 1,
  masterVolume: 0.8,
  muted: false,
  ambientVolume: 0.5,
  autoRotate: true,
  cinematics: true,
  showLegalMoves: true,
  quality: 'auto',
  clock: 0,
  showFps: false,
  lastNames: ['Vivek', 'Pratik'],
  lastMaterials: ['gold', 'silver'],
  lastArena: 'traditional',
};

type Listener = (s: Settings) => void;

class SettingsStore {
  private data: Settings;
  private listeners = new Set<Listener>();

  constructor() {
    this.data = { ...DEFAULT_SETTINGS };
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.version === 1) this.data = { ...DEFAULT_SETTINGS, ...parsed };
      }
    } catch { /* storage blocked: defaults */ }
  }

  get(): Readonly<Settings> { return this.data; }

  set<K extends keyof Settings>(key: K, value: Settings[K]) {
    this.data = { ...this.data, [key]: value };
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* ignore */ }
    for (const l of this.listeners) l(this.data);
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}

export const settings = new SettingsStore();
