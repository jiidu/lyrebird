/*
 * Instruments whose notes are rendered into buffers once (piano, plucked strings, mallets, bells) and
 * then played back. Rendering uses physical models that would be too heavy to run per note in real
 * time; playback is a single buffer source per note.
 */

import { midiToFrequency } from '../core/theory.js';
import { clamp } from '../core/units.js';
import { scheduleAdsr, velocityToGain, TIME_CONSTANTS_TO_SILENCE } from '../dsp/envelope.js';
import { renderPartials, renderPluck, normalizePeak } from '../dsp/render.js';
import { createBody } from './body.js';

/** Velocity boundaries between the soft, medium and hard rendered layers. */
const LAYER_THRESHOLDS = [0.45, 0.75];
const NORMALIZED_PEAK = 0.8;
const STOP_MARGIN_SECONDS = 0.05;
const DEFAULT_RELEASE_SECONDS = 0.25;
const buffersByContext = new WeakMap();

/** The lowest piano key (A0); register-dependent piano parameters are measured from it. */
const PIANO_LOWEST_MIDI = 21;
const PIANO_MAX_SECONDS = 7;
/** Where the hammer strikes, as a fraction of string length: it weakens the harmonics with a node there. */
const HAMMER_POSITION = 0.12;

/**
 * Piano: up to 24 inharmonic partials (stiff strings stretch the overtones sharp), each with a fast
 * "prompt" decay and a slow "aftersound" decay, rendered as two slightly detuned strings that beat
 * gently, plus a felt hammer thump. Higher notes are brighter and die away faster, as on a real piano.
 */
function renderPiano(sampleRate, midi, layer) {
  const frequency = midiToFrequency(midi);
  const register = (midi - PIANO_LOWEST_MIDI) / 87;
  const brightness = [0.35, 0.65, 1][layer];
  const sustainSeconds = clamp(16 * Math.pow(2, -(midi - PIANO_LOWEST_MIDI) / 16), 1.2, 14);
  const inharmonicity = 0.00012 * Math.pow(2, (midi - 60) / 18);
  const rolloff = 1.15 + (1 - brightness) * 1.1;
  const partials = [];
  for (let harmonic = 1; harmonic <= 24; harmonic++) {
    const hammerFilter = Math.abs(Math.sin(Math.PI * harmonic * HAMMER_POSITION)) + 0.08;
    partials.push({
      ratio: harmonic * Math.sqrt(1 + inharmonicity * harmonic * harmonic),
      amplitude: hammerFilter / Math.pow(harmonic, rolloff),
      decay: sustainSeconds / (1 + 0.35 * (harmonic - 1)),
      fastDecay: (sustainSeconds * 0.12) / (1 + 0.2 * (harmonic - 1)),
      fastShare: 0.6,
      // The lowest strings are single; above them, pairs and triplets of strings beat slightly.
      detuneCents: midi > 34 ? 0.25 + register * 0.35 : 0
    });
  }
  const data = renderPartials({
    sampleRate,
    frequency,
    duration: Math.min(PIANO_MAX_SECONDS, sustainSeconds),
    partials,
    attack: 0.0015,
    noise: { amplitude: 0.05 + brightness * 0.08, decay: 0.05, cutoff: Math.min(9000, frequency * 6) }
  });
  return { data: normalizePeak(data, NORMALIZED_PEAK), playbackRate: 1 };
}

/** Plucked strings: harp, nylon guitar, pizzicato strings. */
function renderPluckedString(sampleRate, midi, layer, preset) {
  const frequency = midiToFrequency(midi);
  // Low strings ring longer than high ones.
  const decay = preset.decay * clamp(Math.pow(2, -(midi - 60) / 24), 0.35, 2.5);
  const brightness = clamp(preset.brightness + (layer - 1) * 0.15, 0.05, 1);
  const { data, playbackRate } = renderPluck({
    sampleRate,
    frequency,
    duration: Math.min(preset.maxSeconds ?? 6, decay * 1.1),
    decay,
    brightness,
    pickPosition: preset.pickPosition
  });
  return { data: normalizePeak(data, NORMALIZED_PEAK), playbackRate };
}

/**
 * Mallets and bells (modal synthesis): a struck bar or bell vibrates in a few modes at fixed,
 * often inharmonic, frequency ratios. preset.modes: [{ ratio, amplitude, decay }].
 */
