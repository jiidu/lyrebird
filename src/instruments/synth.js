/*
 * Subtractive synthesizer voice: detuned unison oscillators (+ optional noise) → filter with its own
 * envelope → amplitude envelope. Per-voice vibrato, pitch envelope and glide. One preset object describes
 * the whole sound; see instruments/presets.js.
 */

import { midiToFrequency } from '../core/theory.js';
import { clampFrequency } from '../core/units.js';
import { scheduleAdsr, velocityToGain, disconnectWhenEnded, withNoteTimes } from '../dsp/envelope.js';
import { applyWave } from '../dsp/waves.js';
import { createNoiseSource, startNoise } from '../dsp/noise.js';
import { createBody } from './body.js';

const DEFAULT_SYNTH = {
  oscillators: [{ wave: 'sawtooth' }],
  noise: null,
  filter: null,
  amp: { attack: 0.005, decay: 0.2, sustain: 0.7, release: 0.2 },
  pitch: null,
  vibrato: null,
  glide: 0.06,
  velocity: 0.7,
  gain: 0.3,
  body: null
};

const DEFAULT_OSCILLATOR = { wave: 'sawtooth', octave: 0, detune: 0, gain: 1, unison: 1, spread: 0, width: 0 };
const DEFAULT_FILTER = {
  type: 'lowpass',
  frequency: 2000,
  q: 0.7,
  envelope: 0,
  keyTrack: 0.5,
  velocity: 0,
  slope: 12,
  attack: 0.005,
  decay: 0.3,
  sustain: 0,
  release: 0.3
};
/** How loud each wave is at the same amplitude (RMS), so that a note's own wave can be matched to the preset's. */
const WAVE_LEVELS = { sawtooth: 0.58, triangle: 0.58, sine: 0.71, square: 1 };
/** Middle C: the pitch at which keyTrack leaves the cutoff unchanged. */
const KEY_TRACK_CENTER_MIDI = 60;
/** Stop the oscillators a little after the release ends, so nothing is cut while still audible. */
const STOP_MARGIN_SECONDS = 0.05;

export function createSynth(context, preset) {
  const config = { ...DEFAULT_SYNTH, ...preset };
  const oscillators = config.oscillators.map(oscillator => ({ ...DEFAULT_OSCILLATOR, ...oscillator }));
  const filter = config.filter ? { ...DEFAULT_FILTER, ...config.filter } : null;
  const amp = { ...DEFAULT_SYNTH.amp, ...config.amp };
  const output = context.createGain();
  output.gain.value = config.gain;
  const body = createBody(context, config.body, output);

  function play(time, note) {
    playVoice(context, body.input, { config, oscillators, filter, amp }, time, note);
  }

  return {
    output,
    play,
    dispose() {
      body.dispose();
      output.disconnect();
    }
  };
}

function playVoice(context, destination, { config, oscillators, filter, amp }, time, note) {
  const velocity = note.velocity ?? 0.8;
  const end = time + note.duration;
  const nodes = [];

  const ampGain = context.createGain();
  ampGain.gain.value = 0;
  ampGain.connect(destination);
  nodes.push(ampGain);
  const releaseEnd = scheduleAdsr(ampGain.gain, {
    start: time,
    end,
    ...withNoteTimes(amp, note),
    peak: velocityToGain(velocity, config.velocity)
  });
  const stopTime = releaseEnd + STOP_MARGIN_SECONDS;

  const voiceInput = filter ? createVoiceFilter(context, filter, note, velocity, time, end, ampGain, nodes) : ampGain;
  const vibrato = config.vibrato ? createVibrato(context, config.vibrato, time, stopTime, nodes) : null;
  const sources = [];
  for (const [index, definition] of oscillators.entries()) {
    // The wave switch of a 303: a note may choose the first oscillator's wave.
    const oscillator = index === 0 && note.wave ? withWave(definition, note.wave) : definition;
    sources.push(...createOscillators(context, oscillator, config, note, time, stopTime, voiceInput, vibrato, nodes));
  }
  if (config.noise) {
    sources.push(createNoiseLayer(context, config.noise, velocity, time, end, stopTime, voiceInput, nodes));
  }
  disconnectWhenEnded(sources[sources.length - 1], nodes);
}

/** The oscillator with another wave at the same loudness. */
function withWave(definition, wave) {
  const levelRatio = (WAVE_LEVELS[definition.wave] ?? 1) / (WAVE_LEVELS[wave] ?? 1);
  return { ...definition, wave, gain: definition.gain * levelRatio };
}

