/*
 * What jazz is made of: its instruments and channels, the form of the song, the rhythms of the band, and the ranges that
 * they play in. jazz.js and jazz-v2.js compose with these.
 */

import { INSTRUMENT_PRESETS } from '../instruments/presets.js';

export const BARS_PER_CHORD = 1;
/** Where the second eighth of a beat falls: a triplet late, which is what swings. */
export const OFFBEAT = 2 / 3;

export const FORM = [
  { name: 'head', bars: 16 },
  { name: 'solo', bars: 32 },
  { name: 'breakdown', bars: 16 },
  { name: 'solo', bars: 16 },
  { name: 'head', bars: 16 }
];
/** About a minute, for the demo. The rounds of an endless song take these in turn. The progressions last eight bars. */
export const SHORT_FORMS = [
  [
    { name: 'head', bars: 8 },
    { name: 'solo', bars: 8 },
    { name: 'breakdown', bars: 8 },
    { name: 'head', bars: 8 }
  ],
  [
    { name: 'head', bars: 8 },
    { name: 'breakdown', bars: 8 },
    { name: 'solo', bars: 16 }
  ],
  [
    { name: 'head', bars: 8 },
    { name: 'solo', bars: 16 },
    { name: 'breakdown', bars: 8 }
  ],
  [
    { name: 'solo', bars: 8 },
    { name: 'breakdown', bars: 8 },
    { name: 'solo', bars: 8 },
    { name: 'head', bars: 8 }
  ]
];

/** Patterns of this genre have one character per swung eighth, eight in a bar. */
export const RIDES = ['X.xoX.xo', 'X.xoX.x.', 'X.x.X.xo'];
export const HAT_FOOT = '..x...x.';
/** Brushes that sweep the snare on every beat and lean on the backbeat. */
export const BRUSHES = 'o.x.o.x.';
/** Now and then the drummer answers the soloist. */
export const SNARE_COMMENTS = ['...g....', '.....g.g', '.g...g..', '........', '.......o'];
/** So soft that it is felt rather than heard. */
export const FEATHERED_KICK = 'g.g.g.g.';

/** Two bars of chords each: they fall between the notes of the melody rather than under them. */
export const COMPING = [
  'X..x.... ...x....',
  '...X.... X..x....',
  'X....x.. ...x..x.',
  '.x....X. .x......',
  'X..x.... .x....x.'
];
export const COMP_BEATS = 0.55;
/** The thumb of a guitarist goes over the strings one by one. */
export const STRUM_BEATS = 0.03;
export const BREAKDOWN_CHORD_VELOCITY = 0.55;
export const COMP_CHANNELS = ['pianoComp', 'guitarComp', 'keysComp'];
/** The soloists of a song. Nearly every band has a horn, and the vibraphone is the horns' most frequent partner. */
export const FRONT_LINES = [
  ['vibesSolo', 'trumpetSolo'],
  ['vibesSolo', 'saxSolo'],
  ['trumpetSolo', 'saxSolo'],
  ['pianoSolo', 'trumpetSolo'],
  ['guitarSolo', 'saxSolo'],
  ['vibesSolo']
];
/** They tie their notes together on one breath; gaps made them sound detached from the band. */
export const HORNS = ['trumpetSolo', 'saxSolo'];
export const LONGEST_TIED_BEATS = 3;
/**
 * A note of the theme that a horn holds for this long ends in a pickup to the next one: held alone it was dull. Only the
 * last note of a phrase is this long. In the middle of one the pickup played what the theme went on with, to and fro.
 */
export const PICKUP_FROM_BEATS = LONGEST_TIED_BEATS;
export const PICKUP_VELOCITY = 0.6;
/** Notes closer than this are on the same breath, and the second one is slurred from the first. */
export const SLUR_GAP_BEATS = 0.05;
export const SLUR_SECONDS = 0.045;
/** Which chords go with which soloist: nobody accompanies on the instrument that they solo on. */
export const SAME_PLAYER = { pianoSolo: 'pianoComp', guitarSolo: 'guitarComp' };

/** E1 to B2: the lowest string of a double bass and up. */
export const BASS_RANGE = { low: 28, high: 47 };
export const WALK_SHARE = 0.92;
/** The last beat of a bar leans towards the next root from a semitone below or above. */
export const APPROACHES = [-1, 1];

