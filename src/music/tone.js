/*
 * Era colouring for a whole song: the sound of console audio hardware.
 * The PlayStation's sound chip played samples stored at 22–32 kHz with ADPCM compression, so game music
 * lost its top octave and gained a little grain; PlayStation 2 games streamed near-CD audio that was
 * only slightly softened. These settings recreate that character on top of the clean synthesis.
 */

import { getBitCrushCurve } from '../dsp/shaper.js';

export const ERAS = {
  /** About 11 kHz bandwidth and a touch of 12-bit grain. */
  ps1: { lowpass: 11000, bits: 12, grain: 0.35 },
  /** A gentle high cut only. */
  ps2: { lowpass: 16000, bits: 0, grain: 0 }
};

/**
 * Builds the era chain between a song's output and its destination.
 * @returns {{input: AudioNode, dispose: () => void}}
 */
export function createEraTone(context, era, destination) {
  const settings = ERAS[era];
  if (!settings) {
    throw new Error(`Unknown era: ${era}. Eras: ${Object.keys(ERAS).join(', ')}`);
  }
  const input = context.createGain();
  const lowpass = context.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = settings.lowpass;
  lowpass.Q.value = 0.6;
  input.connect(lowpass);
  const nodes = [input, lowpass];
  if (settings.bits > 0) {
    // The quantised copy is mixed in under the clean signal: grain, not harsh distortion.
    const crusher = context.createWaveShaper();
    crusher.curve = getBitCrushCurve(settings.bits);
    const grain = context.createGain();
    grain.gain.value = settings.grain;
    const clean = context.createGain();
    clean.gain.value = 1 - settings.grain;
    lowpass.connect(clean).connect(destination);
    lowpass.connect(crusher).connect(grain).connect(destination);
    nodes.push(crusher, grain, clean);
  } else {
    lowpass.connect(destination);
  }
  return {
    input,
    dispose() {
      nodes.forEach(node => node.disconnect());
    }
  };
}
