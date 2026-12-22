/*
 * Renders instruments, effects and songs offline in a real browser and checks the audio itself:
 * it must be audible, finite, free of clipping and without DC offset.
 */

import { test, expect } from '@playwright/test';

/**
 * Loudest allowed sample. The master ceiling is 0.96, but the clipper's 4x oversampling filter can ring
 * slightly past its curve on noisy transients (a snare measured 0.975), so the hard requirement is staying
 * clearly below full scale.
 */
const MAX_PEAK = 0.99;
/** RMS below this (about -50 dBFS) counts as silence. */
const MIN_RMS = 0.003;
const MAX_DC_OFFSET = 0.02;

/** Runs inside the page: measures an AudioBuffer. */
const ANALYZE = `
  window.analyzeBuffer = buffer => {
    let peak = 0, sumSquares = 0, sum = 0, invalid = 0, count = 0;
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      const data = buffer.getChannelData(channel);
      for (let index = 0; index < data.length; index++) {
        const sample = data[index];
        if (!Number.isFinite(sample)) { invalid++; continue; }
        peak = Math.max(peak, Math.abs(sample));
        sumSquares += sample * sample;
        sum += sample;
        count++;
      }
    }
    return { peak, rms: Math.sqrt(sumSquares / count), dc: Math.abs(sum / count), invalid };
  };
`;

test.beforeEach(async ({ page }) => {
  await page.goto('/demo/index.html');
  await page.addScriptTag({ content: ANALYZE });
});

/** Short effects (a 30 ms click) are judged by their peak: their RMS over the whole buffer is tiny by design. */
const MIN_SFX_PEAK = 0.05;

function expectClean(name, result) {
  expect(result.invalid, `${name}: invalid samples`).toBe(0);
  expect(result.peak, `${name}: peak`).toBeLessThanOrEqual(MAX_PEAK);
  expect(result.dc, `${name}: DC offset`).toBeLessThan(MAX_DC_OFFSET);
}

function expectHealthy(name, result) {
  expectClean(name, result);
  expect(result.rms, `${name}: rms`).toBeGreaterThan(MIN_RMS);
}

test('every instrument plays audibly and cleanly', async ({ page }) => {
  const results = await page.evaluate(async () => {
    const { listInstruments, SongBuilder, renderSong, INSTRUMENT_PRESETS } = await import('/src/index.js');
    const output = {};
    for (const name of listInstruments()) {
      const preset = INSTRUMENT_PRESETS[name];
      const builder = new SongBuilder({ bpm: 120, reverb: 'room' });
      builder.channel('test', { instrument: name });
      const low = preset.category === 'bass' ? 36 : 60;
      [0, 4, 7, 12].forEach((interval, index) =>
        builder.note('test', index * 0.5, low + interval, preset.category === 'fx' ? 2 : 0.45, 0.85)
      );
      const buffer = await renderSong(builder.build({ lengthBeats: 4, loopStartBeat: null }), { seconds: 2.5 });
      output[name] = window.analyzeBuffer(buffer);
    }
    return output;
  });
  expect(Object.keys(results).length).toBeGreaterThan(40);
  for (const [name, result] of Object.entries(results)) {
    expectHealthy(name, result);
  }
});

test('every sound effect plays audibly and cleanly', async ({ page }) => {
  const results = await page.evaluate(async () => {
    const { SFX_PRESETS, renderSfx } = await import('/src/index.js');
    const output = {};
    for (const name of Object.keys(SFX_PRESETS)) {
      output[name] = window.analyzeBuffer(await renderSfx(name, { seconds: 1.5 }));
    }
    return output;
  });
  for (const [name, result] of Object.entries(results)) {
    expectClean(name, result);
    expect(result.peak, `${name}: peak`).toBeGreaterThan(MIN_SFX_PEAK);
  }
});

test('every genre renders a healthy mix at its start and in its busiest section', async ({ page }) => {
  test.setTimeout(300000);
  const results = await page.evaluate(async () => {
    const { GENRES, generateSong, renderSong } = await import('/src/index.js');
    const output = {};
    for (const genre of Object.keys(GENRES)) {
      const song = generateSong(genre, { seed: 3 });
      // The marker with the most notes in the following 8 beats is the busiest moment of the song.
      const density = marker =>
        song.events.filter(event => event.beat >= marker.beat && event.beat < marker.beat + 8).length;
      const busiest = song.markers.reduce((best, marker) => (density(marker) > density(best) ? marker : best));
      output[`${genre} start`] = window.analyzeBuffer(await renderSong(song, { seconds: 8 }));
      output[`${genre} ${busiest.name}`] = window.analyzeBuffer(
        await renderSong(song, { seconds: 8, startBeat: busiest.beat })
      );
    }
    return output;
  });
  for (const [name, result] of Object.entries(results)) {
    expectHealthy(name, result);
  }
});

test('WAV export produces a valid file header', async ({ page }) => {
  const header = await page.evaluate(async () => {
    const { renderSfx, encodeWav } = await import('/src/index.js');
    const wav = encodeWav(await renderSfx('coin', { seconds: 0.5 }));
    const view = new DataView(wav);
    const text = offset => String.fromCharCode(...new Uint8Array(wav, offset, 4));
    return {
      riff: text(0),
      wave: text(8),
      channels: view.getUint16(22, true),
      rate: view.getUint32(24, true),
      bytes: wav.byteLength
    };
  });
  expect(header).toEqual({ riff: 'RIFF', wave: 'WAVE', channels: 2, rate: 44100, bytes: 44 + 0.5 * 44100 * 2 * 2 });
});
