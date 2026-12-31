/*
 * Renders songs of Lyrebird into WAV files in a real browser, so that analyse.py can measure them like any other music:
 *
 *   node tools/learn/audio/render_songs.js techno FOLDER [songs]
 *
 * Each file is 30 seconds from around the middle of a song, as the clips of the Free Music Archive are.
 */

import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const CLIP_SECONDS = 30;
const DEFAULT_SONGS = 12;
/**
 * Where in a song its clips have their middle, in turns. The songs of a genre all have the same form, so that one place
 * would always be the same section, such as the breakdown; the middles of real songs are in all kinds of sections.
 */
const CLIP_PLACES = [0.3, 0.4, 0.5, 0.6, 0.7];
/** Seeds that nobody has listened to while the genres were being made. */
const FIRST_SEED = 1000;
const PAGES = 3;
/** Not the port of the browser tests, which may be running from another copy of the project. */
const PORT = Number(process.env.PORT ?? 8391);
/** A page without the demo: its visualizer would take most of the processor from the rendering. */
const ADDRESS = `http://localhost:${PORT}/package.json`;
const SERVER_TRIES = 50;
const TRY_MILLISECONDS = 100;

async function waitForServer() {
  for (let attempt = 0; attempt < SERVER_TRIES; attempt++) {
    const isUp = await fetch(ADDRESS).then(
      response => response.ok,
      () => false
    );
    if (isUp) {
      return;
    }
    await new Promise(resolve => setTimeout(resolve, TRY_MILLISECONDS));
  }
  throw new Error(`The server did not start on port ${PORT}`);
}

/** Runs inside the page. Returns the WAV file as base64, since only text comes out of a page. */
async function renderInPage({ genre, seed, seconds, place }) {
  const { generateSong, renderSong, encodeWav } = await import('/src/index.js');
  const song = generateSong(genre, { seed });
  const clipBeats = (seconds * song.bpm) / 60;
  const startBeat = Math.floor(song.lengthBeats * place - clipBeats / 2);
  const wav = encodeWav(await renderSong(song, { seconds, startBeat }));
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(new Blob([wav]));
  });
}

async function renderAll(browser, { genre, folder, songs }) {
  const seeds = Array.from({ length: songs }, (_, index) => FIRST_SEED + index);
  const work = async () => {
    const page = await browser.newPage();
    await page.goto(ADDRESS);
    while (seeds.length > 0) {
      const seed = seeds.shift();
      const place = CLIP_PLACES[seed % CLIP_PLACES.length];
      const wav = await page.evaluate(renderInPage, { genre, seed, seconds: CLIP_SECONDS, place });
      await writeFile(join(folder, `${genre}_${seed}.wav`), Buffer.from(wav, 'base64'));
    }
  };
  await Promise.all(Array.from({ length: PAGES }, work));
}

const [genre, folder, songs = DEFAULT_SONGS] = process.argv.slice(2);
if (!genre || !folder || !(Number(songs) > 0)) {
  console.error('Usage: node tools/learn/audio/render_songs.js GENRE FOLDER [SONGS]');
  process.exit(1);
}
await mkdir(folder, { recursive: true });
const server = spawn('node', ['tools/serve.js'], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
try {
  await waitForServer();
  const browser = await chromium.launch();
  try {
    await renderAll(browser, { genre, folder, songs: Number(songs) });
  } finally {
    await browser.close();
  }
  console.log(`${songs} songs of ${genre} in ${folder}`);
} finally {
  server.kill();
}
