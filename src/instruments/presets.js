/*
 * The instrument library as data. Every preset names its engine:
 *   synth    – subtractive synth (instruments/synth.js)
 *   fm       – two-operator FM (instruments/fm.js)
 *   rendered – pre-rendered physical models: piano, plucked strings, mallets (instruments/rendered.js)
 *   drum     – synthesized drums (instruments/drums.js)
 *   fx       – risers, impacts and other transitions (instruments/fx.js)
 * Times are in seconds, filter envelope amounts in octaves, detune and spread in cents, gains linear.
 * A song can use a preset by name or pass its own object with the same fields.
 */

const STRING_BODY = [
  { type: 'peaking', frequency: 280, q: 1.2, gain: 3 },
  { type: 'peaking', frequency: 1200, q: 1.4, gain: -2 },
  { type: 'peaking', frequency: 3000, q: 1.2, gain: 2.5 }
];
const CHOIR_AH_FORMANTS = [
  { frequency: 700, q: 6, level: 1 },
  { frequency: 1220, q: 7, level: 0.6 },
  { frequency: 2600, q: 8, level: 0.35 }
];

const SYNTHS = {
  supersawLead: {
    category: 'synth',
    engine: 'synth',
    oscillators: [
      { wave: 'sawtooth', unison: 7, spread: 38, width: 0.8 },
      { wave: 'sawtooth', octave: 1, unison: 3, spread: 20, width: 0.5, gain: 0.3 }
    ],
    filter: { frequency: 3800, q: 0.6, envelope: 1, decay: 0.4, sustain: 0.4, keyTrack: 0.3 },
    amp: { attack: 0.006, decay: 0.3, sustain: 0.85, release: 0.35 },
    vibrato: { rate: 5.5, depth: 6, delay: 0.35 },
    gain: 0.2
  },
  supersawPad: {
    category: 'synth',
    engine: 'synth',
    oscillators: [
      { wave: 'sawtooth', unison: 7, spread: 28, width: 1 },
      { wave: 'sawtooth', octave: -1, unison: 2, spread: 12, width: 0.4, gain: 0.4 }
    ],
    filter: {
      frequency: 1600,
      q: 0.6,
      envelope: 0.8,
      attack: 1.2,
      decay: 2,
      sustain: 0.6,
      release: 1.5,
      keyTrack: 0.3
    },
    amp: { attack: 0.7, decay: 1, sustain: 0.9, release: 1.6 },
    gain: 0.14
  },
  warmPad: {
    category: 'synth',
    engine: 'synth',
    oscillators: [
      { wave: 'sawtooth', unison: 2, spread: 14, width: 0.7 },
      { wave: 'triangle', octave: -1, gain: 0.6 }
    ],
    filter: { frequency: 800, q: 0.9, envelope: 1, attack: 1.2, decay: 2.5, sustain: 0.5, release: 2, keyTrack: 0.4 },
    amp: { attack: 0.9, decay: 1, sustain: 0.9, release: 2.2 },
    vibrato: { rate: 0.35, depth: 5 },
    gain: 0.22
  },
  pluck: {
    category: 'synth',
    engine: 'synth',
    oscillators: [
      { wave: 'sawtooth', unison: 3, spread: 18, width: 0.6 },
      { wave: 'square', octave: -1, gain: 0.35 }
    ],
    filter: {
      frequency: 380,
      q: 2.2,
      envelope: 4.2,
      decay: 0.2,
      sustain: 0,
      release: 0.2,
      keyTrack: 0.6,
      velocity: 0.6
    },
    amp: { attack: 0.002, decay: 0.45, sustain: 0, release: 0.25 },
    gain: 0.3
  },
  acid: {
    category: 'bass',
    engine: 'synth',
    // A 303-style voice: one saw into a resonant 24 dB filter whose envelope does the talking, then
    // overdrive, which is what makes an acid line bite rather than whistle.
    oscillators: [{ wave: 'sawtooth' }, { wave: 'sine', octave: -1, gain: 0.35 }],
    filter: {
      frequency: 260,
      q: 15,
      slope: 24,
      envelope: 4,
      decay: 0.24,
      sustain: 0.05,
      release: 0.08,
      keyTrack: 0.3,
      velocity: 1.6
    },
    amp: { attack: 0.002, decay: 0.3, sustain: 0.7, release: 0.06 },
    glide: 0.07,
    velocity: 0.45,
    body: { drive: 3.4 },
    gain: 0.26
  },
  subBass: {
    category: 'bass',
    engine: 'synth',
    oscillators: [{ wave: 'sine' }, { wave: 'triangle', gain: 0.2 }],
    amp: { attack: 0.006, decay: 0.1, sustain: 1, release: 0.08 },
    body: { drive: 1.6 },
    velocity: 0.4,
    gain: 0.5
  },
  rollingBass: {
    category: 'bass',
    engine: 'synth',
    oscillators: [
      { wave: 'sawtooth', unison: 2, spread: 10 },
      { wave: 'sine', octave: -1, gain: 0.6 }
    ],
    filter: { frequency: 280, q: 1.2, envelope: 2.6, decay: 0.12, sustain: 0.15, release: 0.05, keyTrack: 0.4 },
    amp: { attack: 0.002, decay: 0.16, sustain: 0.6, release: 0.05 },
    body: { drive: 1.8 },
    gain: 0.34
  },
  reeseBass: {
    category: 'bass',
    engine: 'synth',
    oscillators: [
      { wave: 'sawtooth', unison: 2, spread: 26, width: 0.3 },
      { wave: 'sine', octave: -1, gain: 0.7 }
    ],
    filter: { frequency: 520, q: 1.5, slope: 24, envelope: 0.6, decay: 0.5, sustain: 0.5, keyTrack: 0.3 },
    amp: { attack: 0.01, decay: 0.2, sustain: 0.9, release: 0.1 },
    body: { drive: 2.2 },
    gain: 0.3
  },
  houseBass: {
    category: 'bass',
    engine: 'synth',
    oscillators: [
      { wave: 'square', gain: 0.6 },
      { wave: 'sawtooth', gain: 0.5 },
      { wave: 'sine', octave: -1, gain: 0.5 }
    ],
    filter: {
      frequency: 420,
      q: 1.6,
      envelope: 2.2,
      decay: 0.22,
      sustain: 0.25,
      release: 0.08,
      keyTrack: 0.4,
      velocity: 0.5
    },
    amp: { attack: 0.003, decay: 0.25, sustain: 0.7, release: 0.07 },
    body: { drive: 1.6 },
    gain: 0.32
  },
  squareLead: {
    category: 'synth',
    engine: 'synth',
    oscillators: [
      { wave: 'square', unison: 2, spread: 8, width: 0.3 },
      { wave: 'sawtooth', octave: 1, gain: 0.2 }
    ],
    filter: { frequency: 2600, q: 1, envelope: 1, decay: 0.3, sustain: 0.5, keyTrack: 0.5 },
    amp: { attack: 0.01, decay: 0.2, sustain: 0.85, release: 0.2 },
    vibrato: { rate: 5.6, depth: 12, delay: 0.25 },
    glide: 0.05,
    gain: 0.16
  },
  stab: {
    category: 'synth',
    engine: 'synth',
    oscillators: [
      { wave: 'sawtooth', unison: 2, spread: 12, width: 0.5 },
      { wave: 'square', gain: 0.3 }
    ],
    filter: { frequency: 650, q: 3, envelope: 2.2, decay: 0.28, sustain: 0, release: 0.2, keyTrack: 0.4 },
    amp: { attack: 0.003, decay: 0.35, sustain: 0, release: 0.25 },
    gain: 0.22
  },
  arpSynth: {
    category: 'synth',
    engine: 'synth',
    oscillators: [
      { wave: 'sawtooth', unison: 2, spread: 10, width: 0.5 },
      { wave: 'pulse25', gain: 0.4 }
    ],
    filter: { frequency: 900, q: 3, envelope: 2.5, decay: 0.15, sustain: 0.1, release: 0.1, keyTrack: 0.5 },
    amp: { attack: 0.002, decay: 0.2, sustain: 0.3, release: 0.12 },
    gain: 0.24
  },
  organ: {
    category: 'keys',
    engine: 'synth',
    // Drawbar-style harmonics: 16', 8', 5 1/3', 4', 2 2/3', 2'... the classic house organ.
    oscillators: [{ wave: [1, 1, 0.5, 0.65, 0, 0.3, 0, 0.25] }],
    amp: { attack: 0.006, decay: 0.1, sustain: 1, release: 0.08 },
    velocity: 0.3,
    gain: 0.17
  }
};

