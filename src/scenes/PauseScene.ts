import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { Button } from '@/ui/Button';
import { input } from '@/systems/InputManager';
import { gameState } from '@/systems/GameState';
import { sfx } from '@/systems/Sfx';
import { bus } from '@/core/EventBus';

/** Pause overlay. Runs above the frozen game scene. */
export class PauseScene extends Phaser.Scene {
  private levelId = '1-1';

  constructor() {
    super(SCENES.PAUSE);
  }

  create(data: { levelId?: string }): void {
    this.levelId = data.levelId ?? '1-1';
    input.clearTransient();
    // Decodify: draw above the HUD so toasts never cover the menu.
    this.scene.bringToTop();

    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x05080d, 0.72)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay - 1);

    this.add
      .text(GAME.WIDTH / 2, 132, 'PAUSED', {
        fontFamily: GAME.FONT,
        fontSize: '52px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0b1220',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    new Button(this, GAME.WIDTH / 2, 232, 'Resume', {
      primary: true,
      onClick: () => this.resume(),
    });
    new Button(this, GAME.WIDTH / 2, 292, 'Restart level', { onClick: () => this.restart() });
    new Button(this, GAME.WIDTH / 2, 352, 'Quit to level select', { onClick: () => this.quit() });

    const assist = this.add
      .text(GAME.WIDTH / 2, 404, '', {
        fontFamily: GAME.MONO,
        fontSize: '14px',
        color: '#ffd166',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);
    const refresh = () =>
      assist.setText(
        `T  Assist mode (infinite lives): ${gameState.assist ? 'ON' : 'OFF'}      M  sound: ${sfx.muted ? 'OFF' : 'ON'}`,
      );
    refresh();
    const toggleAssist = () => {
      gameState.toggleAssist();
      bus.emit('lives:changed', { lives: gameState.lives });
      refresh();
    };
    const toggleSound = () => {
      sfx.toggleMute();
      refresh();
    };
    this.input.keyboard?.on('keydown-T', toggleAssist);
    this.input.keyboard?.on('keydown-M', toggleSound);
    // Phone: tap the left half of the line for assist, the right half for sound.
    assist
      .setInteractive({ useHandCursor: true })
      .on('pointerup', (pointer: Phaser.Input.Pointer) =>
        pointer.x < GAME.WIDTH / 2 + 120 ? toggleAssist() : toggleSound(),
      );

    this.add
      .text(
        GAME.WIDTH / 2,
        448,
        'Move A/D  ·  Jump SPACE  ·  Dash SHIFT/X  ·  AI hint H  ·  Tuning ~',
        { fontFamily: GAME.MONO, fontSize: '12px', color: '#9fb4cc' },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.add
      .text(GAME.WIDTH / 2, 480, 'ESC / P  resume      R  restart      Q  quit', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#c9d6e8',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.input.keyboard?.on('keydown-ESC', () => this.resume());
    this.input.keyboard?.on('keydown-P', () => this.resume());
    this.input.keyboard?.on('keydown-R', () => this.restart());
    this.input.keyboard?.on('keydown-Q', () => this.quit());
  }

  private resume(): void {
    this.scene.resume(SCENES.GAME);
    this.scene.stop();
  }

  private restart(): void {
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    manager.start(SCENES.GAME, { levelId: this.levelId });
  }

  private quit(): void {
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    manager.start(SCENES.LEVEL_SELECT);
  }
}
