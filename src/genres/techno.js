/*
 * Driving techno in the DJ-friendly form of 16- and 32-bar blocks:
 *   intro → groove → acid → breakdown → peak → groove 2 → outro
 * Minor or Phrygian, 128–134 bpm, harmony moving only every four bars. The interest comes from
 * evolving loops: a distorted kick with rumble underneath, polyrhythmic percussion, a snarling 303-style
 * acid line over the chord's own notes that leaves its rhythm for another and comes back while its filter sweeps, a
 * rolling, driving or metallic bass that takes its place or turns with it, a
 * distorted reese bass growling between the kicks, and dub chord stabs echoing through the delay.
 */

import { PROGRESSIONS, chordAt, chordTimeline, diatonicSevenths, notesAt, voiceTimeline } from '../compose/harmony.js';
import { addAcidLine, createAcidRhythms } from '../compose/acid.js';
import { addBassPhrases } from '../compose/bass-phrases.js';
import { ROLLS, addBuildUp, createBuildUps } from '../compose/build-ups.js';
import { BREAKBEATS, addBreakbeat } from '../compose/breakbeats.js';
import { addEffectMoves } from '../compose/effect-moves.js';
import { addGaps } from '../compose/gaps.js';
import { LEAD_GATE_MOTIONS, createKnobMotion } from '../compose/gate.js';
import { HOOK_MOODS, addLead, createHook } from '../compose/lead.js';
import { addRateArp } from '../compose/rate-arp.js';
import { INSTRUMENT_PRESETS } from '../instruments/presets.js';
import { parsePattern } from '../music/notation.js';
import {
  startGenreSong,
  sectionsNamed,
  addNotes,
  chordsIn,
  addRumble,
  repeatProgression,
  rootInRange
} from '../compose/arrangement.js';

const BEATS_PER_BAR = 4;
const BARS_PER_CHORD = 4;
/** Without a beat the harmony carries the music, so it moves twice as fast. */
const AMBIENT_BARS_PER_CHORD = 2;
const SEMITONES_PER_OCTAVE = 12;
const STEP_BEATS = 0.25;
const RUMBLE_LOW = 31;
/**
 * Acid filter sweeps per section, as multiples of the preset's cutoff: [start, end]. Groove 2 closes the
 * filter again towards the outro. The acid line first enters in the second half of the groove, filter
 * almost shut.
 */
const ACID_SWEEPS = {
  groove: [0.45, 0.9],
  acid: [0.7, 3.5],
  breakdown: [1, 2.2],
  peak: [0.9, 6],
  groove2: [3, 0.8]
};
const ACID_ENTRY_BARS = { groove: 16 };
/** The stabs join halfway through the groove. */
const STAB_ENTRY_SHARE = 0.5;
/** The sections where a chopped Amen-style break runs over the straight kick. */
const BREAK_SECTIONS = ['acid', 'peak'];
const BREAK_CHANNELS = { kick: 'breakKick', snare: 'breakSnare', hat: 'breakHat' };
/** Re-chopped every fourth bar and tuned up a little, as a sampled break sped up to the tempo would be. */
const BREAK_OPTIONS = { variation: BREAKBEATS.amenEdit, variationEvery: 4, pitch: 2 };
/** A round has two of these: one until the peak and another from there on. */
const KICK_CHANNELS = ['kick', 'punchKick', 'deepKick', 'rawKick'];
const LATE_KICK_SECTIONS = ['peak', 'groove2', 'outro'];
/** One of these plays the round's percussion loop. */
const PERCUSSION_CHANNELS = ['rim', 'conga', 'cowbell'];
const STEADY_KICK = 'X...X...X...X...';
/** The sections where the kick may leave its steady four; the intro and the outro stay mixable. */
const KICK_VARIATION_SECTIONS = ['groove', 'acid', 'peak', 'groove2'];
/** Bars where the kick hits twice in a row, clear of the open hats: every fourth bar, and now and then in between. */
const DOUBLE_KICKS = [
  'X..XX...X...X...',
  'X...X...X..XX...',
  'X...X...X...XX..',
  'XX..X...X...X...',
  'X...X..XX...X...'
];
const DOUBLE_KICK_BARS = 4;
const DOUBLE_KICK_CHANCE = 0.3;
/** Fills that end every eighth bar: double kicks on several beats. Like every kick pattern, they never skip a beat. */
const KICK_FILLS = ['X...X...X..XX..X', 'X...X..XX..XXX..', 'X..XX...XX..X..X', 'X...XX..X..XX..X'];
const KICK_FILL_BARS = 8;
/** Tom fills over the last beats of a phrase, as [16th step, MIDI note]: falling, tumbling and galloping. */
const TOM_FILLS = [
  [
    [10, 52],
    [11, 52],
    [12, 48],
    [13, 48],
    [14, 43],
    [15, 40]
  ],
  [
    [8, 50],
    [11, 47],
    [12, 50],
    [14, 45],
    [15, 41]
  ],
  [
    [8, 43],
    [10, 43],
    [11, 47],
    [12, 43],
    [14, 50],
    [15, 52]
  ]
];
/** The open hat answers every kick from halfway to the next one; the other hats leave that step free. */
const OPEN_HATS = '..X...X...X...X.';
/** One beat of closed hats in 32nd notes, at three speeds. The open hat's step in the middle stays free. */
const CLOSED_HAT_BEATS = { slow: 'X.......', rolling: 'g.o...o.', fast: 'xgog.gog' };
const THIRTY_SECOND_BEATS = 0.125;
/** The speeds of the four beats of a bar: steady, or speeding up towards the next bar. */
const CLOSED_HAT_BARS = [
  ['slow', 'slow', 'slow', 'slow'],
  ['rolling', 'rolling', 'rolling', 'rolling'],
  ['fast', 'fast', 'fast', 'fast'],
  ['rolling', 'rolling', 'rolling', 'fast'],
  ['slow', 'slow', 'rolling', 'fast']
];
/** The closed hats change speed this often. */
const CLOSED_HAT_PHRASE_BARS = 2;
/**
 * Where the rhythm leaves something out (see compose/gaps.js): the percussion most often. The kicks, the acid
 * line, the open hat and the snares never do, because they carry the groove.
 */
