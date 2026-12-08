import Phaser from 'phaser';
import { aiOnline, probeAi } from '@/ai/oracle';
import { generateSector } from '@/ai/sector';
import { GAME, SCENES } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { registerLevel, WORLDS, type World } from '@/levels/worlds';
import { save } from '@/systems/SaveManager';
import { formatTime, gameState } from '@/systems/GameState';
import { sfx } from '@/systems/Sfx';
import type { LevelDef } from '@/types';

interface Card {
  level: LevelDef;
  container: Phaser.GameObjects.Container;
  frame: Phaser.GameObjects.Rectangle;
  locked: boolean;
}

const CARD_W = 200;
const CARD_H = 104;
const CARD_GAP = 22;

/**
 * Level select. Shows every level in every world, greys out locked ones, and
 * starts the chosen level. Progression is read from the save file.
 *
 * Decodify additions: best time + shards per card, and the AI "Glitch Sector"
 * generator (G) with an offline seeded fallback.
 *
 * Judge shortcut: U unlocks every registered level (SaveManager.unlockAll).
 */
export class LevelSelectScene extends Phaser.Scene {
  private cards: Card[] = [];
  private selected = 0;
  private generating = false;
  private sectorStatus!: Phaser.GameObjects.Text;

  constructor() {
    super(SCENES.LEVEL_SELECT);
  }

  create(): void {
    this.cards = [];
    this.generating = false;
    const theme = resolveTheme('grid');
    createBackground(this, theme, GAME.WIDTH);

    this.add
      .text(GAME.WIDTH / 2, 44, 'Choose a Sector', {
        fontFamily: GAME.FONT,
        fontSize: '38px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0b1220',
        strokeThickness: 8,
      })
      .setOrigin(0.5);

    this.add
      .text(GAME.WIDTH / 2, 82, 'Beat a level to unlock the next one  ·  ◆ = data shards found', {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        color: '#cfe9ff',
      })
      .setOrigin(0.5);

    WORLDS.forEach((world, worldIndex) => {
      const labelY = 118 + worldIndex * 150;
      this.add
        .text(GAME.WIDTH / 2, labelY, `WORLD ${world.id} · ${world.name.toUpperCase()}`, {
          fontFamily: GAME.MONO,
          fontSize: '13px',
          color: worldIndex === 0 ? '#ffe9a8' : '#9ffcff',
        })
        .setOrigin(0.5);
      world.levels.forEach((level, localIndex) => {
        this.createCard(world, level, localIndex, labelY + 18 + CARD_H / 2);
      });
    });

    this.createSectorButton(118 + WORLDS.length * 150 + 4);

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 22,
        '← → ↑ ↓ select    ENTER play    1-9 quick play    G generate sector    U unlock all    ESC back',
        { fontFamily: GAME.MONO, fontSize: '12px', color: '#dbe7ff' },
      )
      .setOrigin(0.5);

    this.select(0);

