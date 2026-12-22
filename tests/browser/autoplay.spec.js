/* The demo page in a browser that keeps sound off until the visitor does something, as most do by default. */

import { test, expect } from '@playwright/test';

test.use({ launchOptions: { args: ['--autoplay-policy=document-user-activation-required'] } });

const isPlaying = page => page.evaluate(() => window.lyrebird.music.isPlaying);

test('the song waits for the first click anywhere and then starts', async ({ page }) => {
  await page.goto('/demo/index.html');
  await expect(page.locator('#start-hint')).toBeVisible();
  expect(await isPlaying(page)).toBe(false);
  await page.locator('.tagline').click();
  await expect.poll(() => isPlaying(page)).toBe(true);
  await expect(page.locator('#start-hint')).toBeHidden();
});

for (const [name, press] of [
  ['a slow click', button => button.click({ delay: 300 })],
  ['the space bar', button => button.press('Space', { delay: 300 })]
]) {
  test(`${name} on the play button as the first gesture starts the song and does not stop it again`, async ({
    page
  }) => {
    await page.goto('/demo/index.html');
    const button = page.locator('#play');
    await press(button);
    await expect.poll(() => isPlaying(page)).toBe(true);
    await page.waitForTimeout(500);
    expect(await isPlaying(page)).toBe(true);
    await expect(button).toHaveAccessibleName('Stop');
  });
}

test('a tap as the first gesture starts the song on a touch screen', async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 412, height: 800 } });
  const page = await context.newPage();
  await page.goto('/demo/index.html');
  expect(await isPlaying(page)).toBe(false);
  await page.locator('.tagline p').tap();
  await expect.poll(() => isPlaying(page)).toBe(true);
  await context.close();
});
