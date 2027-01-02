/* The website in real time: tracks start, the clock moves, callbacks fire and nothing logs errors. */

import { GENRES } from '../../src/genres/index.js';
import { ALGORITHMS, byLikes } from '../../demo/algorithms.js';
import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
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

/** Drags the seek slider to a share of the song. */
function seekTo(page, share) {
  return page.locator('#seek').evaluate((slider, value) => {
    slider.value = String(value);
    slider.dispatchEvent(new Event('input'));
    slider.dispatchEvent(new Event('change'));
  }, share);
}

/** The built single-file page, opened straight from disk as a user would by double-clicking it. */
const BUILT_PAGE_FILE_URL = pathToFileURL(resolve('dist/lyrebird-demo.html')).href;

for (const url of ['/demo/index.html', BUILT_PAGE_FILE_URL]) {
  test(`${url}: the algorithm plays at once, seeks and stops`, async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto(`${url}?song=lyre-1.6.1`);
    const logoWidth = () => page.getByAltText('Lyrebird').evaluate(image => image.naturalWidth);
    await expect.poll(logoWidth, 'the logo loads').toBeGreaterThan(0);
    const iconWidth = await page.evaluate(async () => {
      const icon = new Image();
      icon.src = document.querySelector('link[rel="icon"]').href;
      await icon.decode();
      return icon.naturalWidth;
    });
    expect(iconWidth, 'the icon loads').toBeGreaterThan(0);
    await expect(page.locator('#version')).toHaveText(/^\d+\.\d+\.\d+$/);
    await expect(page.getByRole('combobox', { name: 'Genre' })).toHaveValue('lyre-1');
    const playButton = page.locator('#play');

    // The song starts by itself when the browser lets it.
    await expect(page.locator('#now-playing')).toContainText('Now playing');
    await expect(page.locator('#start-hint')).toBeHidden();
    await expect(playButton).toHaveAccessibleName('Stop');
    await expect(playButton.locator('.stop-icon')).toBeVisible();
    await expect(playButton.locator('.play-icon')).toBeHidden();
    await expect.poll(() => page.evaluate(() => window.lyrebird.music.getPosition()?.beat ?? -1)).toBeGreaterThan(0);
    // The spectrum, the notes and the tracks all move with the music.
    for (const view of ['#spectrum', '#notes', '#arrangement']) {
      const picture = () => page.locator(view).evaluate(canvas => canvas.toDataURL());
      const drawn = await picture();
      await expect.poll(picture).not.toBe(drawn);
    }
    await expect(page.locator('#audio-load')).toHaveText(/^\d+ % of one core$/, { timeout: 20000 });
    await expect(page.locator('#fps')).toHaveText(/^[1-9]\d*$/);
    await expect(page.locator('#main-thread')).toHaveText(/^\d+\.\d %$/);
    const first = await page.evaluate(() => window.lyrebird.music.getPosition().beat);
    await page.waitForTimeout(1500);
    const second = await page.evaluate(() => window.lyrebird.music.getPosition().beat);
    expect(second).toBeGreaterThan(first + 1);

    // Seeking to the last bar brings the next round, with a new melody.
    const melody = () =>
      page.evaluate(() =>
        window.lyrebird.music.song.events
          .filter(event => event.channel === 'rumble')
          .map(event => event.midi)
          .join()
      );
    const firstMelody = await melody();
    await expect(page.locator('#now-playing')).toContainText('round 1');
    await seekTo(page, 0.98);
    await expect(page.locator('#now-playing')).toContainText('round 2');
    expect(await melody()).not.toBe(firstMelody);

    // Seeking to the middle restarts the song on the bar nearest the slider.
    const lengthBeats = await page.evaluate(() => window.lyrebird.music.song.lengthBeats);
    await seekTo(page, 0.5);
    await expect
      .poll(() => page.evaluate(() => window.lyrebird.music.getPosition()?.beat ?? 0))
      .toBeGreaterThan(lengthBeats * 0.5 - 4);

    await playButton.click();
    await expect(playButton).toHaveAccessibleName('Play');
    await expect(playButton.locator('.play-icon')).toBeVisible();
    await expect(playButton.locator('.stop-icon')).toBeHidden();
    await expect(page.locator('#now-playing')).toHaveText('Press play.');
    expect(await page.evaluate(() => window.lyrebird.music.isPlaying)).toBe(false);
    expect(errors).toEqual([]);
  });
}

