/*
 * What techno and trance have in common: a sizzling open hat, dark leads and basses that roll between the kicks.
 */

import { INSTRUMENT_PRESETS } from '../instruments/presets.js';

const BEATS_PER_BAR = 4;

/** An open hat with body: it reaches down to 4 kHz, where the preset's thin top would drown under the kick. */
export const SIZZLING_HAT = {
  ...INSTRUMENT_PRESETS.openHat,
  frequency: 7500,
  lowCut: 4000,
  decay: 0.24,
  noiseLevel: 0.7,
  gain: 0.5
};

/** The leads, all kept dark: a short supersaw, a gliding square and a hoover, the detuned rave sound whose pitch swoops up. */
export const SAW_LEAD = {
  ...INSTRUMENT_PRESETS.supersawLead,
  oscillators: [{ wave: 'sawtooth', unison: 5, spread: 34, width: 0.8 }],
  filter: { ...INSTRUMENT_PRESETS.supersawLead.filter, frequency: 1500 },
  amp: { attack: 0.004, decay: 0.25, sustain: 0.6, release: 0.18 },
  vibrato: null
};

export const SQUARE_LEAD = { ...INSTRUMENT_PRESETS.squareLead, body: { drive: 2 } };

export const HOOVER_LEAD = {
  engine: 'synth',
  oscillators: [
    { wave: 'sawtooth', unison: 4, spread: 60, width: 0.6 },
    { wave: 'square', octave: -1, gain: 0.35 }
  ],
  filter: { frequency: 2200, q: 1.2, envelope: 0.8, decay: 0.3, sustain: 0.5, keyTrack: 0.3 },
  amp: { attack: 0.008, decay: 0.3, sustain: 0.75, release: 0.12 },
  pitch: { amount: -5, decay: 0.12 },
  body: { drive: 2.5 },
  gain: 0.18
};

/** A burst of white noise that opens an ambient moment and is left to echo away. */
export const NOISE_HISS = {
  engine: 'synth',
  oscillators: [],
  noise: { gain: 1, filterType: 'highpass', frequency: 1800, q: 0.6, attack: 0.01, decay: 0.7, release: 0.2 },
  amp: { attack: 0.005, decay: 0.1, sustain: 1, release: 0.2 },
  gain: 0.3
};

/** Detuned saws under a low filter: darker than the rolling bass, and it growls when the filter opens. */
export const DRIVING_BASS = {
  engine: 'synth',
  oscillators: [
    { wave: 'sawtooth', unison: 3, spread: 20, width: 0.3 },
    { wave: 'sine', octave: -1, gain: 0.5 }
  ],
  filter: { frequency: 360, q: 2.4, slope: 24, envelope: 2, decay: 0.14, sustain: 0.2, release: 0.05, keyTrack: 0.4 },
  amp: { attack: 0.003, decay: 0.18, sustain: 0.65, release: 0.05 },
  body: { drive: 2.8 },
  gain: 0.32
};

/**
 * The basses besides the acid line, for bass-phrases.js: a rolling one and a driving, darker one between the kicks, and
 * a metallic one that jumps across the beat.
 */
export const BASS_STYLES = [
  {
    channels: ['rollingBass'],
    rhythms: ['.xxX.xxX.xxX.xxX  .xxX.xxX.xxX.xXx', '..xX..xX..xX..xX  ..xX..xX..xX.xXx'],
    longestNote: 1,
    slideChance: 0
  },
  {
    channels: ['metalBass'],
    rhythms: ['X..x..x...X..x..  X..x..x...X.x.x.', 'X..X...x..X.....  X..X...x..X..xx.'],
    longestNote: 2,
    slideChance: 0
  },
  {
    channels: ['drivingBass'],
    rhythms: ['.xX..xX..xX..xXx  .xX..xX..xX.xxXx', '.xxx.xxX.xxx.xxX  .xxx.xxX.xXx.xXx'],
    longestNote: 2,
    slideChance: 0.15
  }
];
/** The mid-range plays an octave above this, from E2 up. */
export const BASS_LOW = 28;
/** How far the filter of these basses opens over a section: [start, end]. */
const BASS_OPENNESS = [0.8, 1.8];

/** The filter of the basses at a beat of a section, opening steadily from its start to its end. */
export function bassOpenness({ startBar, bars }) {
  const [from, to] = BASS_OPENNESS;
  return beat => from + ((to - from) * (beat - startBar * BEATS_PER_BAR)) / (bars * BEATS_PER_BAR);
}
