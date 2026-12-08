import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { ART } from '@/content/art';
import type { GameScene } from '@/scenes/GameScene';

export type PickupKind = 'key' | 'shard' | 'orb';

/**
 * One class for the three Decodify pickups (they share bobbing, overlap and
 * pop-out behaviour):
 *
 *  - `key.cipher`     Cipher Key. Opens one Firewall Gate.
 *  - `shard`          Data Shard. 3 hidden per level; +250 pts, needed for rank S.
 *  - `orb.overclock`  Overclock Orb. Refills the dash in mid-air, respawns.
 */
export class Pickup extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;

  readonly kind: PickupKind;
  readonly pickupId: string;
  taken = false;
  private homeY: number;

  constructor(scene: GameScene, x: number, y: number, kind: PickupKind, pickupId: string) {
    const tex = kind === 'key' ? ART.key : kind === 'shard' ? ART.shard : ART.orb;
    super(scene, x, y, tex);
    this.kind = kind;
    this.pickupId = pickupId;
    this.homeY = y;
    scene.add.existing(this);
    scene.physics.add.existing(this);
    scene.groups.pickups.add(this);
    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    this.body.setCircle(10, this.width / 2 - 10, this.height / 2 - 10);
    this.setDepth(DEPTH.items + 1);
    this.bob();

    if (kind === 'shard') {
      scene.tweens.add({ targets: this, angle: 360, duration: 2600, repeat: -1 });
    }
  }

  private bob(): void {
    this.scene.tweens.add({
      targets: this,
      y: this.homeY - 5,
      duration: 650,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  /** Returns true the first time it is collected. */
  collect(): boolean {
    if (this.taken) return false;
    this.taken = true;
    this.body.enable = false;

    if (this.kind === 'orb') {
      // Orbs come back so the route can be retried.
      this.setAlpha(0.15);
      this.scene.time.delayedCall(2200, () => {
        if (!this.active) return;
        this.taken = false;
        this.body.enable = true;
        this.setAlpha(1);
        this.setScale(1);
      });
      this.scene.tweens.add({ targets: this, scale: 1.6, duration: 120, yoyo: true });
      return true;
    }

    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.add({
      targets: this,
      y: this.y - 26,
      alpha: 0,
      scale: 2,
      duration: 300,
      onComplete: () => this.destroy(),
    });
    return true;
  }
}

/**
 * Save Node (`checkpoint`): touch it and every later death respawns you here
 * with the same timer, the keys you held, and gates you opened.
 */
export class SaveNode extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.StaticBody;

  active2 = false;

  constructor(scene: GameScene, x: number, y: number, lit: boolean) {
    super(scene, x, y, lit ? ART.nodeOn : ART.nodeOff);
    this.setOrigin(0.5, 1);
    this.y = y + 16;
    this.active2 = lit;
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.body.setSize(28, 60);
    this.setDepth(DEPTH.items);
    scene.groups.nodes.add(this);
  }

  activate(): boolean {
    if (this.active2) return false;
    this.active2 = true;
    this.setTexture(ART.nodeOn);
    this.scene.tweens.add({ targets: this, scaleY: 1.15, duration: 90, yoyo: true });
    return true;
  }
}
