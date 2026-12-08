import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import type { Theme } from '@/types';

/**
 * Cheap parallax backdrop: three layers of shapes at different scroll factors.
 * No textures, no assets. Swap in tile sprites if you want a richer look.
 */
export function createBackground(scene: Phaser.Scene, theme: Theme, widthPx: number): void {
  scene.cameras.main.setBackgroundColor(theme.sky);
  if (theme.digital) {
    createDigitalBackground(scene, theme, widthPx);
    return;
  }

  // Sun / moon, pinned to the camera.
  const sun = scene.add
    .graphics()
    .setScrollFactor(0)
    .setDepth(DEPTH.hills - 1);
  sun.fillStyle(0xffffff, 0.18);
  sun.fillCircle(GAME.WIDTH - 150, 110, 80);
  sun.fillStyle(0xffffff, 0.3);
  sun.fillCircle(GAME.WIDTH - 150, 110, 52);

  const farWidth = widthPx * 0.25 + GAME.WIDTH;
  const far = scene.add.graphics().setScrollFactor(0.25).setDepth(DEPTH.hills);
  far.fillStyle(theme.hillFar, 1);
  for (let x = -80; x < farWidth + 200; x += 180) {
    far.fillEllipse(x, GAME.HEIGHT - 6, 340, 220);
  }

  const nearWidth = widthPx * 0.45 + GAME.WIDTH;
  const near = scene.add
    .graphics()
    .setScrollFactor(0.45)
    .setDepth(DEPTH.hills + 1);
  near.fillStyle(theme.hillNear, 1);
  for (let x = 40; x < nearWidth + 200; x += 240) {
    near.fillEllipse(x, GAME.HEIGHT + 18, 420, 210);
  }

  const cloudWidth = widthPx * 0.1 + GAME.WIDTH;
  const clouds = scene.add.graphics().setScrollFactor(0.1).setDepth(DEPTH.clouds);
  clouds.fillStyle(theme.cloud, 0.75);
  let seed = 3;
  for (let x = 0; x < cloudWidth + 300; x += 260) {
    const y = 70 + ((seed = (seed * 7 + 5) % 11) / 11) * 110;
    clouds.fillEllipse(x, y, 150, 34);
    clouds.fillEllipse(x + 50, y - 12, 100, 30);
  }
}

/**
 * Decodify: the Glitch Grid backdrop. A perspective-free neon grid, distant
 * server towers, and slow "data rain" columns. Still only Graphics objects.
 */
function createDigitalBackground(scene: Phaser.Scene, theme: Theme, widthPx: number): void {
  const grid = scene.add
    .graphics()
    .setScrollFactor(0.15)
    .setDepth(DEPTH.hills - 2);
  const gridW = widthPx * 0.15 + GAME.WIDTH + 64;
  grid.lineStyle(1, theme.accent, 0.08);
  for (let x = 0; x < gridW; x += 48) grid.lineBetween(x, 0, x, GAME.HEIGHT * 2);
  for (let y = 0; y < GAME.HEIGHT * 2; y += 48) grid.lineBetween(0, y, gridW, y);

  // Server towers (far) with blinking windows.
  const farW = widthPx * 0.25 + GAME.WIDTH;
  const towers = scene.add.graphics().setScrollFactor(0.25, 0.1).setDepth(DEPTH.hills);
  let seed = 5;
  const rand = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  for (let x = -40; x < farW + 120; x += 70 + rand() * 60) {
    const h = 120 + rand() * 220;
    const w = 40 + rand() * 40;
    towers.fillStyle(theme.hillFar, 0.75);
    towers.fillRect(x, GAME.HEIGHT - h, w, h + 400);
    towers.fillStyle(theme.accent, 0.35);
    for (let wy = GAME.HEIGHT - h + 10; wy < GAME.HEIGHT; wy += 14) {
      for (let wx = x + 6; wx < x + w - 6; wx += 10) {
        if (rand() > 0.55) towers.fillRect(wx, wy, 4, 3);
      }
    }
  }

  const nearW = widthPx * 0.45 + GAME.WIDTH;
  const near = scene.add
    .graphics()
    .setScrollFactor(0.45, 0.2)
    .setDepth(DEPTH.hills + 1);
  // Kept dim and low so it never reads as a platform.
  near.fillStyle(theme.hillNear, 0.32);
  for (let x = 0; x < nearW + 200; x += 110 + rand() * 80) {
    const h = 40 + rand() * 60;
    near.fillRect(x, GAME.HEIGHT - h + 60, 60 + rand() * 50, h + 400);
  }

  // Data rain: a few falling glyph columns, pinned to the camera.
  const glyphs = ['0', '1', '{', '}', '<', '>', '#', '/'];
  for (let i = 0; i < 14; i++) {
    const col = scene.add
      .text(
        (i / 14) * GAME.WIDTH + rand() * 40,
        -40 - rand() * 300,
        Array.from({ length: 6 }, () => glyphs[Math.floor(rand() * glyphs.length)]).join('\n'),
        {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          color: '#' + theme.accent.toString(16).padStart(6, '0'),
        },
      )
      .setAlpha(0.12 + rand() * 0.12)
      .setScrollFactor(0)
      .setDepth(DEPTH.clouds);
    scene.tweens.add({
      targets: col,
      y: GAME.HEIGHT + 40,
      duration: 6000 + rand() * 6000,
      repeat: -1,
      delay: rand() * 3000,
    });
  }
}
