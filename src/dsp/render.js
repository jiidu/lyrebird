/*
 * Offline note renderers: physical-ish models computed sample by sample into a buffer once, then played
 * back cheaply. This gives far richer tones (dozens of decaying partials, plucked strings) than a few
 * oscillators could in real time. Pure functions on Float32Arrays, no audio context needed.
 */

/** -60 dB, the usual definition of when a decaying sound has died away. */
const SILENCE_RATIO = 0.001;
/** Fade at the end of a rendered buffer, so a note cut short does not click. */
const TAIL_FADE_SECONDS = 0.02;
/** Partials above this fraction of the sample rate are skipped: they would alias. */
const MAX_PARTIAL_FRACTION = 0.42;

/** Per-sample multiplier that makes a value fall to -60 dB in the given number of seconds. */
function decayFactor(seconds, sampleRate) {
  return Math.pow(SILENCE_RATIO, 1 / (Math.max(0.001, seconds) * sampleRate));
}

/**
 * Sums decaying sine partials.
 * @param {object} options
 * @param {number} options.sampleRate
 * @param {number} options.frequency Fundamental in Hz.
 * @param {number} options.duration Buffer length in seconds.
 * @param {Array<{ratio:number, amplitude:number, decay:number, fastDecay?:number, fastShare?:number, detuneCents?:number}>} options.partials
 *   decay: seconds to -60 dB. fastDecay and fastShare add a second, faster decay stage (the "prompt sound" of a piano).
 *   detuneCents renders the partial as two slightly detuned copies that beat against each other like paired strings.
 * @param {number} [options.attack] Attack time in seconds.
 * @param {{amplitude:number, decay:number, cutoff:number}} [options.noise] A filtered noise burst (hammer, mallet).
 * @param {() => number} [options.random]
 */
export function renderPartials({
  sampleRate,
  frequency,
  duration,
  partials,
  attack = 0.002,
  noise,
  random = Math.random
}) {
  const length = Math.max(1, Math.floor(duration * sampleRate));
  const output = new Float32Array(length);
  for (const partial of partials) {
    const partialFrequency = frequency * partial.ratio;
    if (partialFrequency >= sampleRate * MAX_PARTIAL_FRACTION || partial.amplitude <= 0) {
      continue;
    }
    if (partial.detuneCents) {
      const offset = Math.pow(2, partial.detuneCents / 1200);
      addPartial(output, sampleRate, partialFrequency * offset, partial, 0.5, random());
      addPartial(output, sampleRate, partialFrequency / offset, partial, 0.5, random());
    } else {
      addPartial(output, sampleRate, partialFrequency, partial, 1, random());
    }
  }
  if (noise) {
    addNoiseBurst(output, sampleRate, noise, random);
  }
  applyAttack(output, sampleRate, attack);
  applyTailFade(output, sampleRate);
  return output;
}

function addPartial(output, sampleRate, frequency, partial, share, phase) {
  const angularStep = (2 * Math.PI * frequency) / sampleRate;
  const stepSin = Math.sin(angularStep);
  const stepCos = Math.cos(angularStep);
  // Rotating a (sin, cos) pair is much faster than calling Math.sin for every sample.
  let sine = Math.sin(phase * 2 * Math.PI);
  let cosine = Math.cos(phase * 2 * Math.PI);
  const fastShare = partial.fastDecay ? (partial.fastShare ?? 0.5) : 0;
  const slowFactor = decayFactor(partial.decay, sampleRate);
  const fastFactor = partial.fastDecay ? decayFactor(partial.fastDecay, sampleRate) : 0;
  let slowEnvelope = partial.amplitude * share * (1 - fastShare);
  let fastEnvelope = partial.amplitude * share * fastShare;
  // Stop once the partial is 80 dB below where it started: the rest is inaudible.
  const inaudibleLevel = partial.amplitude * share * 1e-4;
  for (let index = 0; index < output.length; index++) {
    output[index] += (slowEnvelope + fastEnvelope) * sine;
    const nextSine = sine * stepCos + cosine * stepSin;
    cosine = cosine * stepCos - sine * stepSin;
    sine = nextSine;
    slowEnvelope *= slowFactor;
    fastEnvelope *= fastFactor;
    if (slowEnvelope + fastEnvelope < inaudibleLevel) {
      break;
    }
  }
}

