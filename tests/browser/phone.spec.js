/* The demo page on a phone: nothing sticks out sideways, and fingers can hit the controls. */

import { test, expect, devices } from '@playwright/test';

/** Apple and Google recommend at least about this much for touch, in CSS pixels. */
const MIN_TOUCH_HEIGHT = 40;

const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices['Pixel 7'];
test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });

test('the page fits a phone and its controls are big enough', async ({ page }) => {
  await page.goto('/demo/index.html');
  for (const width of [320, 412]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width} px`).toBe(width);
  }
  await page.getByRole('button', { name: 'Good song' }).click();
  for (const control of await page
    .locator('.hero button, .hero a, .hero select, .launch button, .settings button, .settings select')
    .all()) {
    const { height } = await control.boundingBox();
    expect(height, await control.textContent()).toBeGreaterThanOrEqual(MIN_TOUCH_HEIGHT);
  }
});

test('a tap stops and starts the music, and the button stays in reach while scrolling', async ({ page }) => {
  await page.goto('/demo/index.html');
  const play = page.locator('#play');
  await expect(play).toHaveAccessibleName('Stop');
  await page.locator('#arrangement').scrollIntoViewIfNeeded();
  await expect(play).toBeInViewport();
  await play.tap();
  await expect(play).toHaveAccessibleName('Play');
  await play.tap();
  await expect(play).toHaveAccessibleName('Stop');
});