function createVoiceFilter(context, filter, note, velocity, time, end, destination, nodes) {
  const keyTracking = Math.pow(2, (filter.keyTrack * (note.midi - KEY_TRACK_CENTER_MIDI)) / 12);
  const velocityTracking = Math.pow(2, filter.velocity * (velocity - 0.5) * 2);
  // A per-note cutoff scale turns the filter knob itself, so the resonance sweeps with it (the 303 sound).
  const sweep = note.cutoffScale ?? 1;
  const base = clampFrequency(filter.frequency * keyTracking * velocityTracking * sweep, context.sampleRate);
  const peak = clampFrequency(base * Math.pow(2, filter.envelope), context.sampleRate);
  // A 24 dB slope is two 12 dB filters in series: the steeper, more "synth" sound of a ladder filter.
  const stages = filter.slope === 24 ? 2 : 1;
  let first = null;
  let previous = null;
  for (let stage = 0; stage < stages; stage++) {
    const biquad = context.createBiquadFilter();
    biquad.type = filter.type;
    // With two stages, resonance on only the last one keeps it from becoming piercing.
    biquad.Q.value = stage === stages - 1 ? filter.q : 0.7;
    scheduleAdsr(biquad.frequency, {
      start: time,
      end,
      attack: filter.attack,
      decay: filter.decay * (note.decayScale ?? 1),
      sustain: filter.sustain,
      release: filter.release,
      floor: base,
      peak
    });
    nodes.push(biquad);
    if (previous) {
      previous.connect(biquad);
    } else {
      first = biquad;
    }
    previous = biquad;
  }
  previous.connect(destination);
  return first;
}

function createVibrato(context, vibrato, time, stopTime, nodes) {
  const lfo = context.createOscillator();
  // Each voice wobbles at a slightly different rate, like players in a section.
  lfo.frequency.value = vibrato.rate * (0.92 + Math.random() * 0.16);
  const depth = context.createGain();
  const onset = time + (vibrato.delay ?? 0);
  depth.gain.setValueAtTime(0, time);
  depth.gain.setValueAtTime(0, onset);
  depth.gain.linearRampToValueAtTime(vibrato.depth, onset + (vibrato.fadeIn ?? 0.3));
  lfo.connect(depth);
  lfo.start(time);
  lfo.stop(stopTime);
  nodes.push(lfo, depth);
  return depth;
}

function createOscillators(context, definition, config, note, time, stopTime, destination, vibrato, nodes) {
  const frequency = midiToFrequency(note.midi) * Math.pow(2, definition.octave);
  const sources = [];
  for (let voice = 0; voice < definition.unison; voice++) {
    // Spread unison voices evenly across ±spread/2 cents and across the stereo field.
    const position = definition.unison > 1 ? voice / (definition.unison - 1) - 0.5 : 0;
    const oscillator = context.createOscillator();
    applyWave(oscillator, definition.wave);
    oscillator.frequency.value = frequency;
    oscillator.detune.value = definition.detune + position * definition.spread;
    scheduleGlide(oscillator, config, note, frequency, time);
    if (config.pitch) {
      schedulePitchEnvelope(oscillator.detune, config.pitch, oscillator.detune.value, time);
    }
    if (vibrato) {
      vibrato.connect(oscillator.detune);
    }
    const level = context.createGain();
    level.gain.value = definition.gain / Math.sqrt(definition.unison);
    oscillator.connect(level);
    if (definition.width > 0 && definition.unison > 1) {
      const panner = context.createStereoPanner();
      panner.pan.value = position * 2 * definition.width;
      level.connect(panner).connect(destination);
      nodes.push(panner);
    } else {
      level.connect(destination);
    }
    // Oscillators always start at phase zero; starting unison voices at random points of their period
    // avoids the hollow, flanging attack of perfectly aligned saws.
    const phaseOffset = voice === 0 ? 0 : Math.random() / frequency;
    oscillator.start(time + phaseOffset);
    oscillator.stop(stopTime);
    nodes.push(oscillator, level);
    sources.push(oscillator);
  }
  return sources;
}

function scheduleGlide(oscillator, config, note, frequency, time) {
  if (note.glideFrom === undefined || note.glideFrom === null) {
    return;
  }
  const ratio = midiToFrequency(note.glideFrom) / midiToFrequency(note.midi);
  oscillator.frequency.setValueAtTime(frequency * ratio, time);
  oscillator.frequency.exponentialRampToValueAtTime(frequency, time + (note.glide ?? config.glide));
}

function schedulePitchEnvelope(param, pitch, base, time) {
  param.setValueAtTime(base + pitch.amount * 100, time);
  param.setTargetAtTime(base, time, pitch.decay / 4);
}

function createNoiseLayer(context, noise, velocity, time, end, stopTime, destination, nodes) {
  const source = createNoiseSource(context, noise.color ?? 'white');
  const filter = context.createBiquadFilter();
  filter.type = noise.filterType ?? 'bandpass';
  filter.frequency.value = noise.frequency ?? 3000;
  filter.Q.value = noise.q ?? 1;
  const level = context.createGain();
  level.gain.value = 0;
  scheduleAdsr(level.gain, {
    start: time,
    end,
    attack: noise.attack ?? 0.005,
    decay: noise.decay ?? 0.1,
    sustain: noise.sustain ?? 0,
    release: noise.release ?? 0.1,
    peak: noise.gain * velocity
  });
  source.connect(filter).connect(level).connect(destination);
  startNoise(source, time);
  source.stop(stopTime);
  nodes.push(source, filter, level);
  return source;
}
