/* Creates instruments from preset names or preset objects. */

import { INSTRUMENT_PRESETS } from './presets.js';
import { createSynth } from './synth.js';
import { createFm } from './fm.js';
import { createRendered } from './rendered.js';
import { createDrum } from './drums.js';
import { createFx } from './fx.js';

const ENGINES = { synth: createSynth, fm: createFm, rendered: createRendered, drum: createDrum, fx: createFx };

export function resolvePreset(nameOrPreset) {
  if (typeof nameOrPreset === 'string') {
    const preset = INSTRUMENT_PRESETS[nameOrPreset];
    if (!preset) {
      throw new Error(`Unknown instrument: ${nameOrPreset}`);
    }
    return { name: nameOrPreset, ...preset };
  }
  if (nameOrPreset?.preset) {
    // { preset: 'piano', gain: 0.4 } starts from a library preset and overrides some fields.
    const { preset, ...overrides } = nameOrPreset;
    const base = resolvePreset(preset);
    return { ...base, ...overrides, name: undefined };
  }
  if (!nameOrPreset?.engine) {
    throw new Error('An instrument needs a preset name or an object with an engine');
  }
  return nameOrPreset;
}

/**
 * @param {BaseAudioContext} context
 * @param {string|object} nameOrPreset A name from INSTRUMENT_PRESETS, a preset object, or { preset, ...overrides }.
 * @returns {{output: AudioNode, play: (time:number, note:object) => void, prepare?: (notes:object[]) => void, dispose: () => void}}
 */
export function createInstrument(context, nameOrPreset) {
  const preset = resolvePreset(nameOrPreset);
  const factory = ENGINES[preset.engine];
  if (!factory) {
    throw new Error(`Unknown instrument engine: ${preset.engine}`);
  }
  return factory(context, preset);
}

/** Names of the library instruments, optionally only one category (drums, bass, synth, keys, orchestral, mallets, chip, fx). */
export function listInstruments(category) {
  return Object.entries(INSTRUMENT_PRESETS)
    .filter(([, preset]) => !category || preset.category === category)
    .map(([name]) => name);
}
