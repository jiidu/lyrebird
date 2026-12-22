/* Convolution reverb with generated impulse responses and an EQ on the return. */

import { generateImpulseResponse } from '../dsp/impulse.js';

/**
 * rt60: decay time in seconds. damping: how quickly the tail darkens. preDelay: gap before the reverb
 * starts, which keeps the dry sound clear. lowCut/highCut: EQ on the reverb return, so the tail does not
 * muddy the bass or hiss in the treble.
 */
export const REVERB_PRESETS = {
  room: { rt60: 0.7, damping: 0.55, preDelay: 0.008, lowCut: 220, highCut: 9000, earlyReflections: 12 },
  chamber: { rt60: 1.4, damping: 0.5, preDelay: 0.015, lowCut: 200, highCut: 8500, earlyReflections: 10 },
  plate: { rt60: 1.9, damping: 0.25, preDelay: 0.004, lowCut: 300, highCut: 11000, earlyReflections: 4 },
  hall: { rt60: 2.6, damping: 0.55, preDelay: 0.025, lowCut: 180, highCut: 7500, earlyReflections: 10 },
  cavern: { rt60: 4, damping: 0.5, preDelay: 0.03, lowCut: 220, highCut: 7000, earlyReflections: 10 },
  cathedral: { rt60: 5.5, damping: 0.6, preDelay: 0.04, lowCut: 160, highCut: 6000, earlyReflections: 14 },
  ambient: { rt60: 8, damping: 0.45, preDelay: 0.05, lowCut: 200, highCut: 7000, earlyReflections: 6 }
};

const impulseCache = new WeakMap();

function getImpulseBuffer(context, presetName, settings) {
  let buffers = impulseCache.get(context);
  if (!buffers) {
    buffers = new Map();
    impulseCache.set(context, buffers);
  }
  const key = presetName ?? JSON.stringify(settings);
  if (!buffers.has(key)) {
    const channels = generateImpulseResponse(context.sampleRate, settings);
    const buffer = context.createBuffer(2, channels[0].length, context.sampleRate);
    channels.forEach((data, index) => buffer.copyToChannel(data, index));
    buffers.set(key, buffer);
  }
  return buffers.get(key);
}

function resolveSettings(preset) {
  if (typeof preset === 'string') {
    const settings = REVERB_PRESETS[preset];
    if (!settings) {
      throw new Error(`Unknown reverb preset: ${preset}. Known presets: ${Object.keys(REVERB_PRESETS).join(', ')}`);
    }
    return { name: preset, settings };
  }
  return { name: null, settings: { ...REVERB_PRESETS.hall, ...preset } };
}

/** A reverb bus: send audio to input, connect output to the mix. */
export function createReverb(context, preset = 'hall') {
  const { name, settings } = resolveSettings(preset);
  const input = context.createGain();
  const preDelay = context.createDelay(1);
  preDelay.delayTime.value = settings.preDelay;
  const convolver = context.createConvolver();
  convolver.buffer = getImpulseBuffer(context, name, settings);
  const lowCut = context.createBiquadFilter();
  lowCut.type = 'highpass';
  lowCut.frequency.value = settings.lowCut;
  const highCut = context.createBiquadFilter();
  highCut.type = 'lowpass';
  highCut.frequency.value = settings.highCut;
  const output = context.createGain();

  input.connect(preDelay).connect(convolver).connect(lowCut).connect(highCut).connect(output);

  return {
    input,
    output,
    dispose() {
      for (const node of [input, preDelay, convolver, lowCut, highCut, output]) {
        node.disconnect();
      }
    }
  };
}