const ORCHESTRA = {
  strings: {
    category: 'orchestral',
    engine: 'synth',
    oscillators: [{ wave: 'sawtooth', unison: 5, spread: 16, width: 0.7 }],
    noise: { gain: 0.035, filterType: 'bandpass', frequency: 3200, q: 0.8, attack: 0.1, sustain: 0.4, release: 0.3 },
    filter: {
      frequency: 2400,
      q: 0.5,
      envelope: 0.6,
      attack: 0.3,
      decay: 1,
      sustain: 0.6,
      release: 0.5,
      keyTrack: 0.6
    },
    amp: { attack: 0.22, decay: 0.5, sustain: 0.9, release: 0.55 },
    vibrato: { rate: 5.3, depth: 9, delay: 0.25, fadeIn: 0.4 },
    body: { filters: STRING_BODY },
    gain: 0.15
  },
  funkGuitar: {
    category: 'orchestral',
    engine: 'rendered',
    model: 'pluck',
    brightness: 0.75,
    decay: 0.5,
    pickPosition: 0.1,
    maxSeconds: 0.8,
    damped: true,
    release: 0.04,
    layers: 3,
    body: {
      filters: [
        { type: 'highpass', frequency: 180, q: 0.7 },
        { type: 'peaking', frequency: 2200, q: 1, gain: 4 }
      ]
    },
    gain: 0.4
  },
  /** Strings plucked with the fingertips over the sound hole: the air and the top of a wooden box ring with them. */
  nylonGuitar: {
    category: 'orchestral',
    engine: 'rendered',
    model: 'pluck',
    brightness: 0.2,
    decay: 1.9,
    pickPosition: 0.3,
    maxSeconds: 3,
    damped: true,
    release: 0.45,
    layers: 3,
    body: {
      filters: [
        { type: 'peaking', frequency: 110, q: 1.5, gain: 3 },
        { type: 'peaking', frequency: 210, q: 1.5, gain: 4 },
        { type: 'peaking', frequency: 420, q: 2, gain: 2 },
        { type: 'lowpass', frequency: 1900, q: 0.5 }
      ]
    },
    gain: 0.4
  },
  flute: {
    category: 'orchestral',
    engine: 'synth',
    oscillators: [{ wave: [1, 0.25, 0.12, 0.05, 0.02] }],
    noise: {
      gain: 0.07,
      filterType: 'bandpass',
      frequency: 2500,
      q: 0.8,
      attack: 0.02,
      decay: 0.15,
      sustain: 0.35,
      release: 0.1
    },
    amp: { attack: 0.06, decay: 0.2, sustain: 0.85, release: 0.15 },
    vibrato: { rate: 5, depth: 12, delay: 0.3, fadeIn: 0.3 },
    gain: 0.3
  },
  brass: {
    category: 'orchestral',
    engine: 'synth',
    oscillators: [{ wave: 'sawtooth', unison: 3, spread: 10, width: 0.5 }],
    filter: {
      frequency: 1100,
      q: 0.8,
      envelope: 1.5,
      attack: 0.06,
      decay: 0.3,
      sustain: 0.6,
      release: 0.25,
      keyTrack: 0.5,
      velocity: 1
    },
    amp: { attack: 0.04, decay: 0.3, sustain: 0.85, release: 0.25 },
    pitch: { amount: -0.4, decay: 0.06 },
    gain: 0.2
  },
  choir: {
    category: 'orchestral',
    engine: 'synth',
    oscillators: [{ wave: 'sawtooth', unison: 5, spread: 14, width: 0.6 }],
    noise: { gain: 0.02, filterType: 'highpass', frequency: 5000, attack: 0.3, sustain: 0.5, release: 0.6 },
    amp: { attack: 0.35, decay: 0.5, sustain: 0.9, release: 0.8 },
    vibrato: { rate: 5, depth: 10, delay: 0.2, fadeIn: 0.5 },
    body: { formants: CHOIR_AH_FORMANTS },
    gain: 0.7
  }
};