test('the rally road stays gravel in front of the camera through every bend', async ({ page }) => {
  await page.goto('/demo/index.html');
  const covered = await page.evaluate(async () => {
    const { createView } = await import('/demo/stage/projection.js');
    const { drawGround, drawRoad, roadX, roadY, roadYaw } = await import('/demo/stage/landscape.js');
    const canvas = Object.assign(document.createElement('canvas'), { width: 427, height: 240 });
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const places = [];
    for (let z = 0; z < 1500; z += 5) {
      const camera = { x: roadX(z), y: roadY(z) + 2.3, z, yaw: roadYaw(z + 7.6) };
      const view = createView(canvas.width, canvas.height, camera);
      drawGround(context, view);
      drawRoad(context, view, z, () => {});
      for (const distance of [5, 8, 12]) {
        const [x, y] = view.project([roadX(z + distance), roadY(z + distance), z + distance]);
        const [red, green] = context.getImageData(x, y, 1, 1).data;
        // Gravel is clearly redder than it is green; grass is not.
        if (red - green < 15) {
          places.push(`${z}+${distance}`);
        }
      }
    }
    return places;
  });
  expect(covered).toEqual([]);
});

test('the rally car stays whole and keeps its wheels through every bend and over every crest', async ({ page }) => {
  await page.goto('/demo/index.html');
  const broken = await page.evaluate(async () => {
    const { createView } = await import('/demo/stage/projection.js');
    const { drawCar } = await import('/demo/stage/car.js');
    const { cameraAt, carPoseAt } = await import('/demo/stage/scenes/rally.js');
    const canvas = Object.assign(document.createElement('canvas'), { width: 427, height: 240 });
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const places = [];
    for (let z = 0; z < 1500; z += 5) {
      context.clearRect(0, 0, canvas.width, canvas.height);
      drawCar(context, createView(canvas.width, canvas.height, cameraAt(z, 0)), carPoseAt(z, 0), 0);
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      // For every row of pixels, the number of separate painted stretches.
      const stretches = [];
      for (let y = 0; y < canvas.height; y++) {
        let count = 0;
        for (let x = 1; x < canvas.width; x++) {
          const isPainted = data[(y * canvas.width + x) * 4 + 3] > 127;
          const wasPainted = data[(y * canvas.width + x - 1) * 4 + 3] > 127;
          count += isPainted && !wasPainted ? 1 : 0;
        }
        if (count > 0) {
          stretches.push(count);
        }
      }
      // The body is one piece without holes, and under it there is a wheel on each side.
      const wheelsFrom = stretches.findIndex(count => count !== 1);
      const wheelRows = stretches.slice(wheelsFrom);
      const isWhole = wheelsFrom > 35 && wheelRows.length >= 3 && wheelRows.slice(0, 3).every(count => count === 2);
      if (!isWhole) {
        places.push(`${z}: ${stretches.join('')}`);
      }
    }
    return places;
  });
  expect(broken).toEqual([]);
});

test('the backdrop is drawn and keeps moving, but stands still for reduced motion', async ({ page }) => {
  const snapshot = () => page.locator('#stage').evaluate(canvas => canvas.toDataURL());
  await page.goto('/demo/index.html');
  const first = await snapshot();
  await expect.poll(snapshot).not.toBe(first);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  const still = await snapshot();
  await page.waitForTimeout(300);
  expect(await snapshot()).toBe(still);
});

