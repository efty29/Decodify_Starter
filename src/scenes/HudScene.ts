import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { getLevel } from '@/levels/worlds';
import { aiOnline } from '@/ai/oracle';
import { ART } from '@/content/art';
import { formatTime, gameState } from '@/systems/GameState';
import { TouchControls } from '@/ui/TouchControls';
import { isTouchDevice, toggleFullscreen } from '@/systems/Device';
import { sfx } from '@/systems/Sfx';

/**
 * Heads-up display, running as a parallel scene above the game.
 *
 * It listens to the event bus rather than reaching into GameScene. That keeps
 * the HUD replaceable: delete this file and the game still runs.
 */
export class HudScene extends Phaser.Scene {
  private coinsText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private livesText!: Phaser.GameObjects.Text;
  private toast!: Phaser.GameObjects.Text;
  /* Decodify HUD */
  private timerText!: Phaser.GameObjects.Text;
  private shardText!: Phaser.GameObjects.Text;
  private keyText!: Phaser.GameObjects.Text;
  private keyIcon!: Phaser.GameObjects.Image;
  private dashChip!: Phaser.GameObjects.Text;
  private deathText!: Phaser.GameObjects.Text;
  private aiChip!: Phaser.GameObjects.Text;
  private oracleBox!: Phaser.GameObjects.Container;
  private oracleText!: Phaser.GameObjects.Text;
  private oracleTag!: Phaser.GameObjects.Text;
  private shardsTotal = 0;
  private touch?: TouchControls;
  private unsubscribers: Array<() => void> = [];
  private levelId = '';

  constructor() {
    super(SCENES.HUD);
  }

  create(data: { levelId?: string }): void {
    this.levelId = data.levelId ?? gameState.currentLevelId;
    const level = getLevel(this.levelId);

    this.add
      .rectangle(0, 0, GAME.WIDTH, 54, 0x0b1220, 0.5)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1);

    this.add.image(30, 27, TEX.coin).setScrollFactor(0).setDepth(DEPTH.hud);

