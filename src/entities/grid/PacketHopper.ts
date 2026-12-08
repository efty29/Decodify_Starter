import { ART } from '@/content/art';
import { GAME } from '@/config/game';
import { Enemy } from '@/entities/Enemy';
import type { GameScene } from '@/scenes/GameScene';

/**
 * Packet Hopper (`enemy.hopper`): a ground enemy that crouches, then leaps
 * toward the player when they come within 6 tiles. The crouch is the tell.
 * Stomp it while it is airborne or crouching.
 */
export class PacketHopper extends Enemy {
  private nextHopAt = 0;
  private crouching = false;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, ART.hopper, 0);
    this.points = 200;
    scene.groups.enemies.add(this);
    this.body.setSize(22, 22);
    this.body.setOffset(5, 10);
    this.nextHopAt = scene.time.now + 900 + ((x * 3) % 600);
  }

  protected tick(time: number): void {
    const scene = this.scene as GameScene;
    const player = scene.player;
    const onGround = this.body.blocked.down;

    if (onGround) this.body.setVelocityX(this.body.velocity.x * 0.8);
    if (!player || !onGround) {
      this.setFrame(0);
      return;
    }

    const dx = player.x - this.x;
    const near =
      Math.abs(dx) < 6 * GAME.TILE_SIZE && Math.abs(player.y - this.y) < 5 * GAME.TILE_SIZE;
    this.setFlipX(dx > 0);

    if (!near) {
      this.setFrame(0);
      this.crouching = false;
      return;
    }

    if (time > this.nextHopAt - 380 && !this.crouching) {
      this.crouching = true;
      this.setFrame(1);
    }
    if (time > this.nextHopAt) {
      this.crouching = false;
      this.setFrame(0);
      this.body.setVelocity(Math.sign(dx) * 150, -560);
      this.nextHopAt = time + 1500;
    }
  }
}
