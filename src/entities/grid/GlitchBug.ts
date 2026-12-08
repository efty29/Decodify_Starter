import { ART } from '@/content/art';
import { GAME } from '@/config/game';
import { Enemy } from '@/entities/Enemy';
import type { GameScene } from '@/scenes/GameScene';

/**
 * Glitch Bug (`enemy.bug`): a flying corruption that drifts along a
 * figure-of-eight-ish path. Ignores walls and gravity, so it guards air
 * routes. Stomp it, or Overclock-dash straight through it.
 *
 * Options: `rangeX` / `rangeY` in tiles (default 3 / 1), `speed` (default 1).
 */
export class GlitchBug extends Enemy {
  readonly dashable = true;
  private homeX: number;
  private homeY: number;
  private rx: number;
  private ry: number;
  private rate: number;
  private seed: number;

  constructor(scene: GameScene, x: number, y: number, rangeX = 3, rangeY = 1, speed = 1) {
    super(scene, x, y, ART.bug, 0);
    this.homeX = x;
    this.homeY = y;
    this.rx = rangeX * GAME.TILE_SIZE;
    this.ry = rangeY * GAME.TILE_SIZE;
    this.rate = speed;
    this.seed = (x * 13 + y * 7) % 1000;
    this.points = 150;
    scene.groups.flyers.add(this);
    this.body.setAllowGravity(false);
    this.body.setSize(20, 18);
    this.body.setOffset(6, 10);
    this.play('bug-fly');
  }

  protected tick(time: number): void {
    const t = ((time + this.seed) / 1000) * this.rate;
    const tx = this.homeX + Math.sin(t * 1.3) * this.rx;
    const ty = this.homeY + Math.sin(t * 2.6) * this.ry;
    // Velocity-follow keeps the arcade body honest (no teleporting).
    this.body.setVelocity((tx - this.x) * 10, (ty - this.y) * 10);
    this.setFlipX(Math.cos(t * 1.3) > 0);
  }
}
