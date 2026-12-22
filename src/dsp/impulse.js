/*
 * Generated reverb impulse responses: early reflections followed by a dense, decorrelated stereo tail
 * that gets darker as it decays, the way air and walls absorb high frequencies in a real room.
 */

const SILENCE_DB = -60;
const EARLY_REFLECTION_WINDOW_SECONDS = 0.08;
/** The tail starts bright (near this cutoff) and darkens towards the damped cutoff. */
const BRIGHT_CUTOFF_HZ = 14000;
const ONSET_FADE_SECONDS = 0.004;

/**
 * @param {number} sampleRate
 * @param {object} options
 * @param {number} options.rt60 Seconds for the tail to fall by 60 dB.
 * @param {number} [options.damping] 0 keeps the tail bright, 1 makes it very dark by the end.
 * @param {number} [options.earlyReflections] Number of discrete early echoes.
 * @param {() => number} [options.random]
 * @returns {Float32Array[]} Left and right channel data.
 */
export function generateImpulseResponse(
  sampleRate,
  { rt60, damping = 0.5, earlyReflections = 8, random = Math.random }
) {
  const duration = rt60 * 1.1;
  const length = Math.floor(duration * sampleRate);
  const channels = [0, 1].map(() => renderTail(sampleRate, length, rt60, damping, random));
  for (const channel of channels) {
    addEarlyReflections(channel, sampleRate, earlyReflections, random);
    fadeOnset(channel, sampleRate);
  }
  return channels;
}

function renderTail(sampleRate, length, rt60, damping, random) {
  const data = new Float32Array(length);
  const decayPerSample = Math.pow(10, SILENCE_DB / 20 / (rt60 * sampleRate));
  const dampedCutoff = BRIGHT_CUTOFF_HZ * (1 - damping) + 1500 * damping;
  let envelope = 1;
  let filtered = 0;
  for (let index = 0; index < length; index++) {
    const progress = index / length;
    const cutoff = BRIGHT_CUTOFF_HZ + (dampedCutoff - BRIGHT_CUTOFF_HZ) * Math.sqrt(progress);
    const smoothing = 1 - Math.exp((-2 * Math.PI * cutoff) / sampleRate);
    filtered += smoothing * (random() * 2 - 1 - filtered);
    data[index] = filtered * envelope;
    envelope *= decayPerSample;
  }
  return data;
}

function addEarlyReflections(data, sampleRate, count, random) {
  for (let reflection = 0; reflection < count; reflection++) {
    const time = 0.006 + random() * EARLY_REFLECTION_WINDOW_SECONDS;
    const index = Math.floor(time * sampleRate);
    if (index < data.length) {
      const strength = 0.9 * (1 - time / (EARLY_REFLECTION_WINDOW_SECONDS * 1.5));
      data[index] += (random() < 0.5 ? -1 : 1) * strength;
    }
  }
}

function fadeOnset(data, sampleRate) {
  const fadeSamples = Math.floor(ONSET_FADE_SECONDS * sampleRate);
  for (let index = 0; index < fadeSamples && index < data.length; index++) {
    data[index] *= index / fadeSamples;
  }
}
