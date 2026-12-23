/*
 * Offline rendering: songs and sound effects to an AudioBuffer as fast as the computer can, and
 * AudioBuffers to WAV files. Useful for exporting music, pre-rendering assets and automated tests.
 */

import { createMaster } from './mix/master.js';
import { createSession } from './music/session.js';
import { SFX_PRESETS, playSfxLayers } from './sfx/sfx.js';

const DEFAULT_SAMPLE_RATE = 44100;
/** Extra time after the last note so reverb and delay tails are not cut off. */
const TAIL_SECONDS = 3;
const START_OFFSET_SECONDS = 0.02;
/** Notes are created this far ahead while a song renders: thousands of waiting ones would slow it down badly. */
const SCHEDULE_AHEAD_SECONDS = 1;
/** How often a render tells how far it is. */
const PROGRESS_MILLISECONDS = 200;

function createOfflineContext(seconds, sampleRate) {
  const OfflineContextClass = globalThis.OfflineAudioContext ?? globalThis.webkitOfflineAudioContext;
  if (!OfflineContextClass) {
    throw new Error('This environment does not support OfflineAudioContext');
  }
  return new OfflineContextClass(2, Math.ceil(seconds * sampleRate), sampleRate);
}

/**
 * Renders a song (or part of it) through the same mixer and master chain as live playback.
 * @param {object} song
 * @param {{seconds?:number, startBeat?:number, sampleRate?:number, tempo?:number, onProgress?:(share:number) => void}} [options]
 *   seconds defaults to the rest of the song plus its tail, tempo (beats per minute) to the song's own. onProgress is
 *   called now and then with how much is ready, 0–1.
 * @returns {Promise<AudioBuffer>}
 */
export async function renderSong(
  song,
  { seconds, startBeat = 0, sampleRate = DEFAULT_SAMPLE_RATE, tempo = song.bpm, onProgress = null } = {}
) {
  const duration = seconds ?? ((song.lengthBeats - startBeat) * 60) / tempo + TAIL_SECONDS;
  const context = createOfflineContext(duration, sampleRate);
  const master = createMaster(context, { masterVolume: 1, musicVolume: 1 });
  const session = createSession(context, song, master.music, { tempo });
  await session.prepare({ yieldBetweenChannels: false });
  session.start(START_OFFSET_SECONDS, startBeat);
  scheduleWhileRendering(context, session, seconds === undefined ? duration - TAIL_SECONDS : duration);
  return renderWithProgress(context, duration, onProgress);
}

/** Pauses the render once in a while to schedule the next notes. Firefox cannot pause, so it gets them all at once. */
function scheduleWhileRendering(context, session, endTime) {
  if (!context.suspend) {
    session.scheduleUntil(endTime);
    return;
  }
  const scheduleFrom = time => session.scheduleUntil(Math.min(endTime, time + 2 * SCHEDULE_AHEAD_SECONDS));
  scheduleFrom(0);
  for (let time = SCHEDULE_AHEAD_SECONDS; time < endTime - SCHEDULE_AHEAD_SECONDS; time += SCHEDULE_AHEAD_SECONDS) {
    context.suspend(time).then(() => {
      scheduleFrom(time);
      return context.resume();
    });
  }
}

async function renderWithProgress(context, duration, onProgress) {
  const timer = onProgress
    ? setInterval(() => onProgress(Math.min(1, context.currentTime / duration)), PROGRESS_MILLISECONDS)
    : null;
  try {
    return await context.startRendering();
  } finally {
    clearInterval(timer);
  }
}

/**
 * Renders a sound effect.
 * @param {string|Array<object>} nameOrLayers
 * @param {{seconds?:number, sampleRate?:number, pitch?:number, variation?:number}} [options]
 */
export async function renderSfx(nameOrLayers, { seconds = 2, sampleRate = DEFAULT_SAMPLE_RATE, ...playOptions } = {}) {
  const layers = typeof nameOrLayers === 'string' ? SFX_PRESETS[nameOrLayers] : nameOrLayers;
  if (!layers) {
    throw new Error(`Unknown sound effect: ${nameOrLayers}`);
  }
  const context = createOfflineContext(seconds, sampleRate);
  const master = createMaster(context, { masterVolume: 1, sfxVolume: 1 });
  playSfxLayers(context, master.sfx, layers, { variation: 0, ...playOptions, time: START_OFFSET_SECONDS });
  return context.startRendering();
}

const WAV_HEADER_BYTES = 44;
const BYTES_PER_SAMPLE = 2;
const INT16_MAX = 32767;

/** Encodes an AudioBuffer as a 16-bit PCM WAV file. */
export function encodeWav(buffer) {
  const channels = buffer.numberOfChannels;
  const frames = buffer.length;
  const dataBytes = frames * channels * BYTES_PER_SAMPLE;
  const view = new DataView(new ArrayBuffer(WAV_HEADER_BYTES + dataBytes));
  const writeText = (offset, text) =>
    [...text].forEach((character, index) => view.setUint8(offset + index, character.charCodeAt(0)));

  writeText(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeText(8, 'WAVE');
  writeText(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * channels * BYTES_PER_SAMPLE, true);
  view.setUint16(32, channels * BYTES_PER_SAMPLE, true);
  view.setUint16(34, 8 * BYTES_PER_SAMPLE, true);
  writeText(36, 'data');
  view.setUint32(40, dataBytes, true);

  const channelData = Array.from({ length: channels }, (_, index) => buffer.getChannelData(index));
  let offset = WAV_HEADER_BYTES;
  for (let frame = 0; frame < frames; frame++) {
    for (const data of channelData) {
      const sample = Math.max(-1, Math.min(1, data[frame]));
      view.setInt16(offset, Math.round(sample * INT16_MAX), true);
      offset += BYTES_PER_SAMPLE;
    }
  }
  return view.buffer;
}
