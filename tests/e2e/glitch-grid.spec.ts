import { expect, test, type Page } from '@playwright/test';

/**
 * Decodify: The Glitch Grid. Proves the new world and the AI features work
 * with **no AI gateway** (the way judges run it): zero console errors.
 */

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  return errors;
}

async function toLevelSelect(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => Boolean((window as any).__DECODIFY__?.isBooted));
  await page.waitForTimeout(600);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
}

const activeLevel = (page: Page) =>
  page.evaluate(() => {
    const game = (window as any).__DECODIFY__;
    return game.scene.isActive('Game')
      ? (game.scene.getScene('Game').levelDef?.id as string)
      : null;
  });

test('U unlocks the Glitch Grid and every new level boots', async ({ page }) => {
  const errors = collectErrors(page);
  await toLevelSelect(page);
  await page.keyboard.press('u');
  await page.waitForTimeout(400);

  const unlocked = await page.evaluate(
    () => JSON.parse(localStorage.getItem('decodify.save.v1') ?? '{}').unlocked as string[],
  );
  expect(unlocked).toEqual(expect.arrayContaining(['2-1', '2-2', '2-3']));

  for (const [digit, id] of [
    ['3', '2-1'],
    ['4', '2-2'],
    ['5', '2-3'],
  ]) {
    await page.keyboard.press(`Digit${digit}`);
    await expect.poll(() => activeLevel(page)).toBe(id);
    await page.keyboard.down('ArrowRight');
    await page.keyboard.press('Shift'); // Overclock dash
    await page.keyboard.press('Space');
    await page.waitForTimeout(500);
    await page.keyboard.up('ArrowRight');
    await page.keyboard.press('h'); // offline adaptive hint
    await page.waitForTimeout(300);
    await page.keyboard.press('Escape');
    await page.keyboard.press('q');
    await page.waitForTimeout(400);
  }
  expect(errors, errors.join('\n')).toEqual([]);
});

test('G generates a validated Glitch Sector offline and it is playable', async ({ page }) => {
  const errors = collectErrors(page);
  await toLevelSelect(page);
  await page.keyboard.press('g');
  await expect.poll(() => activeLevel(page), { timeout: 10_000 }).toMatch(/^sector-/);

  // Finish it by moving onto the uplink: proves the generated level has a
  // working goal and result flow.
  await page.evaluate(() => {
    const scene = (window as any).__DECODIFY__.scene.getScene('Game');
    scene.player.body.reset(scene.level.goal.x, scene.level.goal.y - 30);
  });
  await page.waitForFunction(() => (window as any).__DECODIFY__.scene.isActive('Result'));
  expect(errors, errors.join('\n')).toEqual([]);
});
