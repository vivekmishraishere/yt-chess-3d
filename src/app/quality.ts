// Quality tiers: one place that decides resolution, shadows, transmission, particles, detail.

export type Tier = 'high' | 'medium' | 'low';

export interface QualityProfile {
  tier: Tier;
  maxPixelRatio: number;
  shadowMapSize: number;
  shadows: boolean;
  /** Real refraction (transmission pass) for Diamond/Ruby/Jade. */
  transmission: boolean;
  bloom: boolean;
  bloomResolutionScale: number;
  particleScale: number;
  textureSize: number;
  latheSegments: number;
  /** Multiplier on landmark/crowd instance counts. */
  detail: number;
  antialias: boolean;
}

export const PROFILES: Record<Tier, QualityProfile> = {
  high: {
    tier: 'high', maxPixelRatio: 2, shadowMapSize: 2048, shadows: true, transmission: true, bloom: true,
    bloomResolutionScale: 0.5, particleScale: 1, textureSize: 1024, latheSegments: 28, detail: 1, antialias: true,
  },
  medium: {
    tier: 'medium', maxPixelRatio: 1.5, shadowMapSize: 1024, shadows: true, transmission: true, bloom: true,
    bloomResolutionScale: 0.5, particleScale: 0.7, textureSize: 1024, latheSegments: 22, detail: 0.75, antialias: true,
  },
  low: {
    tier: 'low', maxPixelRatio: 1.25, shadowMapSize: 1024, shadows: true, transmission: false, bloom: true,
    bloomResolutionScale: 0.35, particleScale: 0.45, textureSize: 512, latheSegments: 18, detail: 0.5, antialias: false,
  },
};

export function isMobileDevice(): boolean {
  const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  const small = Math.min(screen.width, screen.height) < 820;
  return coarse && small;
}

export function detectTier(): Tier {
  if (isMobileDevice()) return 'low';
  const cores = navigator.hardwareConcurrency ?? 4;
  return cores >= 8 ? 'high' : 'medium';
}
