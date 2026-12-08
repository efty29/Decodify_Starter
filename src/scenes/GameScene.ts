import Phaser from 'phaser';
import { adaptiveHint, oracleLines, type OracleContext } from '@/ai/oracle';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { TUNING } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { ART } from '@/content/art';
import { createBackground } from '@/core/background';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { createPlayer } from '@/content/player';
import type { Coin } from '@/entities/Coin';
import type { DecoderPlayer } from '@/entities/DecoderPlayer';
import type { Enemy } from '@/entities/Enemy';
import type { FirewallGate } from '@/entities/grid/FirewallGate';
import { GlitchBug } from '@/entities/grid/GlitchBug';
import { Oracle } from '@/entities/grid/Oracle';
import type { Pickup, SaveNode } from '@/entities/grid/Pickups';
import type { MovingPlatform } from '@/entities/MovingPlatform';
import type { Npc } from '@/entities/Npc';
import type { Spring } from '@/entities/Spring';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState, rankFor } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { LevelManager } from '@/systems/LevelManager';
import { save } from '@/systems/SaveManager';
import { sfx } from '@/systems/Sfx';
import { TuningPanel } from '@/ui/TuningPanel';
import type { DeathCause, LevelDef, RunResult } from '@/types';

export interface WorldGroups {
  coins: Phaser.Physics.Arcade.Group;
  enemies: Phaser.Physics.Arcade.Group;
  npcs: Phaser.Physics.Arcade.StaticGroup;
  springs: Phaser.Physics.Arcade.StaticGroup;
  hazards: Phaser.Physics.Arcade.StaticGroup;
  platforms: Phaser.Physics.Arcade.Group;
  /* Decodify */
  bits: Phaser.Physics.Arcade.StaticGroup;
  gates: Phaser.Physics.Arcade.StaticGroup;
  pickups: Phaser.Physics.Arcade.Group;
  nodes: Phaser.Physics.Arcade.StaticGroup;
  flyers: Phaser.Physics.Arcade.Group;
}

interface GameSceneData {
  levelId?: string;
  /** True when restarting after a death (keeps timer, deaths, save node). */
  respawn?: boolean;
}

/** Deaths at which SYS-ORACLE volunteers an adaptive hint. */
const HINT_AT = new Set([3, 6, 10, 15]);

/**
 * The level scene: builds the world, owns the player, and resolves every
 * interaction (collect, stomp, hurt, bounce, finish).
 *
 * Decodify adds: bit-flip blocks, firewall gates + cipher keys, data shards,
 * save nodes, overclock orbs, flying enemies, a level timer, death causes,
 * adaptive hints and the AI-voiced Oracle.
 */
export class GameScene extends Phaser.Scene {
  groups!: WorldGroups;
  level!: LevelManager;
  player!: DecoderPlayer;
  levelDef!: LevelDef;
  shardsTotal = 0;

  private finished = false;
  private dying = false;
  private tuning?: TuningPanel;
  private wasOnGround = true;
  private lastFlipSfx = 0;
  private lastGateToast = -9999;
  private hintBusy = false;
  /** Last-seen platform positions, so we can compute their per-frame motion. */
  private platformPrev = new Map<MovingPlatform, { x: number; y: number }>();

  constructor() {
    super(SCENES.GAME);
  }

