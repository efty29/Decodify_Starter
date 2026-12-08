import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { ART } from '@/content/art';
import type { GameScene } from '@/scenes/GameScene';

/**
 * Firewall Gate (`gate.firewall`): a laser wall that blocks the path until the
 * player walks into it carrying a Cipher Key. `h` is the height in tiles,
 * growing upward from the tile it is placed on.
 */
export class FirewallGate extends Phaser.GameObjects.Rectangle {
  declare body: Phaser.Physics.Arcade.StaticBody;

  readonly gateId: string;
  open = false;
  private bars: Phaser.GameObjects.Image[] = [];
  private hint: Phaser.GameObjects.Text;

  constructor(scene: GameScene, x: number, y: number, h: number, gateId: string) {
    const height = h * GAME.TILE_SIZE;
    super(scene, x, y + GAME.TILE_SIZE / 2 - height / 2, GAME.TILE_SIZE, height, 0x000000, 0);
    this.gateId = gateId;
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    scene.groups.gates.add(this);

    for (let i = 0; i < h; i++) {
      const bar = scene.add
        .image(x, y - i * GAME.TILE_SIZE, ART.firewall)
        .setDepth(DEPTH.hazards + 1);
      this.bars.push(bar);
      scene.tweens.add({
        targets: bar,
        alpha: 0.65,
        duration: 260 + i * 40,
        yoyo: true,
        repeat: -1,
      });
    }

    this.hint = scene.add
      .text(x, y - height + 8, '🔒 KEY', {
        fontFamily: GAME.MONO,
        fontSize: '10px',
        color: '#ffd166',
        backgroundColor: '#1a0710cc',
        padding: { x: 3, y: 1 },
      })
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.hazards + 2);

    this.once('destroy', () => {
      this.bars.forEach((b) => b.destroy());
      this.hint.destroy();
    });
  }

  /** Remove the wall. `instant` is used when respawning past an opened gate. */
  unlock(instant = false): void {
    if (this.open) return;
    this.open = true;
    this.body.enable = false;
    this.hint.destroy();
    if (instant) {
      this.bars.forEach((b) => b.destroy());
      return;
    }
    this.bars.forEach((bar, i) => {
      this.scene.tweens.killTweensOf(bar);
      this.scene.tweens.add({
        targets: bar,
        scaleX: 0,
        alpha: 0,
        delay: i * 50,
        duration: 220,
        onComplete: () => bar.destroy(),
      });
    });
  }
}