/** Two-bar rhythms of the solo. Every one of them ends in a rest, which is where the comping answers. */
export const SOLO_RHYTHMS = [
  'x.xx.x.. X.......',
  '..xxx.x. ..X.....',
  'X..x.xx. x.......',
  '.xx.x..x X.......',
  'x.x.xxx. ..X.....',
  '...xx.x. x..X....'
];
export const SOLO_RHYTHM_BARS = 2;
/** The soloist breathes: some of the phrases are left out. */
export const SOLO_REST_CHANCE = 0.2;
/** How many notes of the scale a line moves at a time: mostly the next one. */
export const SOLO_STEPS = [1, 1, 1, 1, 2];
export const TURN_CHANCE = 0.3;
export const LONGEST_SOLO_BEATS = 1.5;
export const LONGEST_HORN_ENDING_BEATS = 2.5;
/** C4 to A5 would be a bright solo; this one stays in the warm middle, G3 to D5. */
export const SOLO_RANGE = { low: 55, high: 74 };
/** How high the thirds of a solo may climb: it begins low, tells its story and comes down again. */
export const SOLO_PEAKS = [67, SOLO_RANGE.high, 70];
/**
 * The chords change in every bar, and a theme that kept to the same place in each of them leapt up and down by sixths and
 * sevenths, which sounded odd on the trumpet. Saving a leap of more than a fourth is worth another note of the chord.
 */
export const HEAD_PLACEMENT = { range: { low: 55, high: 70 }, otherNoteCost: 25 };

export const EFFECT_MOVES = {
  vibesSolo: { vibrato: 1, longReverb: 0.4, delay: 0.3 },
  pianoSolo: { longReverb: 0.4 },
  guitarSolo: { vibrato: 0.8, longReverb: 0.4, delay: 0.3 },
  trumpetSolo: { vibrato: 0.8, longReverb: 0.4, delay: 0.3 },
  saxSolo: { vibrato: 0.8, longReverb: 0.4 },
  keysComp: { vibrato: 0.8 }
};
export const EFFECT_MOVE_CHANCE = 0.35;
/** Attack and release in seconds: the touch of the players, so the ranges are narrow. */
export const ENVELOPE_MOVES = {
  pianoComp: { release: [0.2, 0.7] },
  guitarComp: { release: [0.15, 0.6] },
  keysComp: { release: [0.3, 0.8] }
};

/** The body of a double bass: wood around 100 Hz, and hardly any string noise. */
const DOUBLE_BASS = {
  engine: 'rendered',
  model: 'pluck',
  brightness: 0.12,
  decay: 1.1,
  pickPosition: 0.28,
  maxSeconds: 2.5,
  damped: true,
  release: 0.09,
  layers: 2,
  stereoSpread: 0,
  body: {
    filters: [
      { type: 'lowshelf', frequency: 120, gain: 8 },
      { type: 'lowpass', frequency: 400, q: 0.6 }
    ]
  },
  gain: 0.7
};
/** A hollow-body guitar with its tone knob turned down, played with the thumb: the wood is heard more than the string. */
const JAZZ_GUITAR = {
  ...INSTRUMENT_PRESETS.funkGuitar,
  brightness: 0.2,
  decay: 1.8,
  pickPosition: 0.36,
  maxSeconds: 3,
  release: 0.25,
  body: {
    filters: [
      { type: 'peaking', frequency: 210, q: 1.2, gain: 4 },
      { type: 'peaking', frequency: 480, q: 1, gain: 3 },
      { type: 'lowpass', frequency: 2200, q: 0.5 }
    ]
  }
};
/**
 * The guitar that accompanies: an acoustic one played with the fingertips. Every chord has the same dark tone, however
 * hard it is hit, since a brighter one for the accents was heard as sharp and synthetic.
 */
const COMP_GUITAR = {
  ...INSTRUMENT_PRESETS.nylonGuitar,
  brightness: 0.12,
  pickPosition: 0.4,
  layers: 1,
  body: {
    filters: [
      { type: 'peaking', frequency: 110, q: 1.2, gain: 4 },
      { type: 'peaking', frequency: 220, q: 1.2, gain: 4 },
      { type: 'lowpass', frequency: 1300, q: 0.5 }
    ]
  }
};
/**
 * A trumpet played as softly and darkly as a flugelhorn. The harmonics open slowly with the breath, which is heard around
 * the note, and the vibrato only comes on notes that are held. More overtones than this sounded sharp and synthetic.
 */
const TRUMPET = {
  engine: 'synth',
  oscillators: [{ wave: [1, 0.8, 0.5, 0.3, 0.17, 0.1, 0.06, 0.03] }],
  noise: { gain: 0.1, filterType: 'bandpass', frequency: 1300, q: 0.5, attack: 0.02, decay: 0.12, sustain: 0.4 },
  filter: {
    frequency: 480,
    q: 0.5,
    envelope: 1.1,
    velocity: 0.5,
    attack: 0.1,
    decay: 0.35,
    sustain: 0.65,
    release: 0.3,
    keyTrack: 0.6
  },
  amp: { attack: 0.06, decay: 0.35, sustain: 0.8, release: 0.4 },
  pitch: { amount: -0.3, decay: 0.08 },
  vibrato: { rate: 5.2, depth: 18, delay: 0.2, fadeIn: 0.3 },
  body: {
    filters: [
      { type: 'peaking', frequency: 600, q: 0.8, gain: 2 },
      { type: 'lowpass', frequency: 1300, q: 0.5 }
    ]
  },
  gain: 0.3
};
/**
 * A tenor saxophone close to the microphone: a full low end, a reed that buzzes a little, much more breath than in a
 * trumpet, and notes that are scooped up from below.
 */