  create(data: GameSceneData): void {
    const levelId = data.levelId ?? gameState.currentLevelId;
    const def = getLevel(levelId);
    if (!def) {
      this.scene.start(SCENES.LEVEL_SELECT);
      return;
    }

    this.levelDef = def;
    this.finished = false;
    this.dying = false;
    this.hintBusy = false;
    this.platformPrev.clear();
    const respawn = Boolean(data.respawn) && gameState.currentLevelId === def.id;
    if (respawn) gameState.respawn();
    else gameState.startLevel(def.id);
    input.clearTransient();

    this.physics.world.gravity.y = TUNING.gravity;

    const theme = resolveTheme(def.theme);
    createBackground(this, theme, (def.map[0]?.length ?? 0) * GAME.TILE_SIZE);

    this.groups = {
      coins: this.physics.add.group({ allowGravity: false }),
      enemies: this.physics.add.group(),
      npcs: this.physics.add.staticGroup(),
      springs: this.physics.add.staticGroup(),
      hazards: this.physics.add.staticGroup(),
      platforms: this.physics.add.group({ allowGravity: false }),
      bits: this.physics.add.staticGroup(),
      gates: this.physics.add.staticGroup(),
      pickups: this.physics.add.group({ allowGravity: false }),
      nodes: this.physics.add.staticGroup(),
      flyers: this.physics.add.group({ allowGravity: false }),
    };

    this.shardsTotal = (def.objects ?? []).filter((o) => o.type === 'shard').length;

    this.level = new LevelManager(this, def);
    this.level.build();

    const cp = gameState.checkpoint;
    const spawn =
      respawn && cp && cp.levelId === def.id
        ? { x: cp.x, y: cp.y }
        : this.level.tileToWorld(def.playerStart.x, def.playerStart.y);
    this.player = createPlayer(this, spawn.x, spawn.y);

    this.setupCamera();
    this.setupCollisions();

    // HUD is a parallel scene so it never scrolls or fades with the camera.
    this.scene.launch(SCENES.HUD, { levelId: def.id });
    this.scene.bringToTop(SCENES.HUD);

    bus.emit('level:started', {
      levelId: def.id,
      name: def.name,
      hint: respawn ? undefined : def.hint,
      lives: gameState.lives,
      coins: gameState.coins,
      score: gameState.score,
    });
    bus.emit('shards:changed', { shards: gameState.shards, total: this.shardsTotal });
    bus.emit('keys:changed', { keys: gameState.keys });

    this.bindKeys();
    const offHint = bus.on('hint:request', () => this.requestHint(true));
    this.events.once('shutdown', offHint);
    this.wakeOracles();
    if (respawn && HINT_AT.has(gameState.deaths)) this.requestHint(false);

    this.events.once('shutdown', () => {
      this.scene.stop(SCENES.HUD);
      this.tuning?.destroy();
      this.tuning = undefined;
    });
  }

  override update(time: number, delta: number): void {
    if (!this.level || !this.player) return;

    // Live-tunable gravity.
    this.physics.world.gravity.y = TUNING.gravity;

    if (this.finished || this.dying) return;

    gameState.levelTimeMs += delta;
    this.player.update(time, delta);
    this.carryRiders();
    this.landingJuice();

    if (this.player.y > this.level.heightPx + 120) this.killPlayer('fall');
  }

  /* ------------------------------------------------------------- setup */