const KEYS_AND_MALLETS = {
  piano: {
    category: 'keys',
    engine: 'rendered',
    model: 'piano',
    layers: 3,
    damped: true,
    release: 0.35,
    stereoSpread: 0.5,
    gain: 0.55
  },
  electricPiano: {
    category: 'keys',
    engine: 'fm',
    modulatorRatio: 1,
    index: 1.6,
    indexDecay: 1,
    indexSustain: 0.15,
    tine: { ratio: 14, index: 0.5, decay: 0.08 },
    amp: { attack: 0.002, decay: 2.2, sustain: 0.25, release: 0.5 },
    detune: 6,
    gain: 0.32
  },
  fmBell: {
    category: 'mallets',
    engine: 'fm',
    modulatorRatio: 3.5,
    index: 3,
    indexDecay: 2,
    indexSustain: 0,
    amp: { attack: 0.002, decay: 3, sustain: 0, release: 1.5 },
    detune: 4,
    gain: 0.2
  },
  fmBass: {
    category: 'bass',
    engine: 'fm',
    modulatorRatio: 1,
    index: 3,
    indexDecay: 0.25,
    indexSustain: 0.2,
    amp: { attack: 0.002, decay: 0.4, sustain: 0.7, release: 0.06 },
    body: { drive: 1.5 },
    gain: 0.36
  },
  celesta: {
    category: 'mallets',
    engine: 'rendered',
    model: 'modal',
    modes: [
      { ratio: 1, amplitude: 1, decay: 2.2 },
      { ratio: 2, amplitude: 0.35, decay: 0.9 },
      { ratio: 3, amplitude: 0.12, decay: 0.5 },
      { ratio: 4.1, amplitude: 0.08, decay: 0.3 }
    ],
    strike: { amplitude: 0.05, decay: 0.01, cutoffRatio: 6 },
    layers: 3,
    gain: 0.4
  },
  glockenspiel: {
    category: 'mallets',
    engine: 'rendered',
    model: 'modal',
    modes: [
      { ratio: 1, amplitude: 1, decay: 3 },
      { ratio: 2.76, amplitude: 0.4, decay: 1.2 },
      { ratio: 5.4, amplitude: 0.25, decay: 0.6 },
      { ratio: 8.93, amplitude: 0.12, decay: 0.35 }
    ],
    strike: { amplitude: 0.08, decay: 0.008, cutoffRatio: 5 },
    layers: 3,
    gain: 0.32
  },
  marimba: {
    category: 'mallets',
    engine: 'rendered',
    model: 'modal',
    modes: [
      { ratio: 1, amplitude: 1, decay: 1.1 },
      { ratio: 3.99, amplitude: 0.35, decay: 0.35 },
      { ratio: 9.14, amplitude: 0.1, decay: 0.12 }
    ],
    strike: { amplitude: 0.12, decay: 0.015, cutoffRatio: 3 },
    layers: 3,
    gain: 0.5
  },
  vibraphone: {
    category: 'mallets',
    engine: 'rendered',
    model: 'modal',
    modes: [
      { ratio: 1, amplitude: 1, decay: 4 },
      { ratio: 3.98, amplitude: 0.25, decay: 1 },
      { ratio: 9.13, amplitude: 0.06, decay: 0.3 }
    ],
    strike: { amplitude: 0.05, decay: 0.01, cutoffRatio: 4 },
    damped: true,
    release: 0.6,
    layers: 3,
    gain: 0.42
  },
  kalimba: {
    category: 'mallets',
    engine: 'rendered',
    model: 'modal',
    modes: [
      { ratio: 1, amplitude: 1, decay: 1.8 },
      { ratio: 5.9, amplitude: 0.3, decay: 0.25 },
      { ratio: 12, amplitude: 0.1, decay: 0.1 }
    ],
    strike: { amplitude: 0.06, decay: 0.01, cutoffRatio: 4 },
    layers: 3,
    gain: 0.45
  }
};

