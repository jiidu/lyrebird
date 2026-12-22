/* The website in real time: tracks start, the clock moves, callbacks fire and nothing logs errors. */

import { test, expect } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

function collectErrors(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') {
      errors.push(message.text());
    }
  });
  return errors;
}

/** The built single-file page, opened straight from disk as a user would by double-clicking it. */
const BUILT_PAGE_FILE_URL = pathToFileURL(resolve('dist/lyrebird-demo.html')).href;

for (const url of ['/demo/index.html', BUILT_PAGE_FILE_URL]) {
  test(`${url}: the demo track plays at once, seeks, hands over and stops`, async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto(url);
    const cards = page.locator('.track');
    await expect(cards).toHaveCount(1);

    await cards.nth(0).getByRole('button').click();
    await expect(page.locator('#now-playing')).toContainText('Warehouse 303');
    await expect(cards.nth(0).getByRole('button')).toHaveText('Stop');
    await expect.poll(() => page.evaluate(() => window.lyrebird.music.getPosition()?.beat ?? -1)).toBeGreaterThan(0);
    const first = await page.evaluate(() => window.lyrebird.music.getPosition().beat);
    await page.waitForTimeout(1500);
    const second = await page.evaluate(() => window.lyrebird.music.getPosition().beat);
    expect(second).toBeGreaterThan(first + 1);

    // Seeking to the middle restarts the song on the bar nearest the slider.
    const lengthBeats = await page.evaluate(() => window.lyrebird.music.song.lengthBeats);
    await page.locator('#seek').evaluate(slider => {
      slider.value = '0.5';
      slider.dispatchEvent(new Event('input'));
      slider.dispatchEvent(new Event('change'));
    });
    await expect
      .poll(() => page.evaluate(() => window.lyrebird.music.getPosition()?.beat ?? 0))
      .toBeGreaterThan(lengthBeats * 0.5 - 4);

    // The playground takes over the play state at once, and the track's button resets.
    await page.click('#play');
    await expect(page.locator('#now-playing')).toContainText('Now playing:', { timeout: 15000 });
    await expect(cards.nth(0).getByRole('button')).toHaveText('Play');
    await page.click('#stop');
    await expect(page.locator('#now-playing')).toHaveText('Press play on any track.');
    expect(await page.evaluate(() => window.lyrebird.music.isPlaying)).toBe(false);
    expect(errors).toEqual([]);
  });
}

test('the playground composes, plays effects and notes without errors', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/demo/index.html');
  await page.selectOption('#genre', 'house');
  await page.selectOption('#era', 'ps1');
  await page.click('#play');
  await expect(page.locator('#now-playing')).toContainText('PS1 colour', { timeout: 15000 });
  await expect(page.locator('#beat span.on')).toHaveCount(1);

  await page.click('#sfx button >> text=coin');
  await page.click('#keyboard button >> nth=0');
  await page.evaluate(() => window.lyrebird.setIntensity(0.2, 0.5));

  await page.selectOption('#genre', 'techno');
  await page.click('#play');
  await expect(page.locator('#now-playing')).toContainText('Now playing: techno', { timeout: 15000 });
  await page.click('#stop');
  await expect(page.locator('#now-playing')).toHaveText('Press play on any track.');
  expect(errors).toEqual([]);
});

test('the bundled global build exposes the engine to classic scripts', async ({ page }) => {
  await page.goto('/demo/index.html');
  await page.addScriptTag({ url: '/dist/lyrebird.global.js' });
  const names = await page.evaluate(() => [
    typeof window.Lyrebird.Lyrebird,
    typeof window.Lyrebird.generateSong,
    Object.keys(window.Lyrebird.GENRES).length
  ]);
  expect(names).toEqual(['function', 'function', 10]);
});