  private setupCamera(): void {
    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.level.widthPx, Math.max(this.level.heightPx, GAME.HEIGHT));
    cam.startFollow(this.player, true, 0.14, 0.14);
    cam.setDeadzone(150, 90);
    cam.fadeIn(220, 0, 0, 0);
  }

  private setupCollisions(): void {
    const g = this.groups;
    this.physics.add.collider(this.player, this.level.solids);
    this.physics.add.collider(this.player, this.level.oneways);
    this.physics.add.collider(this.player, g.platforms);
    this.physics.add.collider(this.player, g.bits);
    this.physics.add.collider(this.player, g.gates, (_p, gate) => {
      this.tryOpenGate(gate as FirewallGate);
    });

    for (const solid of [this.level.solids, this.level.oneways, g.platforms, g.bits, g.gates]) {
      this.physics.add.collider(g.enemies, solid);
    }
    this.physics.add.collider(g.enemies, g.enemies);

    this.physics.add.overlap(this.player, g.coins, (_p, object) => {
      this.handleCoin(object as Coin);
    });

    this.physics.add.overlap(this.player, g.enemies, (_p, object) => {
      this.handleEnemy(object as Enemy);
    });
    this.physics.add.overlap(this.player, g.flyers, (_p, object) => {
      this.handleEnemy(object as Enemy);
    });

    this.physics.add.overlap(this.player, g.hazards, () => {
      this.killPlayer('spike');
    });

    this.physics.add.overlap(this.player, g.springs, (_p, object) => {
      this.handleSpring(object as Spring);
    });

    this.physics.add.overlap(this.player, g.npcs, (_p, object) => {
      const npc = object as Npc;
      if (npc.talk(this.time.now) && npc instanceof Oracle) sfx.play('oracle');
    });

    this.physics.add.overlap(this.player, g.pickups, (_p, object) => {
      this.handlePickup(object as Pickup);
    });

    this.physics.add.overlap(this.player, g.nodes, (_p, object) => {
      this.handleNode(object as SaveNode);
    });

    if (this.level.goal) {
      this.physics.add.overlap(this.player, this.level.goal, () => {
        this.completeLevel();
      });
    }
  }

  private bindKeys(): void {
    this.input.keyboard?.on('keydown-ESC', () => this.pauseGame());
    this.input.keyboard?.on('keydown-P', () => this.pauseGame());
    this.input.keyboard?.on('keydown-R', () => {
      if (!this.finished) this.scene.restart({ levelId: this.levelDef.id });
    });
    this.input.keyboard?.on('keydown-BACKTICK', () => {
      if (!this.tuning) this.tuning = new TuningPanel(this);
      this.tuning.toggle();
    });
    // Decodify extras.
    this.input.keyboard?.on('keydown-M', () => {
      const muted = sfx.toggleMute();
      bus.emit('toast', { text: muted ? 'Sound OFF (M)' : 'Sound ON (M)' });
    });
    this.input.keyboard?.on('keydown-H', () => this.requestHint(true));
  }

  /* ------------------------------------------------------- AI features */

  private oracleContext(): OracleContext {
    return {
      levelName: this.levelDef.name,
      lore: this.levelDef.lore,
      deaths: gameState.deaths,
      causes: { ...gameState.causes },
      timeMs: gameState.levelTimeMs,
      shards: gameState.shards,
      shardsTotal: this.shardsTotal,
      tips: this.levelDef.tips,
    };
  }

  /**
   * Feature A: give every SYS-ORACLE fresh lines. JSON lines are shown until
   * (and unless) the model answers; the request never blocks the game.
   */
  private wakeOracles(): void {
    const oracles = this.groups.npcs.getChildren().filter((n) => n instanceof Oracle) as Oracle[];
    if (oracles.length === 0) return;
    void oracleLines(this.oracleContext()).then(({ lines, source }) => {
      for (const oracle of oracles) if (oracle.active) oracle.setLines(lines);
      bus.emit('oracle:say', { text: '', source });
    });
  }

  /** Feature C: adaptive hint (H key, or automatically after repeated deaths). */
  private requestHint(manual: boolean): void {
    if (this.hintBusy) return;
    this.hintBusy = true;
    if (manual) bus.emit('toast', { text: 'SYS-ORACLE is thinking…' });
    void adaptiveHint(this.oracleContext()).then(({ text, source }) => {
      this.hintBusy = false;
      if (!this.sys.isActive() && !this.sys.isPaused()) return;
      sfx.play('oracle');
      bus.emit('oracle:say', { text, source });
    });
  }

  /* ------------------------------------------------------- interaction */

  private handleCoin(coin: Coin): void {
    if (!coin.collect()) return;
    gameState.addCoin();
    sfx.play('coin');
    this.burst(coin.x, coin.y, 0xffd166, 6);
  }

  private handlePickup(pickup: Pickup): void {
    if (pickup.kind === 'orb') {
      if (this.player.dashReady || !pickup.collect()) return;
      this.player.refillDash();
      sfx.play('orb');
      this.burst(pickup.x, pickup.y, 0xffd166, 10);
      return;
    }
    if (!pickup.collect()) return;
    gameState.taken.add(pickup.pickupId);

    if (pickup.kind === 'key') {
      gameState.keys += 1;
      bus.emit('keys:changed', { keys: gameState.keys });
      bus.emit('toast', { text: 'Cipher Key acquired. Walk into a Firewall to decrypt it.' });
      sfx.play('key');
      this.burst(pickup.x, pickup.y, 0xffd166, 12);
    } else {
      gameState.shards += 1;
      gameState.addScore(250);
      bus.emit('shards:changed', { shards: gameState.shards, total: this.shardsTotal });
      sfx.play('shard');
      this.burst(pickup.x, pickup.y, 0x2de2e6, 16);
      this.popText(
        pickup.x,
        pickup.y - 10,
        `SHARD ${gameState.shards}/${this.shardsTotal}`,
        '#9ffcff',
      );
    }
  }

  private tryOpenGate(gate: FirewallGate): void {
    if (gate.open) return;
    if (gameState.keys <= 0) {
      if (this.time.now - this.lastGateToast > 2500) {
        this.lastGateToast = this.time.now;
        bus.emit('toast', { text: 'Firewall locked: find a Cipher Key (gold).' });
      }
      return;
    }
    gameState.keys -= 1;
    bus.emit('keys:changed', { keys: gameState.keys });
    gate.unlock();
    sfx.play('gate');
    this.cameras.main.shake(140, 0.004);
    this.burst(gate.x, gate.y, 0xff3b5c, 18);
    this.popText(gate.x, gate.y - 40, 'DECRYPTED', '#ffd166');
  }

  private handleNode(node: SaveNode): void {
    if (!node.activate()) return;
    const openedGates = (this.groups.gates.getChildren() as FirewallGate[])
      .filter((gate) => gate.open)
      .map((gate) => gate.gateId);
    gameState.checkpoint = {
      levelId: this.levelDef.id,
      x: node.x,
      y: node.y - GAME.TILE_SIZE / 2,
      openedGates,
      keys: gameState.keys,
      taken: [...gameState.taken],
    };
    // Turn off every other node in the level.
    for (const other of this.groups.nodes.getChildren() as SaveNode[]) {
      if (other !== node && other.active2) {
        other.active2 = false;
        other.setTexture(ART.nodeOff);
      }
    }
    sfx.play('checkpoint');
    this.burst(node.x, node.y - 40, 0x7ef2d0, 14);
    bus.emit('toast', { text: 'Save Node online. You will respawn here.' });
    bus.emit('checkpoint:reached', { x: node.x, y: node.y });
  }

  private handleEnemy(enemy: Enemy): void {
    if (!enemy.alive) return;

    const player = this.player;
    const time = this.time.now;

    // Overclock dash deletes Glitch Bugs.
    if (enemy instanceof GlitchBug && player.isDashing(time)) {
      this.defeat(enemy);
      return;
    }

    const stomping = player.body.velocity.y > 40 && player.body.bottom <= enemy.body.top + 18;
    if (stomping) {
      this.defeat(enemy);
      player.bounce();
      return;
    }

    if (!player.hurt(enemy.x, time)) return;
    sfx.play('hurt');
    gameState.recordDeath('enemy');
    this.burst(player.x, player.y, 0xff6b6b, 5);
    this.cameras.main.shake(100, 0.006);
    if (!gameState.loseLife()) this.gameOver();
  }

  private defeat(enemy: Enemy): void {
    enemy.kill();
    gameState.addScore(enemy.points);
    sfx.play('stomp');
    this.burst(enemy.x, enemy.y, enemy instanceof GlitchBug ? 0xff4fa3 : 0x9a6cff, 10);
    this.popText(enemy.x, enemy.y - 16, `+${enemy.points}`, '#ffffff');
    this.cameras.main.shake(70, 0.0035);
    this.hitstop(45);
  }

  private handleSpring(spring: Spring): void {
    const player = this.player;
    // Only launch when not already travelling upward: avoids re-triggering.
    if (player.body.velocity.y < -50 || !spring.canTrigger()) return;
    spring.trigger();
    player.springBounce();
    player.refillDash();
    sfx.play('spring');
    this.burst(spring.x, spring.y - 8, 0xff8ba5, 6);
  }

  /** Called by BitBlock when it flips, for a little visual/audio feedback. */
  onBitFlip(x: number, y: number, on: boolean): void {
    const cam = this.cameras.main;
    if (!cam.worldView.contains(x, y)) return;
    if (on) this.burst(x, y - 8, 0x2de2e6, 3);
    if (this.time.now - this.lastFlipSfx > 120) {
      this.lastFlipSfx = this.time.now;
      sfx.play('flip');
    }
  }

  /* ------------------------------------------------------------- state */

  private killPlayer(cause: DeathCause): void {
    if (this.dying || this.finished) return;
    this.dying = true;

    this.player.kill();
    sfx.play('die');
    gameState.recordDeath(cause);
    const alive = gameState.loseLife();
    this.cameras.main.shake(140, 0.009);

    this.time.delayedCall(780, () => {
      if (alive) this.scene.restart({ levelId: this.levelDef.id, respawn: true });
      else this.gameOver();
    });
  }

  private gameOver(): void {
    if (this.finished) return;
    this.time.delayedCall(120, () => this.finishRun('gameover'));
  }

  private completeLevel(): void {
    if (this.finished || this.dying) return;
    this.finished = true;

    this.player.body.setVelocity(0, 0);
    this.player.body.enable = false;
    sfx.play('win');

    save.recordBest(this.levelDef.id, {
      coins: gameState.levelCoins,
      score: gameState.score,
      timeMs: Math.round(gameState.levelTimeMs),
      shards: gameState.shards,
    });

    const next = nextLevel(this.levelDef.id);
    if (next) save.unlock(next.id);

    bus.emit('level:complete', {
      levelId: this.levelDef.id,
      coins: gameState.levelCoins,
      score: gameState.score,
      lives: gameState.lives,
    });

    this.burst(this.player.x, this.player.y - 24, 0x7ef2d0, 24);
    this.cameras.main.flash(180, 255, 255, 255);

    this.time.delayedCall(650, () => this.finishRun('complete'));
  }

  private finishRun(outcome: RunResult['outcome']): void {
    if (this.finished && outcome === 'gameover') return;
    this.finished = true;

    const result: RunResult = {
      outcome,
      levelId: this.levelDef.id,
      coins: gameState.coins,
      score: gameState.score,
      lives: outcome === 'gameover' ? 0 : gameState.lives,
      timeMs: gameState.levelTimeMs,
      deaths: gameState.deaths,
      shards: gameState.shards,
      shardsTotal: this.shardsTotal,
      rank:
        outcome === 'complete'
          ? rankFor({
              timeMs: gameState.levelTimeMs,
              parTime: this.levelDef.parTime,
              deaths: gameState.deaths,
              shards: gameState.shards,
              shardsTotal: this.shardsTotal,
            })
          : undefined,
    };

    this.scene.stop(SCENES.HUD);
    this.scene.start(SCENES.RESULT, result);
  }

  private pauseGame(): void {
    if (this.finished || this.dying) return;
    this.scene.pause();
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelDef.id });
  }

  /* -------------------------------------------------------- platform ride */

  /**
   * Carry whoever stands on a moving platform by its per-frame motion.
   *
   * We cannot use `platform.body.deltaX()` here: Arcade resets its delta after
   * the physics step, so by the time the scene's `update` runs it is always 0.
   * Instead we remember where each platform was last frame and move the rider
   * by the difference.
   */
  private carryRiders(): void {
    const body = this.player.body;
    const seen = new Set<MovingPlatform>();

    for (const child of this.groups.platforms.getChildren()) {
      const platform = child as MovingPlatform;
      const platformBody = platform.body;
      if (!platformBody || !platformBody.enable) continue;

      seen.add(platform);
      const prev = this.platformPrev.get(platform);
      const dx = prev ? platform.x - prev.x : 0;
      const dy = prev ? platform.y - prev.y : 0;
      this.platformPrev.set(platform, { x: platform.x, y: platform.y });
      if (dx === 0 && dy === 0) continue;

      if (!body.blocked.down) continue;
      if (Math.abs(body.bottom - platformBody.top) > 8) continue;
      if (body.right <= platformBody.left || body.left >= platformBody.right) continue;

      this.player.x += dx;
      this.player.y += dy;
    }

    for (const platform of this.platformPrev.keys()) {
      if (!seen.has(platform)) this.platformPrev.delete(platform);
    }
  }

  /* ------------------------------------------------------------ effects */

  /** Dust + squash when Dex lands. */
  private landingJuice(): void {
    const onGround = this.player.body.blocked.down;
    if (onGround && !this.wasOnGround) {
      const p = this.player;
      this.burst(p.x, p.body.bottom - 2, 0xcfd8e6, 4, true);
      this.tweens.add({ targets: p, scaleY: 0.82, scaleX: 1.12, duration: 60, yoyo: true });
    }
    this.wasOnGround = onGround;
  }

  /** Freeze physics for a few ms: makes hits feel heavy. */
  private hitstop(ms: number): void {
    this.physics.world.pause();
    this.time.delayedCall(ms, () => this.physics.world.resume());
  }

  private popText(x: number, y: number, text: string, color: string): void {
    const t = this.add
      .text(x, y, text, {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        fontStyle: 'bold',
        color,
        stroke: '#0b1220',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.effects + 1);
    this.tweens.add({
      targets: t,
      y: y - 30,
      alpha: 0,
      duration: 800,
      ease: 'Cubic.easeOut',
      onComplete: () => t.destroy(),
    });
  }

  private burst(x: number, y: number, tint: number, quantity: number, dust = false): void {
    const emitter = this.add.particles(x, y, dust ? ART.spark : TEX.particle, {
      speed: dust ? { min: 20, max: 70 } : { min: 60, max: 190 },
      angle: dust ? { min: 180, max: 360 } : { min: 200, max: 340 },
      lifespan: dust ? 260 : 420,
      gravityY: dust ? 0 : 520,
      scale: { start: dust ? 1 : 0.9, end: 0 },
      alpha: { start: 1, end: 0 },
      tint,
      emitting: false,
    });
    emitter.setDepth(DEPTH.effects);
    emitter.explode(quantity);
    this.time.delayedCall(700, () => emitter.destroy());
  }
}
