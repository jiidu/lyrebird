/*
 * Insert effects for a mixer channel. Every insert has an input and an output node and a dispose().
 * Create them with createInsert(context, { type: 'chorus', ... }).
 */

import { createSaturator, getBitCrushCurve } from '../dsp/shaper.js';

function createDryWet(context, mix) {
  const input = context.createGain();
  const output = context.createGain();
  const dry = context.createGain();
  const wet = context.createGain();
  dry.gain.value = 1 - mix;
  wet.gain.value = mix;
  input.connect(dry).connect(output);
  wet.connect(output);
  return { input, output, wet, nodes: [input, output, dry, wet] };
}

function finish(parts, extraNodes, sources = []) {
  return {
    input: parts.input,
    output: parts.output,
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

/** Tape-like saturation: adds harmonics so bass and drums carry on small speakers. */
function createSaturation(context, { drive = 3, mix = 1, output = 0.9 } = {}) {
  const parts = createDryWet(context, mix);
  const shaper = createSaturator(context, drive);
  const makeup = context.createGain();
  makeup.gain.value = output;
  parts.input.connect(shaper).connect(makeup).connect(parts.wet);
  return finish(parts, [shaper, makeup]);
}

/** Reduces bit depth: the grainy sound of 8-bit consoles. */
function createCrusher(context, { bits = 6, mix = 1 } = {}) {
  const parts = createDryWet(context, mix);
  const shaper = context.createWaveShaper();
  shaper.curve = getBitCrushCurve(bits);
  parts.input.connect(shaper).connect(parts.wet);
  return finish(parts, [shaper]);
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
  saturation: createSaturation,
  crusher: createCrusher,
  tremolo: createTremolo,
  autopan: createAutoPan
};

export const INSERT_TYPES = Object.keys(INSERT_FACTORIES);

export function createInsert(context, { type, ...options }) {
  const factory = INSERT_FACTORIES[type];
  if (!factory) {
    throw new Error(`Unknown insert effect: ${type}. Known effects: ${INSERT_TYPES.join(', ')}`);
  }
  return factory(context, options);
}
