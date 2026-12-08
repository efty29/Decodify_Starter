import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { getLevel, nextLevel } from '@/levels/worlds';
import { formatTime, gameState } from '@/systems/GameState';
import { sfx } from '@/systems/Sfx';
import { save } from '@/systems/SaveManager';
import { Button } from '@/ui/Button';
import type { RunResult } from '@/types';

/** End-of-level / game-over screen. */
export class ResultScene extends Phaser.Scene {
  private result!: RunResult;

  constructor() {
    super(SCENES.RESULT);
  }

  create(data: RunResult): void {
    this.result = data;
    const complete = data.outcome === 'complete';
    const level = getLevel(data.levelId);
    const next = nextLevel(data.levelId);
    const best = save.bestFor(data.levelId);

    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, complete ? 0x10251c : 0x26141a, 0.92)
      .setOrigin(0)
      .setDepth(DEPTH.background);

    this.add
      .text(GAME.WIDTH / 2, 118, complete ? 'LEVEL COMPLETE' : 'GAME OVER', {
        fontFamily: GAME.FONT,
        fontSize: '54px',
        fontStyle: 'bold',
        color: complete ? '#b7f0c8' : '#ffb4b4',
        stroke: '#0b1220',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.add
      .text(GAME.WIDTH / 2, 172, level?.name ?? data.levelId, {
        fontFamily: GAME.FONT,
        fontSize: '20px',
        color: '#eaf3ff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const shardLine =
      (data.shardsTotal ?? 0) > 0
        ? [`Data shards       ${data.shards ?? 0}/${data.shardsTotal}`]
        : [];
    const lines = complete
      ? [
          `Time              ${formatTime(data.timeMs ?? 0)}`,
          `Crashes           ${data.deaths ?? 0}`,
          ...shardLine,
          `Score             ${data.score}`,
          `Lives remaining   ${data.lives}`,
        ]
      : [
          `Time              ${formatTime(data.timeMs ?? 0)}`,
          ...shardLine,
          `Score             ${data.score}`,
        ];

    if (complete && data.rank) {
      const colors: Record<string, string> = {
        S: '#ffd166',
        A: '#7ef2d0',
        B: '#9ffcff',
        C: '#c9d6e8',
      };
      const rank = this.add
        .text(GAME.WIDTH / 2 + 250, 256, data.rank, {
          fontFamily: GAME.FONT,
          fontSize: '96px',
          fontStyle: 'bold',
          color: colors[data.rank] ?? '#ffffff',
          stroke: '#0b1220',
          strokeThickness: 10,
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay)
        .setScale(3)
        .setAlpha(0);
      this.add
        .text(GAME.WIDTH / 2 + 250, 316, 'RANK', {
          fontFamily: GAME.MONO,
          fontSize: '14px',
          color: '#c9d6e8',
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);
      this.tweens.add({
        targets: rank,
        scale: 1,
        alpha: 1,
        delay: 350,
        duration: 260,
        ease: 'Back.easeOut',
        onComplete: () => {
          sfx.play(data.rank === 'S' ? 'shard' : 'stomp');
          this.cameras.main.shake(90, 0.004);
        },
      });
    }

    this.add
      .text(GAME.WIDTH / 2 - (complete && data.rank ? 60 : 0), 206, lines.join('\n'), {
        fontFamily: GAME.MONO,
        fontSize: '17px',
        color: '#dbe7ff',
        align: 'left',
        lineSpacing: 6,
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.overlay);

    if (complete && best) {
      this.add
        .text(
          GAME.WIDTH / 2,
          358,
          `best   ${best.timeMs ? formatTime(best.timeMs) : '--'}  ·  ${best.coins} coins  ·  ${best.score} pts`,
          {
            fontFamily: GAME.MONO,
            fontSize: '13px',
            color: '#9fb4cc',
          },
        )
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);
    }

    if (complete && next) {
      new Button(this, GAME.WIDTH / 2, 410, `Next: ${next.name}`, {
        primary: true,
        onClick: () => this.startNext(next.id),
      });
      new Button(this, GAME.WIDTH / 2, 466, 'Retry this level', { onClick: () => this.retry() });
    } else {
      new Button(this, GAME.WIDTH / 2, 410, complete ? 'Back to level select' : 'Try again', {
        primary: !complete,
        onClick: () => (complete ? this.toSelect() : this.retry()),
      });
      new Button(this, GAME.WIDTH / 2, 466, 'Level select', { onClick: () => this.toSelect() });
    }

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 26,
        complete && next
          ? 'ENTER  next      R  retry      ESC  level select'
          : 'ENTER / ESC  level select      R  retry',
        { fontFamily: GAME.MONO, fontSize: '12px', color: '#c9d6e8' },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.input.keyboard?.on('keydown-ENTER', () => {
      if (complete && next) this.startNext(next.id);
      else this.toSelect();
    });
    this.input.keyboard?.on('keydown-ESC', () => this.toSelect());
    this.input.keyboard?.on('keydown-R', () => this.retry());
  }

  private startNext(levelId: string): void {
    gameState.startLevel(levelId);
    this.scene.start(SCENES.GAME, { levelId });
  }

  private retry(): void {
    gameState.startRun(this.result.levelId);
    this.scene.start(SCENES.GAME, { levelId: this.result.levelId });
  }

  private toSelect(): void {
    bus.emit('toast', { text: '' });
    gameState.reset();
    this.scene.start(SCENES.LEVEL_SELECT);
  }
}
