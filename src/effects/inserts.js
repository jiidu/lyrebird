/*
 * Insert effects for a mixer channel. Every insert has an input and an output node and a dispose().
 * Create them with createInsert(context, { type: 'chorus', ... }). Effects with a dry/wet balance also have
 * mix: { wet, dry }, the two gain parameters, so the balance can be moved while the effect plays.
 */

import { createSaturator, getBitCrushCurve } from '../dsp/shaper.js';

/** The phaser's sweep never dips below this, where an all-pass would stop shifting the phase audibly. */
const MIN_PHASER_FREQUENCY = 60;
const MAX_FLANGER_DELAY_SECONDS = 0.02;
/** Feedback above this makes the flanger ring like a resonator instead of sweeping. */
const MAX_FLANGER_FEEDBACK = 0.9;
const CENTS_PER_OCTAVE = 1200;

function createDryWet(context, mix) {
  const input = context.createGain();
  const output = context.createGain();
  const dry = context.createGain();
  const wet = context.createGain();
  dry.gain.value = 1 - mix;
  wet.gain.value = mix;
  input.connect(dry).connect(output);
  wet.connect(output);
  return { input, output, wet, mix: { wet: wet.gain, dry: dry.gain }, nodes: [input, output, dry, wet] };
}

function finish(parts, extraNodes, sources = []) {
  return {
    input: parts.input,
    output: parts.output,
    mix: parts.mix,
    rate: sources[0]?.frequency,
    dispose() {
      sources.forEach(source => source.stop());
      [...parts.nodes, ...extraNodes].forEach(node => node.disconnect());
    }
  };
}

function createLfo(context, rate, depth, type = 'sine') {
  const oscillator = context.createOscillator();
  oscillator.type = type;
  oscillator.frequency.value = rate;
  const depthGain = context.createGain();
  depthGain.gain.value = depth;
  oscillator.connect(depthGain);
  oscillator.start();
  return { oscillator, depthGain };
}

/**
 * Stereo chorus: two short delays swept in opposite directions widen and thicken pads, electric pianos
 * and strings.
 */
function createChorus(context, { rate = 0.5, depth = 0.003, delay = 0.018, mix = 0.5 } = {}) {
  const parts = createDryWet(context, mix);
  const left = context.createDelay(0.1);
  const right = context.createDelay(0.1);
  left.delayTime.value = delay;
  right.delayTime.value = delay;
  const lfo = createLfo(context, rate, depth);
  const inverted = context.createGain();
  inverted.gain.value = -1;
  lfo.depthGain.connect(left.delayTime);
  lfo.depthGain.connect(inverted).connect(right.delayTime);
  const merger = context.createChannelMerger(2);
  parts.input.connect(left).connect(merger, 0, 0);
  parts.input.connect(right).connect(merger, 0, 1);
  merger.connect(parts.wet);
  return finish(parts, [left, right, lfo.depthGain, inverted, merger, lfo.oscillator], [lfo.oscillator]);
}

/**
 * Phaser: a chain of all-pass filters whose frequency an LFO sweeps. Mixed with the dry signal, their
 * phase shift cuts moving notches into the spectrum: the swirling "whoosh" of 90s breakbeats and pads.
 * The sweep is set as a range in Hz, centre ± depth, kept above zero.
 */
function createPhaser(context, { rate = 0.25, stages = 4, frequency = 900, depth = 700, q = 0.8, mix = 0.5 } = {}) {
  const parts = createDryWet(context, mix);
  const lfo = createLfo(context, rate, Math.min(depth, frequency - MIN_PHASER_FREQUENCY));
  const filters = Array.from({ length: stages }, () => {
    const filter = context.createBiquadFilter();
    filter.type = 'allpass';
    filter.frequency.value = frequency;
    filter.Q.value = q;
    // The LFO is slow: updating the filter once per audio block sounds the same and costs far less.
    filter.frequency.automationRate = 'k-rate';
    lfo.depthGain.connect(filter.frequency);
    return filter;
  });
  filters.reduce((previous, filter) => previous.connect(filter), parts.input).connect(parts.wet);
  return finish(parts, [...filters, lfo.depthGain, lfo.oscillator], [lfo.oscillator]);
}

/**
 * Wobble: a resonant low-pass that an LFO opens and closes in time with the music. depth is how far it
 * moves each way, in octaves. The LFO waits for syncTo(time), so that it starts on a beat.
 */
function createWobble(context, { rate = 2, frequency = 900, depth = 1.5, q = 5, shape = 'sine', mix = 0.5 } = {}) {
  const parts = createDryWet(context, mix);
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = frequency;
  filter.Q.value = q;
  filter.detune.automationRate = 'k-rate';
  const oscillator = context.createOscillator();
  oscillator.type = shape;
  oscillator.frequency.value = rate;
  const depthGain = context.createGain();
  depthGain.gain.value = depth * CENTS_PER_OCTAVE;
  oscillator.connect(depthGain).connect(filter.detune);
  parts.input.connect(filter).connect(parts.wet);
  let isRunning = false;
  const insert = finish(parts, [filter, depthGain, oscillator]);
  return {
    ...insert,
    rate: oscillator.frequency,
    syncTo(time) {
      if (!isRunning) {
        isRunning = true;
        oscillator.start(time);
      }
    },
    dispose() {
      if (isRunning) {
        oscillator.stop();
      }
      insert.dispose();
    }
  };
}

/**
 * Flanger: a very short delay swept by an LFO and fed back into itself. Against the dry signal it makes
 * a comb filter that rises and falls, the jet-plane sweep producers ran breakbeats through.
 */
