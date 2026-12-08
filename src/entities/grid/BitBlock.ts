import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { ART } from '@/content/art';
import type { GameScene } from '@/scenes/GameScene';
import { bitIsOn, msUntilFlip } from '@/utils/bits';

export interface BitBlockOptions {
  /** Width in tiles. */
  w: number;
  /** 1 = solid during the first half of the cycle, 0 = solid during the second. */
  phase: 0 | 1;
  /** Full on+off cycle length in ms. */
  period: number;
}

/** Warning blink before a block switches off, ms. */
const WARN_MS = 420;

/**
 * Bit-Flip Block (`block.bit`): a run of tiles that flips between 1 (solid)
 * and 0 (ghost) on a shared clock. Blocks with opposite phases form
 * alternating bridges, so the player has to read the rhythm.
 *
 * - All blocks with the same period flip together (clock = scene time), which
 *   makes rhythm sections learnable.
 * - Blocks blink before they vanish, so a fall is never unfair.
 * - A block never becomes solid *inside* the player: it waits until the
 *   player has left its area (no crush deaths, no getting stuck).
 */
export class BitBlock extends Phaser.GameObjects.Rectangle {
  declare body: Phaser.Physics.Arcade.StaticBody;

  private tiles: Phaser.GameObjects.Image[] = [];
  private solid = true;
  private readonly opts: BitBlockOptions;

  constructor(scene: GameScene, x: number, y: number, opts: BitBlockOptions) {
    const width = opts.w * GAME.TILE_SIZE;
    // x is the centre of the left-most tile.
    super(scene, x - GAME.TILE_SIZE / 2 + width / 2, y, width, GAME.TILE_SIZE, 0x000000, 0);
    this.opts = opts;
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    scene.groups.bits.add(this);

    for (let i = 0; i < opts.w; i++) {
      this.tiles.push(
        scene.add.image(x + i * GAME.TILE_SIZE, y, ART.bitOn).setDepth(DEPTH.tiles + 2),
      );
    }

    const onUpdate = (time: number) => this.tick(time);
    scene.events.on('update', onUpdate);
    this.once('destroy', () => {
      scene.events.off('update', onUpdate);
      this.tiles.forEach((t) => t.destroy());
    });
    this.tick(scene.time.now);
  }

  private tick(time: number): void {
    const { period, phase } = this.opts;
    const wantOn = bitIsOn(time, period, phase);
    const warning = wantOn && msUntilFlip(time, period) < WARN_MS;

    if (wantOn && !this.solid) {
      // Do not materialise inside the player.
      const player = (this.scene as GameScene).player;
      if (player?.body && this.overlapsBody(player.body)) return;
      this.setSolid(true);
    } else if (!wantOn && this.solid) {
      this.setSolid(false);
    }

    if (this.solid) {
      const blink = warning && Math.floor(time / 70) % 2 === 0;
      this.tiles.forEach((t) => t.setAlpha(blink ? 0.35 : 1));
    }
  }

  private overlapsBody(other: Phaser.Physics.Arcade.Body): boolean {
    const b = this.getBounds();
    return (
      other.right > b.left + 2 &&
      other.left < b.right - 2 &&
      other.bottom > b.top + 2 &&
      other.top < b.bottom - 2
    );
  }

  private setSolid(on: boolean): void {
    this.solid = on;
    this.body.enable = on;
    this.tiles.forEach((t) => {
      t.setTexture(on ? ART.bitOn : ART.bitOff);
      t.setAlpha(on ? 1 : 0.8);
    });
    (this.scene as GameScene).onBitFlip?.(this.x, this.y, on);
  }
}
