import { bus } from '@/core/EventBus';
import type { DeathCause } from '@/types';

/** A save node the player has touched in the current level. */
export interface CheckpointState {
  levelId: string;
  /** Respawn position in pixels. */
  x: number;
  y: number;
  /** Firewall gates that were already open when the node was touched. */
  openedGates: string[];
  /** Cipher keys held (not yet spent) when the node was touched. */
  keys: number;
  /** Collected keys/shards (by spawn id) so they do not respawn. */
  taken: string[];
}

const MAX_LIVES = 5;
const ASSIST_KEY = 'decodify.assist.v1';

function loadAssist(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(ASSIST_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Run state that must survive a scene restart: lives, coins, score.
 *
 * Decodify adds per-level stats that survive a *respawn* (death -> restart at
 * a save node) but reset when a level is entered fresh: timer, deaths, keys,
 * shards and the active checkpoint.
 *
 * Kept as a module singleton on purpose — restarting the GameScene (death,
 * retry) should not wipe the run.
 */
class GameState {
  lives = 3;
  /** Coins collected across the whole run (shown in the HUD). */
  coins = 0;
  score = 0;
  /** Coins collected in the current level (saved as the level best). */
  levelCoins = 0;
  currentLevelId = '';

  /* ---- Decodify per-level stats ---- */
  levelTimeMs = 0;
  deaths = 0;
  keys = 0;
  shards = 0;
  checkpoint: CheckpointState | null = null;
  /** Spawn ids of one-off pickups already taken this attempt. */
  taken = new Set<string>();
  /** Deaths per cause in this level, for adaptive hints. */
  causes: Record<DeathCause, number> = { spike: 0, fall: 0, enemy: 0, crush: 0 };
  /** Assist mode: lives never run out. Persisted. */
  assist = loadAssist();
  /** Coins counted toward the next extra life. */
  private coinsToLife = 0;

  startRun(levelId: string): void {
    this.lives = 3;
    this.coins = 0;
    this.score = 0;
    this.coinsToLife = 0;
    this.startLevel(levelId);
  }

  /** Entering a new level keeps lives/score, resets per-level counters. */
  startLevel(levelId: string): void {
    this.currentLevelId = levelId;
    this.levelCoins = 0;
    this.levelTimeMs = 0;
    this.deaths = 0;
    this.keys = 0;
    this.shards = 0;
    this.checkpoint = null;
    this.taken = new Set();
    this.causes = { spike: 0, fall: 0, enemy: 0, crush: 0 };
  }

  /**
   * A respawn after death: the level restarts but time, deaths and the save
   * node survive. Keys/shards roll back to what the save node recorded.
   */
  respawn(): void {
    this.levelCoins = 0;
    const cp = this.checkpoint;
    this.keys = cp ? cp.keys : 0;
    this.taken = new Set(cp ? cp.taken : []);
    this.shards = [...this.taken].filter((id) => id.startsWith('shard@')).length;
  }

  addCoin(): void {
    this.coins += 1;
    this.levelCoins += 1;
    this.addScore(10);
    bus.emit('coins:changed', { coins: this.coins });

    this.coinsToLife += 1;
    if (this.coinsToLife >= 50) {
      this.coinsToLife = 0;
      this.gainLife('50 coins: +1 life!');
    }
  }

  addScore(points: number): void {
    this.score += points;
    bus.emit('score:changed', { score: this.score });
  }

  gainLife(reason: string): void {
    if (this.lives >= MAX_LIVES) return;
    this.lives += 1;
    bus.emit('lives:changed', { lives: this.lives });
    bus.emit('toast', { text: reason });
  }

  /** Returns true when the player still has lives left. */
  loseLife(): boolean {
    if (this.assist) {
      // Assist mode: hits still count as deaths for stats, lives never drop.
      bus.emit('lives:changed', { lives: this.lives });
      return true;
    }
    this.lives = Math.max(0, this.lives - 1);
    bus.emit('lives:changed', { lives: this.lives });
    return this.lives > 0;
  }

  recordDeath(cause: DeathCause): number {
    this.deaths += 1;
    this.causes[cause] += 1;
    bus.emit('player:died', { cause, deaths: this.deaths });
    return this.deaths;
  }

  toggleAssist(): boolean {
    this.assist = !this.assist;
    try {
      localStorage.setItem(ASSIST_KEY, this.assist ? '1' : '0');
    } catch {
      // ignore
    }
    return this.assist;
  }

  reset(): void {
    this.lives = 3;
    this.coins = 0;
    this.score = 0;
    this.levelCoins = 0;
    this.currentLevelId = '';
    this.startLevel('');
  }
}

export const gameState = new GameState();

/** Rank a finished level. Pure, so it is unit-tested. */
export function rankFor(opts: {
  timeMs: number;
  parTime?: number;
  deaths: number;
  shards: number;
  shardsTotal: number;
}): 'S' | 'A' | 'B' | 'C' {
  const par = (opts.parTime ?? 90) * 1000;
  const allShards = opts.shards >= opts.shardsTotal;
  let points = 0;
  if (opts.timeMs <= par) points += 2;
  else if (opts.timeMs <= par * 1.5) points += 1;
  if (opts.deaths === 0) points += 2;
  else if (opts.deaths <= 2) points += 1;
  if (allShards) points += 2;
  else if (opts.shards > 0) points += 1;
  if (points >= 6) return 'S';
  if (points >= 4) return 'A';
  if (points >= 2) return 'B';
  return 'C';
}

/** mm:ss.t formatting for the HUD and result screen. */
export function formatTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 100));
  const tenths = total % 10;
  const seconds = Math.floor(total / 10) % 60;
  const minutes = Math.floor(total / 600);
  return `${minutes}:${String(seconds).padStart(2, '0')}.${tenths}`;
}