const TENOR_SAX = {
  engine: 'synth',
  oscillators: [{ wave: [1, 0.85, 0.55, 0.6, 0.38, 0.22, 0.25, 0.14, 0.1, 0.08, 0.06, 0.04] }],
  noise: { gain: 0.1, filterType: 'bandpass', frequency: 1600, q: 0.5, attack: 0.015, decay: 0.12, sustain: 0.4 },
  filter: {
    frequency: 560,
    q: 0.7,
    envelope: 0.9,
    attack: 0.035,
    decay: 0.3,
    sustain: 0.6,
    release: 0.28,
    keyTrack: 0.4
  },
  amp: { attack: 0.045, decay: 0.3, sustain: 0.8, release: 0.28 },
  pitch: { amount: -0.4, decay: 0.1 },
  vibrato: { rate: 4.8, depth: 20, delay: 0.25, fadeIn: 0.3 },
  body: {
    drive: 1.2,
    filters: [
      { type: 'peaking', frequency: 550, q: 1, gain: 4 },
      { type: 'peaking', frequency: 1300, q: 1.2, gain: 3 },
      { type: 'lowpass', frequency: 1800, q: 0.5 }
    ]
  },
  gain: 0.3
};
/** A sweep of wire over a drum skin instead of a hit. */
const BRUSH = {
  engine: 'drum',
  kind: 'noise',
  filterType: 'bandpass',
  frequency: 3200,
  q: 0.6,
  attack: 0.03,
  decay: 0.13,
  gain: 0.3
};

/** The looseness of players who listen to each other, in beats. */
const LOOSE = 0.015;
/** Off until a move turns it up (see EFFECT_MOVES), except on the vibraphone, whose motor always runs a little. */
const VIBRATO = { type: 'vibrato', mix: 0 };
const COMP_CHANNEL = { reverb: 0.5, highpass: 160, pan: -0.25, humanize: LOOSE, inserts: [VIBRATO] };
const SOLO_CHANNEL = {
  reverb: 0.55,
  delay: 0.1,
  highpass: 140,
  pan: 0.15,
  humanize: LOOSE,
  inserts: [VIBRATO]
};

/** Horns stand further back in the room, so that their notes melt into it. */
const HORN_CHANNEL = { ...SOLO_CHANNEL, reverb: 0.75, delay: 0.16 };

export const CHANNELS = {
  bass: { instrument: DOUBLE_BASS, volume: 4, reverb: 0.18, highpass: 35, humanize: 0.008 },
  ride: { instrument: 'ride', volume: 10, pan: 0.25, reverb: 0.25, humanize: 0.008 },
  hatFoot: { instrument: 'closedHat', volume: 8, pan: -0.2, reverb: 0.1 },
  brushes: { instrument: BRUSH, volume: 3, pan: -0.05, reverb: 0.25 },
  snare: { instrument: 'snare', volume: -3, reverb: 0.3, humanize: LOOSE },
  kick: { instrument: 'softKick', volume: -5 },
  crash: { instrument: 'crash', volume: -2, reverb: 0.3 },
  pianoComp: { instrument: 'piano', volume: -3, ...COMP_CHANNEL },
  // An acoustic guitar has no vibrato on its chords, and its wood is heard lower than the other accompaniments reach.
  guitarComp: { instrument: COMP_GUITAR, volume: -1, ...COMP_CHANNEL, highpass: 90, inserts: [] },
  keysComp: { instrument: 'electricPiano', volume: -7, ...COMP_CHANNEL },
  vibesSolo: { instrument: 'vibraphone', volume: -1, ...SOLO_CHANNEL, inserts: [{ ...VIBRATO, mix: 0.35 }] },
  pianoSolo: { instrument: 'piano', volume: 4, ...SOLO_CHANNEL },
  guitarSolo: { instrument: JAZZ_GUITAR, volume: 5, ...SOLO_CHANNEL },
  trumpetSolo: { instrument: TRUMPET, volume: -2, ...HORN_CHANNEL },
  saxSolo: { instrument: TENOR_SAX, volume: -4.5, ...HORN_CHANNEL }
};