test('every visualizer draws its own moving picture, and full view hides the player', async ({ page }) => {
  const errors = collectErrors(page);
  const snapshot = () => page.locator('#stage').evaluate(canvas => canvas.toDataURL());
  await page.goto('/demo/index.html');
  const menu = page.getByRole('combobox', { name: 'Visualizer' });
  await expect(menu).toHaveValue('random');
  const names = await menu.locator('option').allTextContents();
  expect(names).toHaveLength(10);
  for (const name of names) {
    await menu.selectOption(name);
    const drawn = await snapshot();
    await expect.poll(snapshot).not.toBe(drawn);
    // Settings left on the shared canvas would tear the next visualizer's polygons apart.
    const settings = await page.locator('#stage').evaluate(canvas => {
      const { lineWidth, lineCap, lineJoin, globalAlpha } = canvas.getContext('2d');
      return { lineWidth, lineCap, lineJoin, globalAlpha };
    });
    expect(settings).toEqual({ lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', globalAlpha: 1 });
  }

  const fullView = page.getByRole('button', { name: 'Full view' });
  await fullView.click();
  await expect(page.locator('.player')).toBeHidden();
  await fullView.click();
  await expect(page.locator('.player')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the bundled global build exposes the engine to classic scripts', async ({ page }) => {
  await page.goto('/demo/index.html');
  await page.addScriptTag({ url: '/dist/lyrebird.global.js' });
  const names = await page.evaluate(() => [
    typeof window.Lyrebird.Lyrebird,
    typeof window.Lyrebird.generateSong,
    Object.keys(window.Lyrebird.GENRES).join()
  ]);
  expect(names).toEqual(['function', 'function', Object.keys(GENRES).join()]);
});

for (const url of ['/demo/index.html', BUILT_PAGE_FILE_URL]) {
  test(`${url}: the patch notes tell what is coming next and what is new`, async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto(url);
    const version = await page.locator('#version').textContent();
    const dialog = page.getByRole('dialog', { name: 'Patch notes' });
    await expect(dialog).toBeHidden();
    await page.getByRole('button', { name: 'Patch notes' }).click();
    const sections = dialog.locator('section');
    await expect(sections.nth(0)).toContainText('Coming next');
    await expect(sections.nth(0)).toContainText('more algorithms');
    await expect(sections.nth(1).getByRole('heading')).toHaveText(version);
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toBeHidden();
    expect(errors).toEqual([]);
  });
}

test('the info window of the built page tells the size of the engine and its technology', async ({ page }) => {
  await page.goto(BUILT_PAGE_FILE_URL);
  await page.getByRole('button', { name: 'Info' }).click();
  const dialog = page.getByRole('dialog', { name: 'Info' });
  await expect(dialog.locator('#engine-size')).toHaveText(/^\d+ KB, \d+ KB compressed \(gzip\)$/);
  await expect(dialog).toContainText('Web Audio API');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
});

test('the front page of the development server opens the demo page and keeps the song code', async ({ page }) => {
  await page.goto('/?song=lyre-2.7.1');
  await expect(page).toHaveURL(/\/demo\/index\.html$/);
  await expect(page.getByRole('textbox', { name: 'Song code' })).toHaveValue('lyre-2.7.1');
});

test('the page links to its source code', async ({ page }) => {
  await page.goto('/demo/index.html');
  const link = page.getByRole('link', { name: 'GitHub' });
  await expect(link).toHaveAttribute('href', 'https://github.com/jiidu/lyrebird');
});

test('the page links to the games of the same author', async ({ page }) => {
  await page.goto('/demo/index.html');
  const link = page.getByRole('link', { name: 'Games by me' });
  await expect(link).toHaveAttribute('href', 'https://jiidu.github.io/workshop/#games');
});

test('a song code in the address or in the field plays its round, and a wrong one is refused', async ({ page }) => {
  const errors = collectErrors(page);
  const melody = () =>
    page.evaluate(() => window.lyrebird.music.song?.events.map(({ midi, beat }) => [midi, beat]).join() ?? '');
  await page.goto('/demo/index.html?song=lyre-1.42.3');
  const field = page.getByRole('textbox', { name: 'Song code' });
  await expect(field).toHaveValue('lyre-1.42.3');
  await expect(page.locator('#now-playing')).toContainText('round 3');
  await expect.poll(melody).not.toBe('');
  const linked = await melody();

  await field.fill('lyre-1.7.1');
  await field.press('Enter');
  await expect(page.locator('#now-playing')).toContainText('round 1');
  await expect.poll(melody).not.toBe(linked);
  await field.fill('lyre-1.42.3');
  await field.press('Enter');
  await expect.poll(melody).toBe(linked);

  await field.fill('nonsense');
  await field.press('Enter');
  expect(await field.evaluate(input => input.validity.valid)).toBe(false);
  expect(await melody()).toBe(linked);
  expect(errors).toEqual([]);
});

test('the genre menu switches the music that plays, and a song code switches the menu', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/demo/index.html?song=lyre-1.6.1');
  const genre = page.getByRole('combobox', { name: 'Genre' });
  const field = page.getByRole('textbox', { name: 'Song code' });
  const status = page.locator('#now-playing');
  const labelsOf = algorithms => byLikes(algorithms).map(({ label }) => label);
  await expect(genre.locator('> option')).toHaveText(labelsOf(ALGORITHMS.filter(({ isUnfinished }) => !isUnfinished)));
  await expect(genre.locator('optgroup[label="Work in progress"] > option')).toHaveText(
    labelsOf(ALGORITHMS.filter(({ isUnfinished }) => isUnfinished))
  );
  await expect(status).toContainText('Now playing');

  await genre.selectOption('Liquid drum and bass');
  await expect(field).toHaveValue(/^lyre-3\.\d{1,6}\.1$/);
  await expect(status).toContainText(/17[246] bpm/);
  const channels = () => page.evaluate(() => Object.keys(window.lyrebird.music.song.channels));
  await expect.poll(channels).toContain('sub');
  const beat = () => page.evaluate(() => window.lyrebird.music.getPosition()?.beat ?? 0);
  await expect.poll(beat).toBeGreaterThan(1);

  await page.getByRole('button', { name: 'New song' }).click();
  await expect(field).toHaveValue(/^lyre-3\.\d{1,6}\.1$/);
  await field.fill('lyre-1.6.1');
  await field.press('Enter');
  await expect(genre).toHaveValue('lyre-1');
  await expect.poll(channels).toContain('acid');
  expect(errors).toEqual([]);
});

test('the page opens with a finished genre', async ({ page }) => {
  // The largest value that Math.random gives picks the last genre on offer, and zero the first.
  for (const [random, name] of [
    [0, 'lyre-1'],
    [0.999, 'lyre-18']
  ]) {
    await page.addInitScript(value => (Math.random = () => value), random);
    await page.goto('/demo/index.html');
    await expect(page.getByRole('combobox', { name: 'Genre' })).toHaveValue(name);
  }
});

test("the tempo slider changes the speed while the song plays, and its button brings back the song's own", async ({
  page
}) => {
  const errors = collectErrors(page);
  await page.goto('/demo/index.html?song=lyre-1.6.1');
  const slider = page.getByRole('slider', { name: 'Tempo' });
  const reset = page.locator('#tempo-reset');
  const status = page.locator('#now-playing');
  const tempo = () => page.evaluate(() => Math.round(window.lyrebird.music.tempo));
  await expect(status).toContainText('Now playing');
  await expect.poll(tempo).toBeGreaterThan(0);
  const ownTempo = await tempo();
  await expect(reset).toBeDisabled();

  await slider.fill('180');
  expect(await tempo()).toBe(180);
  await expect(status).toContainText('180 bpm');
  // Seeking, and stopping and starting the same song, keep the chosen tempo.
  await seekTo(page, 0.5);
  await expect.poll(tempo).toBe(180);
  await page.locator('#play').click();
  await page.locator('#play').click();
  await expect.poll(tempo).toBe(180);

  await reset.click();
  expect(await tempo()).toBe(ownTempo);
  await slider.fill('90');
  await page.getByRole('combobox', { name: 'Genre' }).selectOption('Liquid drum and bass');
  await expect(status).toContainText(/17[246] bpm/);
  expect(errors).toEqual([]);
});

test('the export button downloads the round as a WAV file at the chosen tempo', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/demo/index.html?song=lyre-2.6.1');
  await page.locator('#play').click();
  await expect(page.locator('#play')).toHaveAccessibleName('Play');
  await page.getByRole('slider', { name: 'Tempo' }).fill('200');
  await page.getByRole('button', { name: 'Share or save' }).click();
  const button = page.getByRole('dialog').locator('#export');
  const downloading = page.waitForEvent('download');
  await button.click();
  await expect(button).toBeDisabled();
  await expect(button).toHaveText(/^Exporting [1-9]\d* %$/, { timeout: 30000 });
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('lyrebird-lyre-2.6.1.wav');
  const file = await readFile(await download.path());
  expect(file.toString('latin1', 0, 4)).toBe('RIFF');
  // 192 beats at 200 bpm and a tail of three seconds, in 16-bit stereo at 44.1 kHz.
  const seconds = (file.length - 44) / (44100 * 2 * 2);
  expect(seconds).toBeCloseTo((192 * 60) / 200 + 3, 1);
  await expect(button).toHaveText('Export WAV');
  await expect(button).toBeEnabled();
  expect(errors).toEqual([]);
});

