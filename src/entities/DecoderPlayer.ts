import { DEPTH } from '@/config/game';
import { TUNING } from '@/config/physics';
import { bus } from '@/core/EventBus';
import { Player } from '@/entities/Player';
import { input } from '@/systems/InputManager';
import { sfx } from '@/systems/Sfx';

/** Minimum time between two dashes, even on the ground. */
const DASH_COOLDOWN_MS = 380;

/**
 * Dex, the Decodify hero: the starter controller plus an **Overclock dash**.
 *
 * - Shift / X / K dashes horizontally (TUNING.dashSpeed for TUNING.dashMs).
 * - Gravity is suspended during the dash, so it crosses gaps a jump cannot.
 * - One dash per airtime; landing or touching an Overclock Orb refills it.
 * - A dash passes through Glitch Bugs and deletes them (see GameScene).
 * - Leaves cyan after-images, the main "juice" for the mechanic.
 */
export class DecoderPlayer extends Player {
  dashReady = true;
  private dashUntil = 0;
  private dashDir = 1;
  private wasDashing = false;
  private nextDashAt = 0;
  private nextGhostAt = 0;

  isDashing(time: number): boolean {
    return time < this.dashUntil;
  }

  refillDash(): boolean {
    if (this.dashReady) return false;
    this.setDashReady(true);
    return true;
  }

  private setDashReady(ready: boolean): void {
    if (this.dashReady === ready) return;
    this.dashReady = ready;
    bus.emit('dash:changed', { ready });
  }

  override update(time: number, delta: number): void {
    if (this.dead) return;

    const onGround = this.body.blocked.down;
    if (onGround && !this.isDashing(time)) this.setDashReady(true);

    const wantsDash = input.consumeDash();
    if (wantsDash && this.dashReady && time >= this.nextDashAt) {
      const held = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      this.dashDir = held !== 0 ? held : this.direction;
      this.dashUntil = time + TUNING.dashMs;
      this.nextDashAt = time + DASH_COOLDOWN_MS;
      this.wasDashing = true;
      this.setFlipX(this.dashDir < 0);
      this.body.setAllowGravity(false);
      if (!onGround) this.setDashReady(false);
      sfx.play('dash');
      this.scene.cameras.main.shake(60, 0.002);
    }

    if (this.isDashing(time)) {
      this.body.setVelocity(this.dashDir * TUNING.dashSpeed, 0);
      this.play('player-run', true);
      if (time >= this.nextGhostAt) {
        this.nextGhostAt = time + 28;
        this.ghost();
      }
      return;
    }

    if (this.wasDashing) {
      this.wasDashing = false;
      this.body.setAllowGravity(true);
      this.body.setVelocityX(this.body.velocity.x * 0.55);
    }

    super.update(time, delta);

    // A faint gold glow while a dash is banked in the air.
    if (!onGround && this.dashReady) this.setTint(0xfff1c2);
    else if (!this.isInvulnerable(time)) this.clearTint();
  }

  private ghost(): void {
    const g = this.scene.add
      .image(this.x, this.y, this.texture.key, this.frame.name)
      .setFlipX(this.flipX)
      .setTint(0x2de2e6)
      .setAlpha(0.55)
      .setDepth(DEPTH.player - 1);
    this.scene.tweens.add({
      targets: g,
      alpha: 0,
      duration: 220,
      onComplete: () => g.destroy(),
    });
  }

  override kill(): void {
    this.dashUntil = 0;
    this.body.setAllowGravity(true);
    super.kill();
  }
}
