import type { Theme, ThemeName } from '@/types';

/**
 * Visual themes. A level picks one with `"theme": "cave"`.
 *
 * Colours are plain numbers so you can pass them straight to Phaser.
 * Add a theme here and it is instantly usable in any level JSON.
 */
export const THEMES: Record<ThemeName, Theme> = {
  // TODO(workshop): add your own theme here (challenge 7).
  meadow: {
    sky: 0x7dc4e8,
    hillFar: 0x9fd39a,
    hillNear: 0x6fb56a,
    cloud: 0xf6fbff,
    accent: 0x3f8f4a,
  },
  cave: {
    sky: 0x191a2b,
    hillFar: 0x2b2d46,
    hillNear: 0x3a3d5c,
    cloud: 0x4b4e73,
    accent: 0x8f7bd8,
  },
  dusk: {
    sky: 0x3b2b57,
    hillFar: 0x5b3f74,
    hillNear: 0x7c4f7e,
    cloud: 0xf0b8a8,
    accent: 0xe38f5c,
  },
  // Decodify: World 2, "The Glitch Grid". Neon circuit boards over a dark net.
  grid: {
    sky: 0x0a1024,
    hillFar: 0x14234a,
    hillNear: 0x1c3566,
    cloud: 0x2de2e6,
    accent: 0x2de2e6,
    tiles: { top: 'tile-circuit-top', fill: 'tile-circuit', oneway: 'tile-circuit-oneway' },
    digital: true,
  },
  // Decodify: the corrupted kernel. Same circuitry, hot magenta warning light.
  core: {
    sky: 0x1a0717,
    hillFar: 0x3a0f33,
    hillNear: 0x561548,
    cloud: 0xff4fa3,
    accent: 0xff4fa3,
    tiles: { top: 'tile-core-top', fill: 'tile-core', oneway: 'tile-circuit-oneway' },
    digital: true,
  },
};

export function resolveTheme(name?: string): Theme {
  if (name && name in THEMES) return THEMES[name as ThemeName];
  return THEMES.meadow;
}