function renderModal(sampleRate, midi, layer, preset) {
  const frequency = midiToFrequency(midi);
  const registerScale = clamp(Math.pow(2, -(midi - 60) / 24), 0.3, 2.5);
  const brightness = [0.6, 0.85, 1.1][layer];
  const partials = preset.modes.map((mode, index) => ({
    ratio: mode.ratio,
    amplitude: mode.amplitude * (index === 0 ? 1 : Math.pow(brightness, index)),
    decay: mode.decay * registerScale,
    detuneCents: preset.detuneCents ?? 0
  }));
  const longestDecay = Math.max(...partials.map(partial => partial.decay));
  const data = renderPartials({
    sampleRate,
    frequency,
    duration: Math.min(preset.maxSeconds ?? 8, longestDecay * 1.05),
    partials,
    attack: preset.attack ?? 0.001,
    noise: preset.strike
      ? { ...preset.strike, cutoff: Math.min(10000, frequency * (preset.strike.cutoffRatio ?? 4)) }
      : undefined
  });
  return { data: normalizePeak(data, NORMALIZED_PEAK), playbackRate: 1 };
}

const RENDERERS = { piano: renderPiano, pluck: renderPluckedString, modal: renderModal };

function layerFor(velocity, layerCount) {
  if (layerCount === 1) {
    return 1;
  }
  return velocity < LAYER_THRESHOLDS[0] ? 0 : velocity < LAYER_THRESHOLDS[1] ? 1 : 2;
}

function getBufferCache(context) {
  let cache = buffersByContext.get(context);
  if (!cache) {
    cache = new Map();
    buffersByContext.set(context, cache);
  }
  return cache;
}

export function createRendered(context, preset) {
  const render = RENDERERS[preset.model];
  if (!render) {
    throw new Error(`Unknown rendered model: ${preset.model}`);
  }
  const cache = getBufferCache(context);
  const cacheName = preset.name ?? JSON.stringify(preset);
  const layerCount = preset.layers ?? 1;
  const output = context.createGain();
  output.gain.value = preset.gain ?? 0.5;
  const body = createBody(context, preset.body, output);

  function getBuffer(midi, layer) {
    const key = `${cacheName}:${midi}:${layer}`;
    if (!cache.has(key)) {
      const { data, playbackRate } = render(context.sampleRate, midi, layer, preset);
      const buffer = context.createBuffer(1, data.length, context.sampleRate);
      buffer.copyToChannel(data, 0);
      cache.set(key, { buffer, playbackRate });
    }
    return cache.get(key);
  }

  function play(time, note) {
    const velocity = note.velocity ?? 0.8;
    const { buffer, playbackRate } = getBuffer(note.midi, layerFor(velocity, layerCount));
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = playbackRate;
    const gain = context.createGain();
    const level = velocityToGain(velocity, preset.velocity ?? 0.8);
    gain.gain.value = level;
    const panner = context.createStereoPanner();
    // Spread notes across the stereo field by pitch, as if sitting at the keyboard or in front of the harp.
    panner.pan.value = clamp(((note.midi - 64) / 40) * (preset.stereoSpread ?? 0.4), -1, 1);
    source.connect(gain).connect(panner).connect(body.input);

    const bufferEnd = time + buffer.duration / playbackRate;
    // A string that rings freely is damped only when the note itself asks for a release.
    const isDamped = (preset.damped || note.release !== undefined) && note.duration !== undefined;
    const noteOff = isDamped ? Math.min(bufferEnd, time + note.duration) : bufferEnd;
    const release = note.release ?? preset.release ?? DEFAULT_RELEASE_SECONDS;
    if (note.attack !== undefined) {
      const { attack } = note;
      scheduleAdsr(gain.gain, { start: time, end: noteOff, attack, decay: 0, sustain: 1, release, peak: level });
    } else if (isDamped) {
      // The recording has its own attack, so only the end of the note is shaped.
      gain.gain.setValueAtTime(level, noteOff);
      gain.gain.setTargetAtTime(0, noteOff, release / TIME_CONSTANTS_TO_SILENCE);
    }
    const stopTime = isDamped ? Math.min(bufferEnd, noteOff + release + STOP_MARGIN_SECONDS) : bufferEnd;
    source.start(time);
    source.stop(stopTime);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      panner.disconnect();
    };
  }

  /** Renders the buffers the given notes need now, so playback never waits for rendering. */
  function prepare(notes) {
    for (const note of notes) {
      getBuffer(note.midi, layerFor(note.velocity ?? 0.8, layerCount));
    }
  }

  return {
    output,
    play,
    prepare,
    dispose() {
      body.dispose();
      output.disconnect();
    }
  };
}