test('rated songs are remembered, can be played again and are ready to send to GitHub', async ({ page, context }) => {
  const errors = collectErrors(page);
  // The test must not depend on GitHub, nor send anything there.
  await context.route('https://github.com/**', route => route.fulfill({ body: 'GitHub' }));
  await page.goto('/demo/index.html?song=lyre-2.6.2');
  const good = page.getByRole('button', { name: 'Good song' });
  const bad = page.getByRole('button', { name: 'Not for me' });
  const openList = page.getByRole('button', { name: /^Your ratings/ });
  const send = page.getByRole('link', { name: /^Send (my ratings|them again)/ });
  const field = page.getByRole('textbox', { name: 'Song code' });
  const dialog = page.getByRole('dialog', { name: 'Songs you have rated' });
  await expect(openList).toBeHidden();
  await expect(send).toBeHidden();
  await bad.click();
  await good.click();
  await expect(good).toHaveAttribute('aria-pressed', 'true');
  await expect(bad).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('textbox', { name: 'What did you like in lyre-2.6.2?' }).fill('The bass & <b>drums</b>');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('#rating-comment-status')).toContainText('Comment on lyre-2.6.2 saved');

  await page.goto('/demo/index.html?song=lyre-1.7.1');
  await expect(page.locator('#rating-comment-form')).toBeHidden();
  await expect(good).toHaveAttribute('aria-pressed', 'false');
  await bad.click();
  // Ratings that only wait in the browser help nobody, so the button reminds of them until they are on their way.
  await expect(openList).toHaveText('Your ratings (2) · 2 not sent');
  await openList.click();
  await expect(send).toHaveText('Send my ratings (2)');
  await expect(dialog.getByText('The bass & <b>drums</b>')).toBeVisible();
  const [issue] = await Promise.all([context.waitForEvent('page'), send.click()]);
  const report = new URL(issue.url());
  expect(report.origin + report.pathname).toBe('https://github.com/jiidu/lyrebird/issues/new');
  expect(report.searchParams.get('body')).toMatch(
    /sound good:\s+- `lyre-2\.6\.2` \(version [\d.]+\): The bass & <b>drums<\/b>\s.*do not sound good:\s+- `lyre-1\.7\.1`/s
  );
  await issue.close();
  // The page cannot know whether the visitor really sent the issue, so the same ratings can be sent again.
  await expect(send).toHaveText('Send them again (2)');
  await expect(openList).toHaveText('Your ratings (2)');
  await dialog.getByRole('button', { name: 'Close' }).click();

  await page.getByRole('button', { name: 'New song' }).click();
  await expect(field).toHaveValue(/^lyre-1\.\d{1,6}\.1$/);
  await openList.click();
  await dialog.getByRole('button', { name: 'lyre-2.6.2' }).click();
  await expect(dialog).toBeHidden();
  await expect(field).toHaveValue('lyre-2.6.2');
  const comment = page.getByRole('textbox', { name: 'What did you like in lyre-2.6.2?' });
  await expect(comment).toHaveValue('The bass & <b>drums</b>');
  // A comment stays with its song even if another one begins while it is being written.
  await comment.fill('The bass');
  await page.evaluate(() => document.getElementById('new-song').click());
  await expect(field).not.toHaveValue('lyre-2.6.2');
  await comment.press('End');
  await comment.pressSequentially(' line');
  await comment.press('Enter');
  await expect(page.locator('#rating-comment-status')).toContainText('Comment on lyre-2.6.2 saved');
  await expect(page.locator('#rating-comment-form')).toBeHidden();
  await openList.click();
  await expect(dialog.getByText('The bass line')).toBeVisible();
  await expect(send).toHaveText('Send my ratings (1)');
  await dialog.getByRole('button', { name: 'lyre-2.6.2' }).click();
  await good.click();
  await expect(openList).toHaveText('Your ratings (1)');
  expect(errors).toEqual([]);
});

