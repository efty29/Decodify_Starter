import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { input } from '@/systems/InputManager';

/**
 * On-screen controls for touch devices.
 *
 * They talk to the same InputManager as the keyboard, so the player code does
 * not know or care which one is in use. Add buttons here for new actions.
 */
export class TouchControls {
  private objects: Phaser.GameObjects.GameObject[] = [];

  constructor(private scene: Phaser.Scene) {
    scene.input.addPointer(3);

    // Decodify phone layout: thumbs in the corners, see-through so the
    // floor stays readable. Dash sits next to jump for jump+dash combos.
    this.makeButton(62, GAME.HEIGHT - 62, 40, '◀', 'left');
    this.makeButton(156, GAME.HEIGHT - 62, 40, '▶', 'right');
    this.makeButton(GAME.WIDTH - 66, GAME.HEIGHT - 70, 46, '⤒', 'jump');
    this.makeButton(GAME.WIDTH - 166, GAME.HEIGHT - 50, 34, '»', 'dash');
  }

  private makeButton(
    x: number,
    y: number,
    radius: number,
    glyph: string,
    action: 'left' | 'right' | 'jump' | 'dash',
  ): void {
    const circle = this.scene.add
      .circle(x, y, radius, 0xffffff, 0.1)
      .setStrokeStyle(2, 0xffffff, 0.3)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: false });

    const label = this.scene.add
      .text(x, y, glyph, {
        fontFamily: GAME.FONT,
        fontSize: `${Math.round(radius * 0.8)}px`,
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    const press = (down: boolean) => {
      input.setTouch(action, down);
      circle.setFillStyle(0xffffff, down ? 0.32 : 0.1);
    };

    circle.on('pointerdown', () => press(true));
    circle.on('pointerup', () => press(false));
    circle.on('pointerout', () => press(false));
    circle.on('pointerupoutside', () => press(false));

    this.objects.push(circle, label);
  }

  destroy(): void {
    input.setTouch('left', false);
    input.setTouch('right', false);
    input.setTouch('jump', false);
    this.objects.forEach((object) => object.destroy());
    this.objects = [];
  }
}