function addNoiseBurst(output, sampleRate, { amplitude, decay, cutoff }, random) {
  const smoothing = 1 - Math.exp((-2 * Math.PI * cutoff) / sampleRate);
  const factor = decayFactor(decay, sampleRate);
  let envelope = amplitude;
  let filtered = 0;
  for (let index = 0; index < output.length && envelope > 1e-6; index++) {
    filtered += smoothing * (random() * 2 - 1 - filtered);
    output[index] += filtered * envelope;
    envelope *= factor;
  }
}

function applyAttack(output, sampleRate, attack) {
  const attackSamples = Math.min(output.length, Math.floor(attack * sampleRate));
  for (let index = 0; index < attackSamples; index++) {
    // Raised cosine: a smooth start without the corner of a linear ramp.
    output[index] *= 0.5 - 0.5 * Math.cos((Math.PI * index) / attackSamples);
  }
}

function applyTailFade(output, sampleRate) {
  const fadeSamples = Math.min(output.length, Math.floor(TAIL_FADE_SECONDS * sampleRate));
  for (let index = 0; index < fadeSamples; index++) {
    output[output.length - 1 - index] *= index / fadeSamples;
  }
}

/** Scales the buffer so its loudest sample is at the given peak. */
export function normalizePeak(data, peak = 0.8) {
  let max = 0;
  for (let index = 0; index < data.length; index++) {
    max = Math.max(max, Math.abs(data[index]));
  }
  if (max > 0) {
    const scale = peak / max;
    for (let index = 0; index < data.length; index++) {
      data[index] *= scale;
    }
  }
  return data;
}

/**
 * Plucked string (Karplus–Strong with Jaffe–Smith extensions): a burst of noise circulating in a delay
 * line the length of one period, losing high frequencies on every pass like a real string.
 * The loop length is a whole number of samples, so the returned playbackRate corrects the pitch exactly.
 * @returns {{data: Float32Array, playbackRate: number}}
 */
export function renderPluck({
  sampleRate,
  frequency,
  duration,
  decay,
  brightness = 0.5,
  pickPosition = 0.13,
  random = Math.random
}) {
  const period = Math.max(2, Math.round(sampleRate / frequency));
  const length = Math.max(period, Math.floor(duration * sampleRate));
  const output = new Float32Array(length);
  const line = createExcitation(period, brightness, pickPosition, random);

  // Each new sample averages the samples one period and one period minus one back, so the loop is
  // half a sample shorter than the line: the string sounds at sampleRate / (period - 0.5).
  const renderedFrequency = sampleRate / (period - 0.5);
  const periodsUntilSilent = Math.max(1, decay * renderedFrequency);
  const lossPerPeriod = Math.pow(SILENCE_RATIO, 1 / periodsUntilSilent);
  for (let index = 0; index < length; index++) {
    const position = index % period;
    const current = line[position];
    const following = line[(position + 1) % period];
    output[index] = current;
    line[position] = lossPerPeriod * 0.5 * (current + following);
  }
  applyAttack(output, sampleRate, 0.0015);
  applyTailFade(output, sampleRate);
  return { data: output, playbackRate: frequency / renderedFrequency };
}

function createExcitation(period, brightness, pickPosition, random) {
  const line = new Float32Array(period);
  // A one-pole lowpass on the noise: darker excitation sounds like a softer finger.
  const smoothing = 0.1 + 0.9 * brightness;
  let filtered = 0;
  for (let index = 0; index < period; index++) {
    filtered += smoothing * (random() * 2 - 1 - filtered);
    line[index] = filtered;
  }
  // Plucking at a point along the string cancels the harmonics that have a node there (a comb filter).
  const pickOffset = Math.max(1, Math.round(pickPosition * period));
  const combed = new Float32Array(period);
  for (let index = 0; index < period; index++) {
    combed[index] = line[index] - line[(index - pickOffset + period) % period];
  }
  return combed;
}