    this.coinsText = this.add
      .text(48, 27, '', { fontFamily: GAME.FONT, fontSize: '18px', color: '#ffe9a8' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.scoreText = this.add
      .text(136, 27, '', { fontFamily: GAME.MONO, fontSize: '14px', color: '#dbe7ff' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.add
      .text(GAME.WIDTH / 2, 16, level?.name ?? '', {
        fontFamily: GAME.FONT,
        fontSize: '17px',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud)
      .setShadow(0, 2, '#00000088', 3);

    this.livesText = this.add
      .text(GAME.WIDTH - 62, 27, '', { fontFamily: GAME.FONT, fontSize: '20px', color: '#ff8ba5' })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);

    this.add
      .text(GAME.WIDTH - 24, 27, '❚❚', {
        fontFamily: GAME.MONO,
        fontSize: '16px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.pauseGame());

    this.toast = this.add
      .text(GAME.WIDTH / 2, 104, '', {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        color: '#ffffff',
        backgroundColor: '#0b1220cc',
        padding: { x: 14, y: 8 },
        align: 'center',
        wordWrap: { width: 620 },
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setAlpha(0);

    this.buildDecodifyHud();
    this.refreshStats();

    this.unsubscribers.push(
      bus.on('coins:changed', () => this.refreshStats()),
      bus.on('score:changed', () => this.refreshStats()),
      bus.on('lives:changed', () => this.refreshStats()),
      bus.on('toast', ({ text }) => this.showToast(text)),
      bus.on('shards:changed', ({ shards, total }) => {
        this.shardsTotal = total;
        this.shardText.setText(`${shards}/${total}`);
        this.pulse(this.shardText);
      }),
      bus.on('keys:changed', ({ keys }) => {
        this.keyText.setText(`×${keys}`);
        this.keyText.setVisible(keys > 0);
        this.keyIcon.setVisible(keys > 0);
        if (keys > 0) this.pulse(this.keyText);
      }),
      bus.on('dash:changed', ({ ready }) => {
        this.dashChip.setText(ready ? 'DASH ▶' : 'DASH ·').setColor(ready ? '#ffd166' : '#5c6b80');
      }),
      bus.on('player:died', () => this.refreshStats()),
      bus.on('ai:status', () => this.refreshAiChip()),
      bus.on('oracle:say', ({ text, source }) => {
        this.refreshAiChip(source);
        if (text) this.showOracle(text, source);
      }),
    );

    if (level?.hint) {
      this.time.delayedCall(400, () => this.showToast(level.hint ?? ''));
    }

    if (isTouchDevice()) {
      this.touch = new TouchControls(this);
      this.buildPhoneButtons();
    }

    this.events.once('shutdown', () => {
      this.unsubscribers.forEach((off) => off());
      this.unsubscribers = [];
      this.touch?.destroy();
      this.touch = undefined;
    });
  }

  override update(): void {
    this.timerText?.setText(formatTime(gameState.levelTimeMs));
  }

  private buildDecodifyHud(): void {
    const y = 66;
    this.add
      .rectangle(0, 54, GAME.WIDTH, 26, 0x0b1220, 0.35)
      .setOrigin(0)
      .setDepth(DEPTH.hud - 1);

    this.timerText = this.add
      .text(16, y, '0:00.0', { fontFamily: GAME.MONO, fontSize: '14px', color: '#ffffff' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.add.image(110, y, ART.shard).setScale(0.75).setDepth(DEPTH.hud);
    this.shardText = this.add
      .text(124, y, '0/0', { fontFamily: GAME.MONO, fontSize: '14px', color: '#9ffcff' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.keyIcon = this.add
      .image(190, y, ART.key)
      .setScale(0.8)
      .setDepth(DEPTH.hud)
      .setVisible(false);
    this.keyText = this.add
      .text(204, y, '×0', { fontFamily: GAME.MONO, fontSize: '14px', color: '#ffd166' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud)
      .setVisible(false);

    this.dashChip = this.add
      .text(262, y, 'DASH ▶', { fontFamily: GAME.MONO, fontSize: '13px', color: '#ffd166' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.deathText = this.add
      .text(GAME.WIDTH / 2, y, '', { fontFamily: GAME.MONO, fontSize: '12px', color: '#ff9fb4' })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud);

    this.aiChip = this.add
      .text(GAME.WIDTH - 12, y, '', { fontFamily: GAME.MONO, fontSize: '12px', color: '#7ef2d0' })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);
    this.refreshAiChip();

    // Oracle message panel (adaptive hints).
    const panelW = 560;
    const bg = this.add
      .rectangle(0, 0, panelW, 58, 0x0b1220, 0.92)
      .setStrokeStyle(2, 0x7ef2d0, 0.8);
    const icon = this.add.image(-panelW / 2 + 26, 0, ART.oracle);
    this.oracleTag = this.add
      .text(-panelW / 2 + 48, -20, 'SYS-ORACLE', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#7ef2d0',
      })
      .setOrigin(0, 0);
    this.oracleText = this.add
      .text(-panelW / 2 + 48, -4, '', {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        color: '#ffffff',
        wordWrap: { width: panelW - 70 },
      })
      .setOrigin(0, 0);
    this.oracleBox = this.add
      .container(GAME.WIDTH / 2, 166, [bg, icon, this.oracleTag, this.oracleText])
      .setDepth(DEPTH.hud + 1)
      .setAlpha(0);

    this.shardsTotal = (getLevel(this.levelId)?.objects ?? []).filter(
      (o) => o.type === 'shard',
    ).length;
    this.shardText.setText(`${gameState.shards}/${this.shardsTotal}`);
    if (gameState.keys > 0) {
      this.keyText.setText(`×${gameState.keys}`).setVisible(true);
      this.keyIcon.setVisible(true);
    }
  }

  /** Phone: round buttons for AI hint, sound and fullscreen (no keyboard). */
  private buildPhoneButtons(): void {
    const make = (x: number, glyph: string, onTap: () => void) => {
      const ring = this.add
        .circle(x, 112, 21, 0x0b1220, 0.75)
        .setStrokeStyle(2, 0x7ef2d0, 0.8)
        .setDepth(DEPTH.hud)
        .setInteractive({ useHandCursor: true });
      const label = this.add
        .text(x, 112, glyph, { fontFamily: GAME.FONT, fontSize: '18px', color: '#ffffff' })
        .setOrigin(0.5)
        .setDepth(DEPTH.hud);
      ring.on('pointerup', () => {
        this.tweens.add({ targets: [ring, label], scale: 1.2, duration: 70, yoyo: true });
        onTap();
      });
      return label;
    };
    make(GAME.WIDTH - 34, '💡', () => bus.emit('hint:request', {}));
    const sound = make(GAME.WIDTH - 84, sfx.muted ? '🔇' : '🔊', () => {
      const muted = sfx.toggleMute();
      sound.setText(muted ? '🔇' : '🔊');
    });
    make(GAME.WIDTH - 134, '⛶', () => toggleFullscreen(this));
  }

  private refreshAiChip(source?: 'ai' | 'offline'): void {
    const on = source ? source === 'ai' : aiOnline();
    const hintKey = isTouchDevice() ? 'tap 💡 for a hint' : '[H] hint';
    this.aiChip
      .setText(on ? `AI ● ONLINE  ${hintKey}` : `AI ○ OFFLINE  ${hintKey}`)
      .setColor(on ? '#7ef2d0' : '#9fb4cc');
  }

  private showOracle(text: string, source: 'ai' | 'offline'): void {
    this.oracleTag.setText(`SYS-ORACLE · ${source === 'ai' ? 'AI LIVE' : 'OFFLINE MODE'}`);
    this.oracleText.setText(text);
    this.tweens.killTweensOf(this.oracleBox);
    this.oracleBox.setAlpha(0).setY(154);
    this.tweens.add({
      targets: this.oracleBox,
      alpha: 1,
      y: 166,
      duration: 200,
      ease: 'Back.easeOut',
    });
    this.tweens.add({ targets: this.oracleBox, alpha: 0, delay: 6500, duration: 400 });
  }

  private pulse(target: Phaser.GameObjects.Text): void {
    this.tweens.add({ targets: target, scale: 1.35, duration: 90, yoyo: true });
  }

  private refreshStats(): void {
    this.deathText?.setText(gameState.deaths > 0 ? `crashes ${gameState.deaths}` : '');
    this.coinsText.setText(`${gameState.coins}`);
    this.scoreText.setText(`SCORE ${gameState.score}`);
    const filled = '♥'.repeat(gameState.lives);
    const empty = '♡'.repeat(Math.max(0, 3 - gameState.lives));
    this.livesText.setText(gameState.assist ? '♥ ∞' : filled + empty);
  }

  private showToast(text: string): void {
    this.tweens.killTweensOf(this.toast);
    this.toast.setText(text).setAlpha(0);

    this.tweens.add({
      targets: this.toast,
      alpha: 1,
      duration: 180,
      onComplete: () => {
        this.time.delayedCall(4200, () => {
          this.tweens.add({ targets: this.toast, alpha: 0, duration: 400 });
        });
      },
    });
  }

  private pauseGame(): void {
    if (this.scene.isPaused(SCENES.GAME)) return;
    this.scene.pause(SCENES.GAME);
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelId });
  }
}