const RHYTHM_GAPS = {
  reese: { chance: 0.4, gaps: ['beat'] },
  breakHat: { chance: 0.35, gaps: ['beat'] },
  closedHat: { chance: 0.25, gaps: ['beat'] },
  shaker: { chance: 0.35, gaps: ['beat', 'tail'] },
  rim: { chance: 0.4, gaps: ['notes', 'beat'] },
  conga: { chance: 0.4, gaps: ['notes', 'beat'] },
  cowbell: { chance: 0.4, gaps: ['notes', 'beat'] }
};
/** The effects each layer takes turns with, and how far they are turned up (see compose/effect-moves.js). */
const EFFECT_MOVES = {
  acid: { phaser: 0.75, flanger: 0.7, delay: 0.5, longReverb: 0.45 },
  breakSnare: { flanger: 0.75, longReverb: 0.5, delay: 0.4 },
  openHat: { flanger: 0.6, delay: 0.2 },
  clap: { longReverb: 0.4, delay: 0.5 },
  rim: { delay: 0.7, longReverb: 0.5 },
  stab: { delay: 0.85, longReverb: 0.7 },
  pad: { phaser: 0.7, delay: 0.5 },
  sawLead: { delay: 0.7, longReverb: 0.5 },
  squareLead: { phaser: 0.7, delay: 0.75 },
  hooverLead: { flanger: 0.6, longReverb: 0.5 },
  rollingBass: { flanger: 0.6, delay: 0.35 },
  metalBass: { phaser: 0.7, delay: 0.5, longReverb: 0.4 },
  drivingBass: { phaser: 0.6, delay: 0.35 },
  keysStab: { delay: 0.8, longReverb: 0.6 }
};
/**
 * Filter sweeps and LFO wobble: a second layer of moves that runs beside EFFECT_MOVES. cutoff
 * and highpass are where the sweep ends, in Hz; the kick and the rumble keep the low end steady.
 */
const FILTER_MOVES = {
  acid: { cutoff: 600, highpass: 700, wobble: 0.85 },
  reese: { wobble: 0.9, highpass: 400 },
  breakSnare: { highpass: 700 },
  breakHat: { cutoff: 2500, highpass: 5000 },
  rim: { highpass: 2000 },
  stab: { cutoff: 700, highpass: 1500, wobble: 0.8 },
  pad: { wobble: 0.75, highpass: 900 },
  rollingBass: { cutoff: 500, highpass: 500 },
  metalBass: { cutoff: 700, highpass: 600 },
  drivingBass: { cutoff: 500, highpass: 500 }
};
const FILTER_MOVE_CHANCE = 0.45;
/** Distortion and bit crushing, a third layer of moves, so that dirt comes often and over the other effects. */
const DIRT_MOVES = {
  acid: { distortion: 0.7, crusher: 0.55 },
  reese: { distortion: 0.5 },
  breakSnare: { crusher: 0.5, distortion: 0.4 },
  breakHat: { crusher: 0.6 },
  rim: { crusher: 0.8 },
  stab: { crusher: 0.6, distortion: 0.5 },
  rollingBass: { distortion: 0.6 },
  metalBass: { distortion: 0.5 },
  drivingBass: { distortion: 0.6 }
};
const DIRT_MOVE_CHANCE = 0.4;
/** Silent until a move turns them up. The wobbles run at eighths, triplets, quarters and half a bar. */
const ACID_WOBBLE = { type: 'wobble', beats: 0.5, frequency: 1100, depth: 1.6, mix: 0 };
const REESE_WOBBLE = { type: 'wobble', beats: 1 / 3, frequency: 420, depth: 1.5, mix: 0 };
const STAB_WOBBLE = { type: 'wobble', beats: 1, frequency: 1300, depth: 1.5, mix: 0 };
const PAD_WOBBLE = { type: 'wobble', beats: 2, frequency: 1200, depth: 1.8, q: 3, mix: 0 };
const DISTORTION = { type: 'distortion', mix: 0 };
const CRUSHER = { type: 'crusher', bits: 4, mix: 0 };
/** The acid line is driven so hard that only a coarser crusher is heard on it. */
const ACID_CRUSHER = { type: 'crusher', bits: 2, mix: 0 };
const FLANGER = { type: 'flanger', rate: 0.23, delay: 0.004, depth: 0.0035, feedback: 0.7, mix: 0 };
const PHASER = { type: 'phaser', rate: 0.4, stages: 4, frequency: 1300, depth: 1100, mix: 0 };
/**
 * The ambient moments of successive rounds: the pads' low-pass at the start and the end, in Hz, and what the
 * arpeggiator adds over them: nothing, slow drops into the echo or a quiet run. rates are notes per beat.
 */