function createFlanger(context, { rate = 0.12, delay = 0.003, depth = 0.0025, feedback = 0.5, mix = 0.5 } = {}) {
  const parts = createDryWet(context, mix);
  const line = context.createDelay(MAX_FLANGER_DELAY_SECONDS);
  line.delayTime.value = delay;
  const lfo = createLfo(context, rate, Math.min(depth, delay));
  lfo.depthGain.connect(line.delayTime);
  const loop = context.createGain();
  loop.gain.value = Math.min(feedback, MAX_FLANGER_FEEDBACK);
  parts.input.connect(line).connect(parts.wet);
  line.connect(loop).connect(line);
  return finish(parts, [line, loop, lfo.depthGain, lfo.oscillator], [lfo.oscillator]);
}

/** Tape-like saturation: adds harmonics so bass and drums carry on small speakers. */
function createSaturation(context, { drive = 3, mix = 1, output = 0.9 } = {}) {
  const parts = createDryWet(context, mix);
  const shaper = createSaturator(context, drive);
  const makeup = context.createGain();
  makeup.gain.value = output;
  parts.input.connect(shaper).connect(makeup).connect(parts.wet);
  return finish(parts, [shaper, makeup]);
}

/**
 * Distortion: a hard-driven stage between two filters, as in a guitar pedal. The low cut keeps the bass from
 * turning to mud, and the tone filter takes the fizz off the top.
 */
function createDistortion(context, { drive = 30, lowCut = 280, tone = 9000, output = 0.45, mix = 1 } = {}) {
  const parts = createDryWet(context, mix);
  const highpass = context.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.value = lowCut;
  // The tone filter hides what aliasing is left, so half the usual oversampling is enough.
  const shaper = createSaturator(context, drive, '2x');
  const lowpass = context.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = tone;
  const makeup = context.createGain();
  makeup.gain.value = output;
  parts.input.connect(highpass).connect(shaper).connect(lowpass).connect(makeup).connect(parts.wet);
  return finish(parts, [highpass, shaper, lowpass, makeup]);
}

/** Reduces bit depth: the grainy sound of 8-bit consoles. */
function createCrusher(context, { bits = 6, mix = 1 } = {}) {
  const parts = createDryWet(context, mix);
  const shaper = context.createWaveShaper();
  shaper.curve = getBitCrushCurve(bits);
  parts.input.connect(shaper).connect(parts.wet);
  return finish(parts, [shaper]);
}

/**
 * Pitch vibrato: a short delay whose length an LFO moves. Its mix is how deep the vibrato is, because a vibrato mixed
 * with the dry sound would be a chorus: instead of a wet level it moves the depth, and nothing listens to the dry one.
 */
function createVibrato(context, { rate = 5.4, depth = 0.0004, delay = 0.002, mix = 0.5 } = {}) {
  const input = context.createGain();
  const line = context.createDelay(0.05);
  line.delayTime.value = delay;
  const lfo = createLfo(context, rate, depth);
  const amount = context.createGain();
  amount.gain.value = mix;
  const unusedDry = context.createGain();
  lfo.depthGain.connect(amount).connect(line.delayTime);
  input.connect(line);
  const parts = { input, output: line, mix: { wet: amount.gain, dry: unusedDry.gain }, nodes: [input, line] };
  return finish(parts, [amount, unusedDry, lfo.depthGain, lfo.oscillator], [lfo.oscillator]);
}

/** Volume wobble, as on a vibraphone with its motor running. */
function createTremolo(context, { rate = 5, depth = 0.35 } = {}) {
  const input = context.createGain();
  const output = context.createGain();
  output.gain.value = 1 - depth / 2;
  const lfo = createLfo(context, rate, depth / 2);
  lfo.depthGain.connect(output.gain);
  input.connect(output);
  return finish({ input, output, nodes: [input, output] }, [lfo.depthGain, lfo.oscillator], [lfo.oscillator]);
}

/** Slowly moves the sound between the speakers. */
function createAutoPan(context, { rate = 0.2, depth = 0.6 } = {}) {
  const input = context.createGain();
  const panner = context.createStereoPanner();
  const lfo = createLfo(context, rate, depth);
  lfo.depthGain.connect(panner.pan);
  input.connect(panner);
  return finish({ input, output: panner, nodes: [input, panner] }, [lfo.depthGain, lfo.oscillator], [lfo.oscillator]);
}

const INSERT_FACTORIES = {
  chorus: createChorus,
  phaser: createPhaser,
  flanger: createFlanger,
  wobble: createWobble,
  saturation: createSaturation,
  distortion: createDistortion,
  crusher: createCrusher,
  vibrato: createVibrato,
  tremolo: createTremolo,
  autopan: createAutoPan
};

export const INSERT_TYPES = Object.keys(INSERT_FACTORIES);

/**
 * @param {BaseAudioContext} context
 * @param {object} config type and the effect's own options. An effect with an LFO takes its rate in Hz, or
 *   its period in beats, which needs secondsPerBeat. In beats it also has setTempo(secondsPerBeat, time).
 * @param {number} [secondsPerBeat]
 */
export function createInsert(context, { type, beats, ...options }, secondsPerBeat) {
  const factory = INSERT_FACTORIES[type];
  if (!factory) {
    throw new Error(`Unknown insert effect: ${type}. Known effects: ${INSERT_TYPES.join(', ')}`);
  }
  if (beats !== undefined) {
    if (!(beats > 0) || !(secondsPerBeat > 0)) {
      throw new Error(`The ${type} insert needs a positive beats value and a tempo`);
    }
    const rateAt = tempo => 1 / (beats * tempo);
    const insert = factory(context, { ...options, rate: rateAt(secondsPerBeat) });
    return {
      ...insert,
      setTempo: (newSecondsPerBeat, time) => insert.rate.setValueAtTime(rateAt(newSecondsPerBeat), time)
    };
  }
  return factory(context, options);
}