    this.input.keyboard?.on('keydown-LEFT', () => this.move(-1));
    this.input.keyboard?.on('keydown-RIGHT', () => this.move(1));
    this.input.keyboard?.on('keydown-UP', () => this.moveRow(-1));
    this.input.keyboard?.on('keydown-DOWN', () => this.moveRow(1));
    this.input.keyboard?.on('keydown-ENTER', () => this.startSelected());
    this.input.keyboard?.on('keydown-SPACE', () => this.startSelected());
    // Judge shortcut (must keep working): unlock every registered level.
    this.input.keyboard?.on('keydown-U', () => {
      save.unlockAll(WORLDS.flatMap((w) => w.levels.map((l) => l.id)));
      this.scene.restart();
    });
    this.input.keyboard?.on('keydown-G', () => void this.generate());
    this.input.keyboard?.on('keydown-ESC', () => this.scene.start(SCENES.TITLE));
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      const match = /^Digit([1-9])$/.exec(event.code);
      if (!match) return;
      const index = Number(match[1]) - 1;
      if (index < this.cards.length) {
        this.select(index);
        this.startSelected();
      }
    });

    void probeAi().then(() => this.refreshSectorStatus());
  }

  private createCard(world: World, level: LevelDef, localIndex: number, y: number): void {
    const unlocked = save.isUnlocked(level.id);
    const total = world.levels.length * CARD_W + (world.levels.length - 1) * CARD_GAP;
    const x = GAME.WIDTH / 2 - total / 2 + CARD_W / 2 + localIndex * (CARD_W + CARD_GAP);
    const digital = resolveTheme(level.theme).digital;

    const frame = this.add.rectangle(0, 0, CARD_W, CARD_H, 0x101a2c, 0.92).setOrigin(0.5);
    frame.setStrokeStyle(2, 0xffffff, 0.2);

    const number = this.add
      .text(-CARD_W / 2 + 10, -CARD_H / 2 + 7, `${this.cards.length + 1} · ${level.id}`, {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: digital ? '#2de2e6' : '#9fb4cc',
      })
      .setOrigin(0, 0);

    const name = this.add
      .text(0, -12, level.name, {
        fontFamily: GAME.FONT,
        fontSize: '18px',
        color: unlocked ? '#ffffff' : '#7d8ea6',
        align: 'center',
        wordWrap: { width: CARD_W - 20 },
      })
      .setOrigin(0.5);

    const best = save.bestFor(level.id);
    const shardsTotal = (level.objects ?? []).filter((o) => o.type === 'shard').length;
    const shardRow =
      shardsTotal > 0
        ? '◆'.repeat(best?.shards ?? 0) + '◇'.repeat(Math.max(0, shardsTotal - (best?.shards ?? 0)))
        : '';
    const statLine = best
      ? `${best.timeMs ? formatTime(best.timeMs) : '--'}  ${shardRow}`
      : unlocked
        ? `not played  ${shardRow}`
        : '';
    const stats = this.add
      .text(0, 18, statLine, { fontFamily: GAME.MONO, fontSize: '12px', color: '#b9e6ff' })
      .setOrigin(0.5);

    const badge = this.add
      .text(0, CARD_H / 2 - 16, unlocked ? (best ? 'CLEARED ✓' : 'PLAY') : 'LOCKED', {
        fontFamily: GAME.FONT,
        fontSize: '12px',
        fontStyle: 'bold',
        color: unlocked ? '#7ef2d0' : '#c98a8a',
      })
      .setOrigin(0.5);

    const container = this.add.container(x, y, [frame, number, name, stats, badge]);
    container.setSize(CARD_W, CARD_H);
    container.setInteractive({ useHandCursor: true });

    const cardIndex = this.cards.length;
    container.on('pointerover', () => this.select(cardIndex));
    container.on('pointerdown', () => {
      this.select(cardIndex);
      this.startSelected();
    });

    this.cards.push({ level, container, frame, locked: !unlocked });
  }

  private createSectorButton(y: number): void {
    const w = 460;
    const bg = this.add.rectangle(0, 0, w, 54, 0x2a0b26, 0.95).setStrokeStyle(2, 0xff4fa3, 0.9);
    const title = this.add
      .text(0, -9, '⚡ GENERATE GLITCH SECTOR  (G)', {
        fontFamily: GAME.FONT,
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#ff8cc6',
      })
      .setOrigin(0.5);
    this.sectorStatus = this.add
      .text(0, 13, '', { fontFamily: GAME.MONO, fontSize: '11px', color: '#f2c8e0' })
      .setOrigin(0.5);
    const button = this.add.container(GAME.WIDTH / 2, y + 27, [bg, title, this.sectorStatus]);
    button.setSize(w, 54).setInteractive({ useHandCursor: true });
    button.on('pointerdown', () => void this.generate());
    button.on('pointerover', () => bg.setFillStyle(0x45123d, 1));
    button.on('pointerout', () => bg.setFillStyle(0x2a0b26, 0.95));
    this.tweens.add({ targets: bg, alpha: 0.8, duration: 900, yoyo: true, repeat: -1 });
    this.refreshSectorStatus();
  }

  private refreshSectorStatus(): void {
    if (!this.sectorStatus?.active || this.generating) return;
    this.sectorStatus.setText(
      aiOnline()
        ? 'AI ONLINE: the model designs a new layout, validated before play'
        : 'AI OFFLINE: seeded procedural generator (same validation)',
    );
  }

  /** AI feature B. Never blocks for longer than AI_TIMEOUT_MS. */
  private async generate(): Promise<void> {
    if (this.generating) return;
    this.generating = true;
    sfx.play('select');
    this.sectorStatus.setText('generating + validating sector…');
    const seed = Math.floor(Math.random() * 100000);
    const { level, source } = await generateSector(seed);
    if (!this.scene.isActive()) return;
    registerLevel(level);
    this.sectorStatus.setText(`${source === 'ai' ? 'AI-designed' : 'offline'}: ${level.name}`);
    this.time.delayedCall(450, () => {
      gameState.startRun(level.id);
      this.scene.start(SCENES.GAME, { levelId: level.id });
    });
  }

  private select(index: number): void {
    if (this.cards.length === 0) return;
    const prev = this.selected;
    this.selected = (index + this.cards.length) % this.cards.length;
    if (prev !== this.selected) sfx.play('select');
    this.cards.forEach((card, i) => {
      const active = i === this.selected;
      card.frame.setStrokeStyle(active ? 3 : 2, active ? 0xffd166 : 0xffffff, active ? 0.95 : 0.2);
      card.frame.setFillStyle(active ? 0x1b2a44 : 0x101a2c, 0.94);
      card.container.setScale(active ? 1.04 : 1);
    });
  }

  private move(delta: number): void {
    this.select(this.selected + delta);
  }

  /** Jump between world rows, keeping roughly the same column. */
  private moveRow(delta: number): void {
    const current = this.cards[this.selected];
    if (!current) return;
    const world = current.level.world;
    const worldIds = [...new Set(this.cards.map((c) => c.level.world))];
    const targetWorld = worldIds[worldIds.indexOf(world) + delta];
    if (targetWorld === undefined) return;
    const column = this.cards.filter((c) => c.level.world === world).indexOf(current);
    const row = this.cards.filter((c) => c.level.world === targetWorld);
    const target = row[Math.min(column, row.length - 1)];
    this.select(this.cards.indexOf(target));
  }

  private startSelected(): void {
    const card = this.cards[this.selected];
    if (!card) return;

    if (card.locked) {
      this.cameras.main.shake(120, 0.004);
      return;
    }

    gameState.startRun(card.level.id);
    this.scene.start(SCENES.GAME, { levelId: card.level.id });
  }
}