test('a comment that is still being written survives a reload', async ({ page }) => {
  await page.goto('/demo/index.html?song=lyre-2.6.2');
  await page.getByRole('button', { name: 'Good song' }).click();
  const comment = page.getByRole('textbox', { name: 'What did you like in lyre-2.6.2?' });
  await comment.pressSequentially('The bass');
  await page.goto('/demo/index.html?song=lyre-2.6.2');
  await expect(comment).toHaveValue('The bass');
});

test('opening and reloading the page brings a new song, also after a link to a song', async ({ page }) => {
  const field = page.getByRole('textbox', { name: 'Song code' });
  await page.goto('/demo/index.html?song=lyre-1.6.1&genre=Techno&tempo=140&version=0.0.1');
  await expect(field).toHaveValue('lyre-1.6.1');
  await expect(page).toHaveURL(/\/demo\/index\.html$/);
  const finished = ALGORITHMS.filter(({ isUnfinished }) => !isUnfinished).map(({ name }) => name);
  let previous = 'lyre-1.6.1';
  for (const open of [() => page.reload(), () => page.goto('/demo/index.html')]) {
    await open();
    await expect(field).toHaveValue(/^lyre-\d+\.\d{1,6}\.\d$/);
    expect(finished).toContain((await field.inputValue()).split('.')[0]);
    await expect(field).not.toHaveValue(previous);
    previous = await field.inputValue();
  }
});