const AMBIENT_MOODS = [
  { cutoffs: [700, 6000], arp: null },
  { cutoffs: [900, 4500], arp: { rates: [2, 3, 4, 6], level: 0.5 } },
  { cutoffs: [5000, 900], arp: null },
  { cutoffs: [600, 3500], arp: { rates: [1, 2], level: 0.65 } }
];
/** The sections that end in a build-up, and how many bars its roll and its riser take. */
const BUILD_UP_BARS = {
  acid: { roll: 1, riser: 2 },
  ambient: { roll: 2, riser: 4 },
  breakdown: { roll: 4, riser: 8 },
  peak: { roll: 1, riser: 2 }
};
const BUILD_UPS = [
  { drum: 'snare', roll: ROLLS.rising, riser: null },
  { drum: 'snare', roll: ROLLS.triplets, riser: 'riser' },
  { drum: 'snare', roll: ROLLS.halting, riser: 'reverseCymbal' },
  { drum: 'tom', roll: ROLLS.falling, riser: 'pulseRiser' },
  { drum: 'tom', roll: ROLLS.tumbling, riser: 'riser' },
  { drum: 'snare', roll: ROLLS.falling, riser: 'pulseRiser' },
  { drum: null, riser: 'pulseRiser' },
  { drum: null, riser: 'reverseCymbal' }
];
const CRASH_BARS = 4;
/** The pushed crash lands an off-beat and a beat early, against the kick. */
const CRASH_PUSH_BEATS = 1.5;
/** Steps per bar of the acid line that jump to the seventh or the high third of the chord. */
const ACID_TENSION = 2;
/** F4: listeners turned down the songs whose acid line went higher. */
const ACID_HIGHEST = 65;

/** The acid line's gate takes a new motion for every pass of the two-bar loop, so that it shapes whole phrases. */
const ACID_GATE_BEATS = 8;
/**
 * Glide times of the acid line's slides in seconds, as [start, end] of two bars: snappy, stretching out and
 * rubbery. The longest just fits in a 16th note at the fastest tempo, so every slide arrives in tune.
 */
const ACID_GLIDE_MOTIONS = [
  [0.02, 0.02],
  [0.05, 0.05],
  [0.03, 0.11],
  [0.11, 0.11],
  [0.11, 0.03]
];
const ACID_GLIDE_BEATS = 8;
/**
 * The sounds the acid line changes between every eight bars (see voiceAt in compose/acid.js): the plain 303,
 * hollow, long and dark, long and hollow, plucky, and an octave down as a growl. None goes up: the line belongs low.
 */
const ACID_VOICES = [
  { wave: 'sawtooth' },
  { wave: 'square', decayScale: 0.5, cutoff: 1.4 },
  { wave: 'sawtooth', decayScale: 3, cutoff: 0.3 },
  { wave: 'square', decayScale: 2, cutoff: 0.6 },
  { wave: 'sawtooth', decayScale: 0.35, cutoff: 2.5 },
  { wave: 'sawtooth', decayScale: 1.5, cutoff: 1.8, octave: -1 }
];
const ACID_VOICE_BARS = 8;
/**
 * The basses besides the acid line, for bass-phrases.js: a rolling one and a driving, darker one between the kicks, and
 * a metallic one that jumps across the beat.
 */
