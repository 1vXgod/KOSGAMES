import type { GraphicsQuality } from '@kosgames/shared';

export interface QualityPreset {
  shadows: boolean;
  /** Device-pixel-ratio range handed to the renderer. */
  dpr: [min: number, max: number];
  shadowMapSize: number;
  antialias: boolean;
}

export const QUALITY_PRESETS: Record<GraphicsQuality, QualityPreset> = {
  low: { shadows: false, dpr: [0.75, 1], shadowMapSize: 512, antialias: false },
  medium: { shadows: true, dpr: [1, 1.5], shadowMapSize: 1024, antialias: true },
  high: { shadows: true, dpr: [1, 2], shadowMapSize: 2048, antialias: true },
};
