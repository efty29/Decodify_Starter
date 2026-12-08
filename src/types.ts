/**
 * Shared, framework-free types.
 *
 * Everything here is data only. Nothing in this file imports Phaser, which is
 * why the level validator and the unit tests can use it in plain Node.
 */

/** The kinds of tile the level loader understands. */
export type TileKind = 'solid' | 'oneway' | 'spike' | 'spring';

/** A point in **tile** units (fractional values are allowed). */
export interface TilePoint {
  x: number;
  y: number;
}

/**
 * One thing to place in a level. `type` is looked up in the entity registry,
 * so participants add new object types without touching the loader.
 */
export interface SpawnSpec {
  type: string;
  x: number;
  y: number;
  [key: string]: unknown;
}

/**
 * A level is plain JSON: a rectangular ASCII map plus a list of objects.
 * See docs/LEVEL_FORMAT.md for a guided tour.
 */
export interface LevelDef {
  id: string;
  world: number;
  name: string;
  /** Visual theme. Defaults to `meadow`. */
  theme?: ThemeName;
  /** Optional override; defaults to GAME.TILE_SIZE (32). */
  tileSize?: number;
  /** Where the player appears, in tile units. */
  playerStart: TilePoint;
  /** Maps single characters in `map` to a tile kind. Unlisted chars are empty. */
  legend: Record<string, TileKind>;
  /** Equal-length rows of characters. */
  map: string[];
  /** Enemies, coins, NPCs, the goal, platforms… */
  objects?: SpawnSpec[];
  /** Short line shown when the level starts. */
  hint?: string;
  /** Decodify: target time in seconds used for the S/A/B/C rank. */
  parTime?: number;
  /** Decodify: offline adaptive tips, shown after repeated deaths. */
  tips?: string[];
  /** Decodify: one-line lore for the level-select card and the Oracle prompt. */
  lore?: string;
}

export type ThemeName = 'meadow' | 'cave' | 'dusk' | 'grid' | 'core';

/** Theme colours + which tile textures to draw. */
export interface Theme {
  sky: number;
  hillFar: number;
  hillNear: number;
  cloud: number;
  accent: number;
  /** Optional tile texture keys (Decodify circuit tiles). Defaults to grass/dirt. */
  tiles?: { top: string; fill: string; oneway: string };
  /** Draw a neon grid + data rain backdrop instead of hills. */
  digital?: boolean;
}

/** Why the player died; drives adaptive hints. */
export type DeathCause = 'spike' | 'fall' | 'enemy' | 'crush';

/** Payloads for the global event bus. Add your own events here. */
export interface GameEvents {
  'coins:changed': { coins: number };
  'lives:changed': { lives: number };
  'score:changed': { score: number };
  'level:started': {
    levelId: string;
    name: string;
    hint?: string;
    lives: number;
    coins: number;
    score: number;
  };
  'level:complete': { levelId: string; coins: number; score: number; lives: number };
  'game:over': { levelId: string; coins: number; score: number };
  toast: { text: string };
  'shards:changed': { shards: number; total: number };
  'keys:changed': { keys: number };
  'dash:changed': { ready: boolean };
  'checkpoint:reached': { x: number; y: number };
  'player:died': { cause: DeathCause; deaths: number };
  'ai:status': { online: boolean };
  'oracle:say': { text: string; source: 'ai' | 'offline' };
  /** Phone HUD hint button (same as pressing H). */
  'hint:request': Record<string, never>;
  'tuning:changed': { key: string; value: number };
}

/** Result handed to the ResultScene. */
export interface RunResult {
  outcome: 'complete' | 'gameover';
  levelId: string;
  coins: number;
  score: number;
  lives: number;
  /** Decodify run stats (optional so older callers still type-check). */
  timeMs?: number;
  deaths?: number;
  shards?: number;
  shardsTotal?: number;
  rank?: string;
}