const BASS_STYLES = [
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
const BASS_LOW = 28;
/** How far the filter of these basses opens over a section: [start, end]. */
const BASS_OPENNESS = [0.8, 1.8];
/**
 * Who has the bassline of a round: another bass than the acid line, or both in turns of this many bars. Listeners have
 * liked the songs without the acid line better, so it only visits.
 */
const BASSLINES = ['other', 'other', 'other', 'turns'];
const BASS_TURN_BARS = 8;

/**
 * The 'acid' preset with an edge: accents open the filter further, there is a little more drive, and notes
 * stop dead, so that a short gate is heard as short.
 */
const SNARLING_ACID = {
  ...INSTRUMENT_PRESETS.acid,
  filter: { ...INSTRUMENT_PRESETS.acid.filter, q: 14, velocity: 1.9 },
  amp: { ...INSTRUMENT_PRESETS.acid.amp, release: 0.012 },
  glide: 0.09,
  body: { drive: 4.5 }
};

/** A reese with wide, slowly beating saws and some drive: a low growl. */
const GROWLING_REESE = {
  ...INSTRUMENT_PRESETS.reeseBass,
  oscillators: [
    { wave: 'sawtooth', unison: 3, spread: 44, width: 0.3 },
    { wave: 'square', octave: 1, detune: -13, gain: 0.25 }
  ],
  filter: { frequency: 520, q: 2, slope: 24, envelope: 1.2, decay: 0.2, sustain: 0.4, keyTrack: 0.3 },
  body: { drive: 3 }
};
/** The growl fills the gaps after each kick: [beat, length, filter opening], one bar long. */
const REESE_HITS = [
  [0.25, 0.7, 0.7],
  [2.25, 0.7, 0.8],
  [3.5, 0.45, 1.4]
];
/**
 * How far the growl's filter opens per section: [start, end]. It is there from the first bar but stays
 * dark until the acid line arrives.
 */
const REESE_OPENNESS = {
  intro: [0.45, 0.55],
  groove: [0.55, 1],
  acid: [1, 1.2],
  peak: [1.1, 1.5],
  groove2: [1.2, 0.7]
};
/** The last hit of every fourth bar drops to the chord's seventh, pulling back up to the root. */
const REESE_PHRASE_BARS = 4;

const FORM = [
  { name: 'intro', bars: 16 },
  { name: 'groove', bars: 32 },
  { name: 'acid', bars: 32 },
  { name: 'breakdown', bars: 16 },
  { name: 'peak', bars: 32 },
  { name: 'groove2', bars: 16 },
  { name: 'outro', bars: 16 }
];

/**
 * One minute at 128 bpm, for the demo and for judging the sound. The rounds of an endless song take these in
 * turn, so the ambient part keeps moving. A round that ends in it is followed by one that starts hard.
 */
const SHORT_FORMS = [
  [
    { name: 'acid', bars: 8 },
    { name: 'ambient', bars: 8 },
    { name: 'peak', bars: 16 }
  ],
  [
    { name: 'acid', bars: 8 },
    { name: 'peak', bars: 16 },
    { name: 'ambient', bars: 8 }
  ],
  [
    { name: 'acid', bars: 12 },
    { name: 'ambient', bars: 4 },
    { name: 'peak', bars: 16 }
  ],
  [
    { name: 'acid', bars: 16 },
    { name: 'ambient', bars: 8 },
    { name: 'peak', bars: 8 }
  ],
  [
    { name: 'ambient', bars: 8 },
    { name: 'acid', bars: 8 },
    { name: 'peak', bars: 16 }
  ]
];

/** An open hat with body: it reaches down to 4 kHz, where the preset's thin top would drown under the kick. */
const SIZZLING_HAT = {
  ...INSTRUMENT_PRESETS.openHat,
  frequency: 7500,
  lowCut: 4000,
  decay: 0.24,
  noiseLevel: 0.7,
  gain: 0.5
};
/** A snare that cracks: a strong, short drum-head tone up front and only a brief rattle behind it. */
const SHARP_SNARE = {
  ...INSTRUMENT_PRESETS.breakSnare,
  tone: 235,
  toneDecay: 0.05,
  toneLevel: 1.2,
  noiseLowCut: 2400,
  noiseDecay: 0.07,
  noiseLevel: 1,
  gain: 0.75
};
/** The break's ride-like hats, cut short: eight long ride tails a bar would cost more than the rest of the drums. */
const BREAK_HAT = { ...INSTRUMENT_PRESETS.ride, decay: 0.14, noiseLevel: 0.4 };
/** The leads, all kept dark: a short supersaw, a gliding square and a hoover, the detuned rave sound whose pitch swoops up. */
const SAW_LEAD = {
  ...INSTRUMENT_PRESETS.supersawLead,
  oscillators: [{ wave: 'sawtooth', unison: 5, spread: 34, width: 0.8 }],
  filter: { ...INSTRUMENT_PRESETS.supersawLead.filter, frequency: 1500 },
  amp: { attack: 0.004, decay: 0.25, sustain: 0.6, release: 0.18 },
  vibrato: null
};
const SQUARE_LEAD = { ...INSTRUMENT_PRESETS.squareLead, body: { drive: 2 } };
const HOOVER_LEAD = {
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
const NOISE_HISS = {
  engine: 'synth',
  oscillators: [],
  noise: { gain: 1, filterType: 'highpass', frequency: 1800, q: 0.6, attack: 0.01, decay: 0.7, release: 0.2 },
  amp: { attack: 0.005, decay: 0.1, sustain: 1, release: 0.2 },
  gain: 0.3
};

/** Detuned saws under a low filter: darker than the rolling bass, and it growls when the filter opens. */
const DRIVING_BASS = {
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

/** What the leads share: out of the bass's way, ducked by the kick and answered by their own echo. */
const LEAD_CHANNEL = { delay: 0.4, reverb: 0.25, sidechain: 0.6, highpass: 200, minIntensity: 0.6 };

/** Every kick ducks the rest of the mix. */
const KICK_CHANNEL = { sidechainSource: true, highpass: 28 };
/** What the basses that take turns with the acid line share: the rumble below them keeps the low end. */
const BASS_CHANNEL = { sidechain: 0.6, highpass: 70, minIntensity: 0.4 };
/** The sounds that can play a round's stabs share their place in the mix. */
const STAB_CHANNEL = { delay: 0.5, reverb: 0.4, pan: -0.2, sidechain: 0.7, highpass: 300 };

const CHANNELS = {
  kick: { instrument: 'technoKick', volume: -3, ...KICK_CHANNEL },
  punchKick: { instrument: 'punchKick', volume: -3, ...KICK_CHANNEL },
  deepKick: { instrument: 'deepKick', volume: -3, ...KICK_CHANNEL },
  rawKick: { instrument: 'rawKick', volume: -3, ...KICK_CHANNEL },
  rumble: { instrument: 'subBass', volume: -11, sidechain: 0.9, lowpass: 180, reverb: 0.15 },
  clap: { instrument: 'clap', volume: -11, reverb: 0.15 },
  closedHat: { instrument: 'closedHat', volume: -13, pan: 0.15 },
  openHat: { instrument: SIZZLING_HAT, volume: 6, pan: -0.1, reverb: 0.08, inserts: [FLANGER] },
  ride: { instrument: 'ride', volume: -19, pan: 0.25, minIntensity: 0.6 },
  shaker: { instrument: 'shaker', volume: -19, pan: -0.35, minIntensity: 0.3 },
  rim: { instrument: 'rim', volume: -15, pan: 0.35, delay: 0.25, minIntensity: 0.4, inserts: [CRUSHER] },
  conga: { instrument: 'conga', volume: -20, pan: 0.35, delay: 0.25, minIntensity: 0.4 },
  cowbell: { instrument: 'cowbell', volume: -12, pan: 0.35, delay: 0.3, minIntensity: 0.4 },
  tom: { instrument: 'tom', volume: -14, pan: -0.3, reverb: 0.2, minIntensity: 0.5 },
  // Thinned out below, so the straight kick keeps the low end to itself.
  breakKick: { instrument: 'breakKick', volume: -9, highpass: 110 },
  breakSnare: {
    instrument: SHARP_SNARE,
    volume: -5,
    highpass: 160,
    reverb: 0.06,
    inserts: [{ type: 'saturation', drive: 5, mix: 0.5 }, DISTORTION, CRUSHER, FLANGER]
  },
  breakHat: { instrument: BREAK_HAT, volume: -15, pan: 0.15, lowpass: 9000, inserts: [CRUSHER] },
  acid: {
    instrument: SNARLING_ACID,
    volume: -7,
    delay: 0.18,
    reverb: 0.1,
    sidechain: 0.5,
    highpass: 90,
    minIntensity: 0.4,
    inserts: [{ type: 'saturation', drive: 4, mix: 0.5 }, DISTORTION, ACID_CRUSHER, ACID_WOBBLE, PHASER, FLANGER]
  },
  // Kept low and out of the kick's and the acid's way: it should be felt more than heard.
  reese: {
    instrument: GROWLING_REESE,
    volume: -15,
    sidechain: 0.85,
    highpass: 110,
    lowpass: 1400,
    minIntensity: 0.3,
    inserts: [DISTORTION, REESE_WOBBLE]
  },
  stab: {
    instrument: 'stab',
    volume: -14,
    ...STAB_CHANNEL,
    inserts: [DISTORTION, CRUSHER, STAB_WOBBLE]
  },
  keysStab: { instrument: 'electricPiano', volume: -16, ...STAB_CHANNEL },
  rollingBass: { instrument: 'rollingBass', volume: -5, ...BASS_CHANNEL, inserts: [DISTORTION, FLANGER] },
  metalBass: { instrument: 'fmBass', volume: -6, ...BASS_CHANNEL, inserts: [DISTORTION, PHASER] },
  drivingBass: { instrument: DRIVING_BASS, volume: -9.5, ...BASS_CHANNEL, inserts: [DISTORTION, PHASER] },
  pad: {
    instrument: 'warmPad',
    volume: -6,
    reverb: 0.6,
    highpass: 150,
    inserts: [{ type: 'chorus', mix: 0.4 }, PAD_WOBBLE, PHASER]
  },
  sawLead: { instrument: SAW_LEAD, volume: -5, ...LEAD_CHANNEL },
  squareLead: { instrument: SQUARE_LEAD, volume: -13, ...LEAD_CHANNEL, inserts: [PHASER] },
  hooverLead: { instrument: HOOVER_LEAD, volume: -10, ...LEAD_CHANNEL, inserts: [FLANGER] },
  hiss: { instrument: NOISE_HISS, volume: -5, delay: 0.75, reverb: 0.3, longReverb: 0.8 },
  snare: { instrument: SHARP_SNARE, volume: -7, reverb: 0.2 },
  crash: { instrument: 'crash', volume: -7, reverb: 0.3, sidechain: 0.4 },
  riser: { instrument: 'riser', volume: -4, reverb: 0.3 },
  pulseRiser: { instrument: 'pulseRiser', volume: -3, reverb: 0.3 },
  reverseCymbal: { instrument: 'reverseCymbal', volume: -7, reverb: 0.3 },
  impact: { instrument: 'impact', volume: -7, reverb: 0.4 }
};

const LEAD_CHANNELS = ['sawLead', 'squareLead', 'hooverLead'];
/** C4, in the middle of the mix: higher up, a lead would sound sweet and wear out soon. */
const LEAD_CENTER = 60;
const LEAD_HIGHEST = 66;
const LEAD_CHANCE = 0.75;
/** The hook is heard twice in a row, over two chords, so that it settles in the ear. */
const LEAD_REPEATS = 2;
const LEAD_SECTIONS = ['acid', 'breakdown', 'peak', 'groove2'];

const STAB_BEATS = 0.4;
const STAB_CHANNELS = ['stab', 'keysStab'];
/** Stabs and their arpeggios take turns in phrases of this length. */
const STAB_PHRASE_BARS = 2;
const ARP_CHANCE = 0.3;
/** Notes per beat: no faster than 16ths, so that the arpeggio is a pattern and not a flurry. */
const ARP_RATES = [2, 3, 4];
const STAB_RHYTHMS = ['..x.....x.......', '...x..x.......x.', 'x.....x.....x...', '..x..x....x..x..'];

/**
 * Besides the common options, form: 'short' composes a one-minute version that loops as a whole, and round
 * (0, 1, 2...) gives the same song new chords, another bassline and stab rhythm, other gaps and another ambient part.
 * bassline: 'acid', 'other' or 'turns' decides who plays it; without it every round draws its own.
 */
export function generateTechno(options = {}) {
  const round = options.round ?? 0;
  const isShort = options.form === 'short';
  const { random, key, sections, totalBars, romans, timeline, builder, finish } = startGenreSong(options, {
    genre: 'techno',
    title: 'Techno',
    keys: ['A', 'F', 'G', 'D', 'E', 'C'],
    mode: ['minor', 'phrygian', 'minor'],
    tempos: [128, 130, 132, 134],
    form: isShort ? SHORT_FORMS[round % SHORT_FORMS.length] : FORM,
    progressions: PROGRESSIONS.techno,
    round,
    barsPerChord: BARS_PER_CHORD,
    channels: CHANNELS,
    reverb: 'plate',
    longReverb: 'cavern',
    delay: { beats: 0.75, feedback: 0.5 }
  });
  const roundRandom = part => random.fork(round === 0 ? part : `${part} round ${round}`);
  // Dub stabs and pads are seventh chords.
  const seventhTimeline = diatonicSevenths(timeline, key);

  const bassRandom = roundRandom('bassline');
  const bassline = options.bassline ?? bassRandom.pick(BASSLINES);
  const bassStyle = bassRandom.pick(BASS_STYLES);
  const stabChannel = roundRandom('stab sound').pick(STAB_CHANNELS);

  addDrums(builder, sections, random.fork('drums'), {
    kicks: roundRandom('kick sounds').shuffle(KICK_CHANNELS),
    percussion: roundRandom('percussion sound').pick(PERCUSSION_CHANNELS)
  });
  addRumble(builder, 'rumble', rumbleParts(sections), timeline, RUMBLE_LOW);
  addAcidLine(builder, {
    channel: 'acid',
    sections: sectionsNamed(sections, ...Object.keys(ACID_SWEEPS)),
    sweeps: ACID_SWEEPS,
    entryBars: ACID_ENTRY_BARS,
    timeline,
    key,
    random: roundRandom('acid'),
    tension: ACID_TENSION,
    highest: ACID_HIGHEST,
    playsAt: bar => acidPlaysAt(bassline, bar),
    gateAt: createKnobMotion(roundRandom('acid gate'), totalBars, {
      motions: LEAD_GATE_MOTIONS,
      beatsPerMotion: ACID_GATE_BEATS
    }),
    glideAt: createKnobMotion(roundRandom('acid glide'), totalBars, {
      motions: ACID_GLIDE_MOTIONS,
      beatsPerMotion: ACID_GLIDE_BEATS
    }),
    voiceAt: createAcidVoices(roundRandom('acid voice')),
    rhythmAt: createAcidRhythms(roundRandom('acid rhythm'))
  });
  addOtherBass(builder, {
    sections: sectionsNamed(sections, ...Object.keys(ACID_SWEEPS)),
    timeline: seventhTimeline,
    bassline,
    style: bassStyle,
    createRandom: () => roundRandom('bass phrases')
  });
  addReese(builder, {
    sections: sectionsNamed(sections, ...Object.keys(REESE_OPENNESS)),
    timeline: seventhTimeline,
    gateAt: createKnobMotion(random.fork('reese gate'), totalBars)
  });
  for (const section of sectionsNamed(sections, ...BREAK_SECTIONS)) {
    addBreakbeat(builder, BREAKBEATS.amen, BREAK_CHANNELS, section.startBar, section.bars, BREAK_OPTIONS);
  }
  const leadPlaysAt = addLead(builder, {
    hook: createHook(roundRandom('hook'), { mood: HOOK_MOODS.grounded, isLegato: true }),
    repeats: LEAD_REPEATS,
    center: LEAD_CENTER,
    highest: LEAD_HIGHEST,
    chance: LEAD_CHANCE,
    // One sound for the whole round: the same tune in another voice would sound like another tune.
    channels: [roundRandom('lead sound').pick(LEAD_CHANNELS)],
    sections: sectionsNamed(sections, ...LEAD_SECTIONS),
    timeline: seventhTimeline,
    random: roundRandom('lead')
  });
  addStabsAndPads(builder, sections, seventhTimeline, {
    channel: stabChannel,
    random: roundRandom('stabs'),
    leadPlaysAt,
    gateAt: createKnobMotion(random.fork('stab gate'), totalBars)
  });
  addAmbientPads(builder, sectionsNamed(sections, 'ambient'), {
    key,
    round,
    arpChannel: stabChannel,
    chordRandom: random.fork('ambient chords'),
    arpRandom: roundRandom('ambient arp')
  });
  addGaps(builder, { parts: RHYTHM_GAPS, totalBars, random: roundRandom('gaps') });
  addEffectMoves(builder, { moves: EFFECT_MOVES, totalBars, random: roundRandom('effects') });
  addEffectMoves(builder, {
    moves: FILTER_MOVES,
    totalBars,
    random: roundRandom('filters'),
    chance: FILTER_MOVE_CHANCE
  });
  addEffectMoves(builder, {
    moves: DIRT_MOVES,
    totalBars,
    random: roundRandom('dirt'),
    chance: DIRT_MOVE_CHANCE
  });
  addTransitions(builder, sections, createBuildUps(roundRandom('build-ups'), BUILD_UPS));
  return finish(isShort ? undefined : 'groove');
}

const beatOf = bar => bar * BEATS_PER_BAR;

/** Every sound is heard once before any of them comes back. */
function createAcidVoices(random) {
  const voices = random.shuffle(ACID_VOICES);
  return beat => voices[Math.floor(beat / beatOf(ACID_VOICE_BARS)) % voices.length];
}

/** kicks are the channels of the kick, the first until the peak and the second after it. */
function addDrums(builder, sections, random, { kicks: [earlyKick, lateKick], percussion }) {
  const kickRandom = random.fork('kick');
  const closedHatRandom = random.fork('closed hats');
  // Percussion loops of 3 and 5 sixteenths cross the 4/4 grid, so the groove keeps shifting against the kick.
  const rimPattern = random.pick(['x..x..x..x..x..x', 'x....x....x....x', '..x..x..x..x..x.']);
  const tomPattern = random.pick(['......x.......x.', '...x.......x..x.', '..........x..x..']);
  for (const section of sections) {
    if (section.name === 'ambient') {
      continue;
    }
    const start = beatOf(section.startBar);
    const bars = section.bars;
    if (section.name !== 'breakdown') {
      addKick(builder, section, LATE_KICK_SECTIONS.includes(section.name) ? lateKick : earlyKick, kickRandom);
    }
    if (section.name === 'intro') {
      const hatBars = bars / 2;
      builder.pattern('closedHat', beatOf(section.endBar - hatBars), 'g.x.g.x.g.x.g.x.', { bars: hatBars });
      builder.pattern('openHat', beatOf(section.endBar - hatBars), OPEN_HATS, { bars: hatBars, velocity: 0.75 });
      continue;
    }
    if (section.name === 'breakdown') {
      builder.pattern('shaker', start, 'gogogogogogogogo', { bars: 8 });
      continue;
    }
    addClosedHats(builder, section, closedHatRandom);
    builder.pattern('openHat', start, OPEN_HATS, { bars });
    builder.pattern('shaker', start, 'go.ogo.ogo.ogo.o', { bars });
    const clapBars = section.name === 'outro' ? 8 : bars;
    builder.pattern('clap', start, '....x.......x...', { bars: clapBars });
    if (section.name !== 'outro') {
      builder.pattern(percussion, start, rimPattern, { bars });
    }
    if (section.name === 'acid' || section.name === 'peak') {
      builder.pattern('tom', start, tomPattern, { bars, note: 43 });
    }
    if (section.name === 'peak') {
      builder.pattern('ride', start, 'x.o.x.o.x.o.x.o.', { bars });
    }
  }
}

/** Closed hats that change speed every two bars, from one a beat to 32nd notes. */
function addClosedHats(builder, section, random) {
  let speeds = null;
  for (let bar = section.startBar; bar < section.endBar; bar++) {
    if ((bar - section.startBar) % CLOSED_HAT_PHRASE_BARS === 0) {
      const previous = speeds;
      speeds = random.pick(CLOSED_HAT_BARS.filter(candidate => candidate !== previous));
    }
    speeds.forEach((speed, beatInBar) => {
      for (const { step, velocity } of parsePattern(CLOSED_HAT_BEATS[speed])) {
        const beat = beatOf(bar) + beatInBar + step * THIRTY_SECOND_BEATS;
        builder.note('closedHat', beat, 60, THIRTY_SECOND_BEATS, velocity);
      }
    });
  }
}

/** Four on the floor with double kicks here and there, and a kick and tom fill every eighth bar. */
function addKick(builder, section, channel, random) {
  const varies = KICK_VARIATION_SECTIONS.includes(section.name);
  for (let bar = 0; bar < section.bars; bar++) {
    const beat = beatOf(section.startBar + bar);
    if (varies && (bar + 1) % KICK_FILL_BARS === 0) {
      builder.pattern(channel, beat, random.pick(KICK_FILLS));
      for (const [step, midi] of random.pick(TOM_FILLS)) {
        builder.note('tom', beat + step * STEP_BEATS, midi, STEP_BEATS, 0.95);
      }
      continue;
    }
    const isDouble = (bar + 1) % DOUBLE_KICK_BARS === 0 || (bar > 0 && random.chance(DOUBLE_KICK_CHANCE));
    builder.pattern(channel, beat, varies && isDouble ? random.pick(DOUBLE_KICKS) : STEADY_KICK);
  }
}

/** The rumble plays from the first bar through the first half of the outro: the song never starts as bare drums. */
function rumbleParts(sections) {
  return sectionsNamed(sections, 'intro', 'groove', 'acid', 'peak', 'groove2', 'outro').map(section => {
    return section.name === 'outro' ? { ...section, endBar: section.startBar + 8 } : section;
  });
}

function acidPlaysAt(bassline, bar) {
  const isAcidTurn = Math.floor(bar / BASS_TURN_BARS) % 2 === 1;
  return bassline === 'acid' || (bassline === 'turns' && isAcidTurn);
}

/** The round's other bass, wherever the acid line leaves it room. */
function addOtherBass(builder, { sections, timeline, bassline, style, createRandom }) {
  const [from, to] = BASS_OPENNESS;
  for (const section of sections) {
    const entryBar = section.startBar + (ACID_ENTRY_BARS[section.name] ?? 0);
    const share = beat => (beat - beatOf(section.startBar)) / beatOf(section.bars);
    for (let bar = entryBar; bar < section.endBar; bar += BASS_TURN_BARS) {
      if (!acidPlaysAt(bassline, bar)) {
        addBassPhrases(builder, {
          section: { startBar: bar, endBar: Math.min(bar + BASS_TURN_BARS, section.endBar) },
          timeline,
          low: BASS_LOW,
          // The same draws every time, so that the bass comes back with the same phrase.
          random: createRandom(),
          cutoffAt: beat => from + (to - from) * share(beat),
          style
        });
      }
    }
  }
}

/** The growling bass on the chord root, between the kicks. */
function addReese(builder, { sections, timeline, gateAt }) {
  for (const section of sections) {
    const [from, to] = REESE_OPENNESS[section.name];
    for (let bar = section.startBar; bar < section.endBar; bar++) {
      const openness = from + ((to - from) * (bar - section.startBar)) / section.bars;
      const chord = chordAt(timeline, beatOf(bar));
      const root = rootInRange(chord, RUMBLE_LOW);
      const seventhBelow = root + chord.intervals[3] - SEMITONES_PER_OCTAVE;
      const endsPhrase = (bar + 1) % REESE_PHRASE_BARS === 0;
      REESE_HITS.forEach(([offset, duration, opening], index) => {
        const leans = endsPhrase && index === REESE_HITS.length - 1;
        const beat = beatOf(bar) + offset;
        const gate = gateAt(beat);
        builder.note('reese', beat, leans ? seventhBelow : root, duration * gate, 0.85, {
          cutoffScale: opening * openness,
          gate
        });
      });
    }
  }
}

function addStabsAndPads(builder, sections, timeline, { channel, random, gateAt, leadPlaysAt }) {
  const rhythm = random.pick(STAB_RHYTHMS);
  const voiced = voiceTimeline(timeline, { low: 55, high: 72, voices: 4 });
  const chordNotesAt = beat => notesAt(voiced, beat);
  for (const section of sectionsNamed(sections, 'groove', 'breakdown', 'peak', 'groove2')) {
    const startBar = section.name === 'groove' ? section.startBar + section.bars * STAB_ENTRY_SHARE : section.startBar;
    let playsArp = false;
    for (let bar = startBar; bar < section.endBar; bar += STAB_PHRASE_BARS) {
      // The first phrase states the chords; after it the arpeggiator takes a phrase now and then, but never over
      // the lead, since two melodies at once would be hard to follow, and never twice in a row.
      const drawsArp = bar > startBar && random.chance(ARP_CHANCE);
      playsArp = drawsArp && !playsArp && !leadPlaysAt(bar);
      if (playsArp) {
        addRateArp(builder, {
          channel,
          startBeat: beatOf(bar),
          beats: beatOf(STAB_PHRASE_BARS),
          chordNotesAt,
          rates: ARP_RATES,
          random
        });
      } else {
        addStabPhrase(builder, { channel, bar, rhythm, chordNotesAt, gateAt });
      }
    }
  }
  const padVoicings = voiceTimeline(timeline, { low: 48, high: 67, voices: 4 });
  const pads = sectionsNamed(sections, 'breakdown').flatMap(breakdown => chordsIn(padVoicings, breakdown));
  for (const entry of pads) {
    addNotes(
      builder,
      'pad',
      entry.notes.map(midi => ({ beat: entry.beat, duration: entry.duration, midi, velocity: 0.7 }))
    );
  }
}

function addStabPhrase(builder, { channel, bar, rhythm, chordNotesAt, gateAt }) {
  for (let offset = 0; offset < STAB_PHRASE_BARS; offset++) {
    for (const hit of parsePattern(rhythm)) {
      const beat = beatOf(bar + offset) + hit.step * STEP_BEATS;
      const gate = gateAt(beat);
      for (const midi of chordNotesAt(beat)) {
        builder.note(channel, beat, midi, STAB_BEATS * gate, 0.9 * hit.velocity, { gate });
      }
    }
  }
}

/** Crashes that keep the hard sections exploding: one every four bars, and a pushed one just before each. */
function addCrashes(builder, section) {
  for (let bar = section.startBar + CRASH_BARS; bar <= section.endBar; bar += CRASH_BARS) {
    builder.note('crash', beatOf(bar) - CRASH_PUSH_BEATS, 49, 1, 0.6);
    if (bar < section.endBar) {
      builder.note('crash', beatOf(bar), 49, 4, 0.8);
    }
  }
}

/**
 * A moment of pads without drums or bass: a hiss of noise echoing into the space, a low chord, a higher voicing joining halfway, and a filter that
 * slowly opens until the drums return.
 */
function addAmbientPads(builder, sections, { key, round, arpChannel, chordRandom, arpRandom }) {
  const mood = AMBIENT_MOODS[round % AMBIENT_MOODS.length];
  const progressions = PROGRESSIONS.technoAmbient;
  const progression = progressions[(chordRandom.int(0, progressions.length - 1) + round) % progressions.length];
  for (const section of sections) {
    const romans = repeatProgression(progression, section.bars, AMBIENT_BARS_PER_CHORD);
    const beatsPerChord = beatOf(AMBIENT_BARS_PER_CHORD);
    const chords = chordTimeline(key, romans, { startBeat: beatOf(section.startBar), beatsPerChord });
    const timeline = diatonicSevenths(chords, key);
    const lowVoicings = voiceTimeline(timeline, { low: 45, high: 64, voices: 4 });
    const highVoicings = voiceTimeline(timeline, { low: 62, high: 81, voices: 3 });
    builder.note('hiss', beatOf(section.startBar), 60, 1.5, 0.9);
    const [firstCutoff, lastCutoff] = mood.cutoffs;
    const sectionBeats = beatOf(section.bars);
    builder.automate('pad', beatOf(section.startBar), 'cutoff', firstCutoff);
    builder.automate('pad', beatOf(section.startBar) + 1, 'cutoff', lastCutoff, sectionBeats - 1);
    for (const entry of lowVoicings) {
      builder.chord('pad', entry.beat, entry.notes, entry.duration, 0.85);
    }
    for (const entry of highVoicings) {
      const half = entry.duration / 2;
      builder.chord('pad', entry.beat + half, entry.notes, half, 0.6);
    }
    if (mood.arp) {
      const arpVoicings = voiceTimeline(timeline, { low: 60, high: 77, voices: 4 });
      addRateArp(builder, {
        channel: arpChannel,
        // The pads and the hiss have the first chord to themselves.
        startBeat: beatOf(section.startBar + AMBIENT_BARS_PER_CHORD),
        beats: sectionBeats - beatsPerChord,
        chordNotesAt: beat => notesAt(arpVoicings, beat),
        random: arpRandom,
        ...mood.arp
      });
    }
  }
}

function addTransitions(builder, sections, nextBuildUp) {
  for (const section of sectionsNamed(sections, ...Object.keys(BUILD_UP_BARS))) {
    const { roll, riser } = BUILD_UP_BARS[section.name];
    addBuildUp(builder, nextBuildUp(), beatOf(section.endBar), { rollBeats: beatOf(roll), riserBeats: beatOf(riser) });
  }
  for (const section of sectionsNamed(sections, 'groove', 'acid', 'peak', 'groove2')) {
    builder.note('crash', beatOf(section.startBar), 49, 4, 0.8);
  }
  for (const section of sectionsNamed(sections, ...BREAK_SECTIONS)) {
    addCrashes(builder, section);
  }
  for (const peak of sectionsNamed(sections, 'peak')) {
    builder.note('impact', beatOf(peak.startBar), 36, 4, 0.9);
  }
}