test('the new song button plays another song from its first round, also when nothing plays', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/demo/index.html?song=lyre-1.6.3');
  const field = page.getByRole('textbox', { name: 'Song code' });
  const newSong = page.getByRole('button', { name: 'New song' });
  await expect(page.locator('#now-playing')).toContainText('round 3');
  await newSong.click();
  await expect(field).toHaveValue(/^lyre-1\.\d{1,6}\.1$/);
  await expect(field).not.toHaveValue('lyre-1.6.1');
  await expect(page.locator('#now-playing')).toContainText('round 1');

  await page.locator('#play').click();
  const stoppedCode = await field.inputValue();
  await newSong.click();
  await expect(field).not.toHaveValue(stoppedCode);
  await expect(page.locator('#play')).toHaveAccessibleName('Stop');
  await expect.poll(() => page.evaluate(() => window.lyrebird.music.isPlaying)).toBe(true);
  expect(errors).toEqual([]);
});

const SHARED_LINK =
  /^https:\/\/jiidu\.github\.io\/lyrebird\/\?song=lyre-2\.42\.\d&genre=Drum\+and\+bass&tempo=150&version=[\d.]+$/;

for (const url of ['/demo/index.html', BUILT_PAGE_FILE_URL]) {
  test(`${url}: the share window tells what it shares and copies a link with all of it`, async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto(`${url}?song=lyre-2.42.3`);
    await page.getByRole('slider', { name: 'Tempo' }).fill('150');
    await page.getByRole('button', { name: 'Share or save' }).click();
    const dialog = page.getByRole('dialog', { name: 'Share or save this song' });
    await expect(dialog.getByRole('listitem')).toHaveCount(3);
    await expect(dialog).toContainText(/Drum and bass · 150 bpm · round \d · lyre-2\.42\.\d/);
    await expect(dialog.getByRole('textbox')).toHaveValue(SHARED_LINK);
    await dialog.getByRole('button', { name: 'Copy' }).click();
    await expect(dialog.getByRole('button', { name: 'Copied' })).toBeVisible();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toMatch(SHARED_LINK);
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toBeHidden();
  });
}

test('a shared link opens the same genre, round and tempo, and tells if it comes from another version', async ({
  page
}) => {
  await page.goto('/demo/index.html?song=lyre-2.42.3&genre=Drum+and+bass&tempo=150&version=0.0.1');
  await expect(page.getByRole('combobox', { name: 'Genre' })).toHaveValue('lyre-2');
  await expect(page.locator('#now-playing')).toContainText('150 bpm · round 3');
  await expect.poll(() => page.evaluate(() => Math.round(window.lyrebird.music.tempo))).toBe(150);
  const note = page.locator('#version-note');
  await expect(note).toContainText('version 0.0.1');

  await page.getByRole('button', { name: 'New song' }).click();
  await expect(note).toBeHidden();
});