const DRUMS = {
  kick: {
    category: 'drums',
    engine: 'drum',
    kind: 'kick',
    startFrequency: 180,
    endFrequency: 50,
    pitchDecay: 0.05,
    hold: 0.02,
    decay: 0.42,
    click: 0.3,
    drive: 1.8,
    gain: 0.9
  },
  technoKick: {
    category: 'drums',
    engine: 'drum',
    kind: 'kick',
    startFrequency: 230,
    endFrequency: 46,
    pitchDecay: 0.045,
    hold: 0.04,
    decay: 0.5,
    click: 0.45,
    drive: 4,
    gain: 0.85
  },
  /** Short and snappy, with the hard click of a 909. */
  punchKick: {
    category: 'drums',
    engine: 'drum',
    kind: 'kick',
    startFrequency: 290,
    endFrequency: 54,
    pitchDecay: 0.028,
    hold: 0.03,
    decay: 0.3,
    click: 0.8,
    clickFrequency: 5000,
    drive: 2.4,
    gain: 0.95
  },
  /** Deep and round: it pushes rather than hits. */
  deepKick: {
    category: 'drums',
    engine: 'drum',
    kind: 'kick',
    startFrequency: 150,
    endFrequency: 43,
    pitchDecay: 0.06,
    hold: 0.05,
    decay: 0.55,
    click: 0.2,
    drive: 2.6,
    gain: 0.95
  },
  /** Overdriven until its tail growls. */
  rawKick: {
    category: 'drums',
    engine: 'drum',
    kind: 'kick',
    startFrequency: 340,
    endFrequency: 48,
    pitchDecay: 0.06,
    hold: 0.05,
    decay: 0.42,
    click: 0.5,
    drive: 11,
    gain: 0.72
  },
  /** The hardstyle kick: a knock and a long, singing tail. */
  hardKick: {
    category: 'drums',
    engine: 'drum',
    kind: 'hardKick',
    wave: 'sine',
    punch: 9,
    pitchDecay: 0.07,
    drive: 9,
    middleFrequency: 400,
    middleGain: 16,
    secondDrive: 12,
    brightness: 9000,
    tailLevel: 0.7,
    longest: 0.45,
    gain: 0.6
  },
  /** More body and less edge, for under a melody. */
  roundHardKick: {
    category: 'drums',
    engine: 'drum',
    kind: 'hardKick',
    wave: 'sine',
    punch: 7,
    pitchDecay: 0.07,
    drive: 6,
    middleFrequency: 250,
    middleGain: 12,
    secondDrive: 8,
    brightness: 7000,
    tailLevel: 0.8,
    longest: 0.45,
    gain: 0.6
  },
  /** Torn to pieces: the tail is mostly distortion. */
  crunchHardKick: {
    category: 'drums',
    engine: 'drum',
    kind: 'hardKick',
    wave: 'sine',
    punch: 11,
    pitchDecay: 0.09,
    drive: 18,
    middleFrequency: 700,
    middleGain: 20,
    secondDrive: 24,
    brightness: 11000,
    tailLevel: 0.7,
    longest: 0.45,
    gain: 0.5
  },
  /** A tail that rasps like a saw, as in the newest raw tracks. */
  sawHardKick: {
    category: 'drums',
    engine: 'drum',
    kind: 'hardKick',
    wave: 'sawtooth',
    punch: 10,
    pitchDecay: 0.08,
    drive: 10,
    middleFrequency: 900,
    middleGain: 18,
    secondDrive: 22,
    brightness: 10000,
    tailLevel: 0.7,
    longest: 0.45,
    gain: 0.5
  },
  kick808: {
    category: 'drums',
    engine: 'drum',
    kind: 'kick',
    startFrequency: 120,
    endFrequency: 42,
    pitchDecay: 0.06,
    hold: 0.05,
    decay: 1,
    click: 0.15,
    drive: 2.2,
    gain: 0.9
  },
  softKick: {
    category: 'drums',
    engine: 'drum',
    kind: 'kick',
    startFrequency: 120,
    endFrequency: 48,
    pitchDecay: 0.04,
    hold: 0.01,
    decay: 0.3,
    click: 0.1,
    drive: 1,
    gain: 0.8
  },
  snare: {
    category: 'drums',
    engine: 'drum',
    kind: 'snare',
    tone: 185,
    toneDecay: 0.1,
    toneLevel: 0.6,
    noiseLowCut: 1500,
    noiseDecay: 0.2,
    noiseLevel: 0.8,
    gain: 0.6
  },
  clap: { category: 'drums', engine: 'drum', kind: 'clap', frequency: 1150, bursts: 4, decay: 0.2, gain: 0.7 },
  closedHat: {
    category: 'drums',
    engine: 'drum',
    kind: 'metal',
    tune: 1,
    frequency: 10000,
    lowCut: 7000,
    decay: 0.05,
    metalLevel: 0.9,
    noiseLevel: 0.25,
    gain: 0.35
  },
  openHat: {
    category: 'drums',
    engine: 'drum',
    kind: 'metal',
    tune: 1,
    frequency: 10000,
    lowCut: 7000,
    decay: 0.32,
    metalLevel: 0.8,
    noiseLevel: 0.3,
    gain: 0.28
  },
  ride: {
    category: 'drums',
    engine: 'drum',
    kind: 'metal',
    tune: 0.62,
    frequency: 6500,
    lowCut: 4000,
    decay: 1.3,
    metalLevel: 0.6,
    noiseLevel: 0.2,
    gain: 0.2
  },
  crash: {
    category: 'drums',
    engine: 'drum',
    kind: 'metal',
    tune: 0.8,
    frequency: 8000,
    lowCut: 3500,
    decay: 2.2,
    metalLevel: 0.4,
    noiseLevel: 0.8,
    attack: 0.002,
    gain: 0.3
  },
  tom: { category: 'drums', engine: 'drum', kind: 'tom', midi: 45, pitchDrop: 1.6, decay: 0.45, gain: 0.7 },
  rim: {
    category: 'drums',
    engine: 'drum',
    kind: 'noise',
    filterType: 'bandpass',
    frequency: 2500,
    q: 2,
    decay: 0.03,
    tone: 1700,
    toneDecay: 0.025,
    gain: 0.45
  },
  shaker: {
    category: 'drums',
    engine: 'drum',
    kind: 'noise',
    filterType: 'bandpass',
    frequency: 7000,
    q: 1,
    attack: 0.012,
    decay: 0.07,
    gain: 0.3
  },
  cowbell: { category: 'drums', engine: 'drum', kind: 'cowbell', tune: 1, decay: 0.25, gain: 0.3 },
  breakKick: {
    category: 'drums',
    engine: 'drum',
    kind: 'kick',
    startFrequency: 165,
    endFrequency: 56,
    pitchDecay: 0.035,
    hold: 0.01,
    decay: 0.28,
    click: 0.55,
    clickFrequency: 4500,
    drive: 2.6,
    gain: 0.85
  },
  breakSnare: {
    category: 'drums',
    engine: 'drum',
    kind: 'snare',
    tone: 215,
    toneDecay: 0.08,
    toneLevel: 0.55,
    noiseLowCut: 1900,
    noiseDecay: 0.17,
    noiseLevel: 0.95,
    gain: 0.6
  },
  conga: { category: 'drums', engine: 'drum', kind: 'tom', midi: 62, pitchDrop: 1.15, decay: 0.25, gain: 0.5 },
  tambourine: {
    category: 'drums',
    engine: 'drum',
    kind: 'metal',
    tune: 1.6,
    frequency: 9000,
    lowCut: 6000,
    decay: 0.15,
    metalLevel: 0.5,
    noiseLevel: 0.6,
    attack: 0.004,
    gain: 0.25
  }
};

const FX = {
  riser: { category: 'fx', engine: 'fx', effect: 'riser', from: 300, to: 9000, q: 3, gain: 0.3 },
  /** A riser chopped into pulses that speed up. */
  pulseRiser: { category: 'fx', engine: 'fx', effect: 'riser', from: 500, to: 7000, q: 2, pulse: [4, 18], gain: 0.4 },
  downlifter: { category: 'fx', engine: 'fx', effect: 'downlifter', from: 200, to: 6000, q: 2, gain: 0.25 },
  impact: {
    category: 'fx',
    engine: 'fx',
    effect: 'impact',
    startFrequency: 90,
    endFrequency: 32,
    decay: 2.5,
    gain: 0.7
  },
  reverseCymbal: { category: 'fx', engine: 'fx', effect: 'reverseCymbal', gain: 0.22 },
  pitchRiser: { category: 'fx', engine: 'fx', effect: 'pitchRiser', gain: 0.25 }
};

export const INSTRUMENT_PRESETS = { ...SYNTHS, ...ORCHESTRA, ...KEYS_AND_MALLETS, ...DRUMS, ...FX };
