/*
 * Renders instruments, effects and songs offline in a real browser and checks the audio itself:
 * it must be audible, finite, free of clipping and without DC offset.
 */

import { test, expect } from '@playwright/test';
import { GENRES } from '../../src/genres/index.js';

/** Loudest allowed sample: the master chain's safety clip holds the output at its 0.96 ceiling. */
const MAX_PEAK = 0.97;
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
    const { listInstruments, renderSong, INSTRUMENT_PRESETS } = await import('/src/index.js');
    const { SongBuilder } = await import('/src/music/song-builder.js');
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

test('a note with its own attack begins more softly, and one with its own release rings longer', async ({ page }) => {
  const results = await page.evaluate(async () => {
    const { createInstrument } = await import('/src/instruments/index.js');
    const SAMPLE_RATE = 44100;
    const loudness = async (name, times, from, to) => {
      const context = new OfflineAudioContext(1, 2 * SAMPLE_RATE, SAMPLE_RATE);
      const instrument = createInstrument(context, name);
      instrument.output.connect(context.destination);
      instrument.play(0, { midi: 60, duration: 0.5, velocity: 0.8, ...times });
      const data = (await context.startRendering()).getChannelData(0).slice(from * SAMPLE_RATE, to * SAMPLE_RATE);
      return Math.sqrt(data.reduce((sum, sample) => sum + sample * sample, 0) / data.length);
    };
    const output = {};
    // One of each engine that plays notes: subtractive, FM, a damped piano and a celesta that rings freely.
    for (const name of ['arpSynth', 'electricPiano', 'piano', 'celesta']) {
      output[name] = {
        ownStart: await loudness(name, {}, 0, 0.05),
        softStart: await loudness(name, { attack: 0.3 }, 0, 0.05),
        shortTail: await loudness(name, { release: 0.05 }, 0.6, 1),
        longTail: await loudness(name, { release: 1.5 }, 0.6, 1)
      };
    }
    return output;
  });
  for (const [name, { ownStart, softStart, shortTail, longTail }] of Object.entries(results)) {
    expect(softStart, `${name}: attack`).toBeLessThan(ownStart / 2);
    expect(shortTail, `${name}: short release`).toBeLessThan(longTail / 10);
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

// A test for each, side by side: one after another they would take many minutes.
test.describe('every genre renders a healthy mix at its start and in its busiest section', () => {
  test.describe.configure({ mode: 'parallel' });
  for (const genre of Object.keys(GENRES)) {
    test(genre, async ({ page }) => {
      const results = await page.evaluate(async genre => {
        const { generateSong, renderSong } = await import('/src/index.js');
        const song = generateSong(genre, { seed: 3 });
        // The marker with the most notes in the following 8 beats is the busiest moment of the song.
        const density = marker =>
          song.events.filter(event => event.beat >= marker.beat && event.beat < marker.beat + 8).length;
        const busiest = song.markers.reduce((best, marker) => (density(marker) > density(best) ? marker : best));
        return {
          start: window.analyzeBuffer(await renderSong(song, { seconds: 8 })),
          [busiest.name]: window.analyzeBuffer(await renderSong(song, { seconds: 8, startBeat: busiest.beat }))
        };
      }, genre);
      for (const [name, result] of Object.entries(results)) {
        expectHealthy(`${genre} ${name}`, result);
      }
    });
  }
});

test('a change of tempo keeps the beat: no note is lost, and every one after it follows the new tempo', async ({
  page
}) => {
  const result = await page.evaluate(async () => {
    const { createSession } = await import('/src/music/session.js');
    const { generateSong } = await import('/src/index.js');
    const context = new OfflineAudioContext(2, 44100, 44100);
    const session = createSession(
      context,
      generateSong('drumAndBass', { seed: 6, form: 'short' }),
      context.destination,
      {
        tempo: 120
      }
    );
    session.start(1, 0);
    session.scheduleUntil(3);
    const beatAtChange = session.timeToBeat(3);
    session.setTempo(180);
    return {
      beatAtChange,
      tempo: session.tempo,
      before: session.timeToBeat(2),
      at: session.timeToBeat(3),
      after: session.timeToBeat(4),
      timeOfBeat7: session.beatToTime(7)
    };
  });
  expect(result.beatAtChange).toBeCloseTo(4);
  expect(result.tempo).toBeCloseTo(180);
  expect(result.before).toBeCloseTo(2);
  expect(result.at).toBeCloseTo(4);
  expect(result.after).toBeCloseTo(7);
  expect(result.timeOfBeat7).toBeCloseTo(4);
});

test('the vibrato bends the pitch when it is turned up, and leaves the sound alone when it is not', async ({
  page
}) => {
  const strayed = await page.evaluate(async () => {
    const { createInsert } = await import('/src/effects/inserts.js');
    const SAMPLE_RATE = 44100;
    /** How far the shortest and the longest period of a sine are from each other, in samples. */
    const periodSpread = async mix => {
      const context = new OfflineAudioContext(1, SAMPLE_RATE, SAMPLE_RATE);
      const oscillator = context.createOscillator();
      const vibrato = createInsert(context, { type: 'vibrato', mix });
      oscillator.connect(vibrato.input);
      vibrato.output.connect(context.destination);
      oscillator.start();
      const data = (await context.startRendering()).getChannelData(0);
      const crossings = [];
      for (let index = SAMPLE_RATE / 10; index < data.length; index++) {
        if (data[index - 1] < 0 && data[index] >= 0) {
          crossings.push(index - data[index] / (data[index] - data[index - 1]));
        }
      }
      const periods = crossings.slice(1).map((crossing, index) => crossing - crossings[index]);
      return Math.max(...periods) - Math.min(...periods);
    };
    return { off: await periodSpread(0), on: await periodSpread(1) };
  });
  expect(strayed.off).toBeLessThan(0.1);
  // About a quarter of a semitone each way, on periods of 100 samples.
  expect(strayed.on).toBeGreaterThan(1.5);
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
