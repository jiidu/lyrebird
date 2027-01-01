/*
 * Modern drum and bass at 172–176 bpm in 16-bar blocks:
 *   intro → build → drop → breakdown → second drop → outro
 * A two-step beat with the snare on 2 and 4, ghost notes and a chopped break layered quietly on top. Under it a
 * clean sub, and over the sub a mid-range bass whose sound keeps moving. There are two genres of it. Drum and bass is
 * dark and plain: one bass rolls on nearly one note under held minor chords and an echoing stab. Liquid drum and bass
 * has warm basses under chords, and a short hook on a lead.
 */

import { PROGRESSIONS, chordTimeline, diatonicSevenths, notesAt, voiceTimeline } from '../compose/harmony.js';
import { addBassPhrases } from '../compose/bass-phrases.js';
import { ROLLS, addBuildUp, createBuildUps } from '../compose/build-ups.js';
import { BREAKBEATS, addBreakbeat } from '../compose/breakbeats.js';
import { addEffectMoves } from '../compose/effect-moves.js';
import { addEnvelopeMoves } from '../compose/envelope-moves.js';
import { RINGING_FIGURES, createFigurePlayer } from '../compose/figures.js';
import { addGaps } from '../compose/gaps.js';
import { createKnobMotion } from '../compose/gate.js';
import { addHook, addLead, createHook } from '../compose/lead.js';
import { INSTRUMENT_PRESETS } from '../instruments/presets.js';
import { parsePattern } from '../music/notation.js';
import { formByTurns, repeatProgression, sectionsNamed, startGenreSong } from '../compose/arrangement.js';

const BEATS_PER_BAR = 4;
const STEP_BEATS = 0.25;
const BARS_PER_CHORD = 4;
const CHORDS_IN_PROGRESSION = 4;
/** Without drums the harmony moves twice as fast. */
const BREAKDOWN_BARS_PER_CHORD = 2;
/** F1, 44 Hz: the lowest root that club systems and good headphones still play with weight. */
export const SUB_LOW = 29;
/** Just enough shuffle for the 16ths between the hats to roll. */
export const SWING = 0.12;

export const FORM = [
  { name: 'intro', bars: 32 },
  { name: 'build', bars: 16 },
  { name: 'drop', bars: 48 },
  { name: 'breakdown', bars: 16 },
  { name: 'drop 2', bars: 48 },
  { name: 'outro', bars: 16 }
];
/** About a minute, for the demo. The rounds of an endless song take these in turn. */
export const SHORT_FORMS = [
  [
    { name: 'drop', bars: 16 },
    { name: 'breakdown', bars: 8 },
    { name: 'drop 2', bars: 24 }
  ],
  [
    { name: 'drop', bars: 24 },
    { name: 'breakdown', bars: 8 },
    { name: 'drop 2', bars: 16 }
  ],
  [
    { name: 'drop', bars: 8 },
    { name: 'breakdown', bars: 8 },
    { name: 'drop 2', bars: 32 }
  ],
  [
    { name: 'drop', bars: 32 },
    { name: 'breakdown', bars: 8 },
    { name: 'drop 2', bars: 8 }
  ],
  [
    { name: 'drop', bars: 16 },
    { name: 'breakdown', bars: 16 },
    { name: 'drop 2', bars: 16 }
  ]
];
export const DROPS = ['drop', 'drop 2'];
export const BEATLESS = ['build', 'breakdown'];

/**
 * Two-step beats as the bar that repeats and the one that ends every fourth bar. The kick is always on the
 * downbeat, the snare always on 2 and 4; what differs is where the second kick falls.
 */
export const SNARE = '....X.......X...';
export const KICKS = [
  { main: 'X.........X.....', turn: 'X.x.......X.....' },
  { main: 'X......X........', turn: 'X......X..X.....' },
  { main: 'X.........X.....', turn: 'X..x......X...x.' },
  { main: 'X.....x...X.....', turn: 'X..x..x...X.....' }
];
export const KICK_TURN_BARS = 4;
/** The two drops of a round have different kicks. */
export const KICK_CHANNELS = ['kick', 'tightKick', 'heavyKick'];
/** Each groove lasts this long before another may take over. */
export const GROOVE_BARS = 8;
/** Fills that end every eighth bar, as kick and snare. */
export const FILLS = [
  { kick: 'X.........X.....', snare: '....X..x..X.x.XX' },
  { kick: 'X......X........', snare: '....X.....XxX.xX' },
  { kick: 'X.....X...X.....', snare: '....X..X....XxXX' }
];
export const FILL_BARS = 8;
const GHOST_SNARES = ['.......g.g......', '..g....g.......g', '.......g..g...g.', '......g..g.....g'];
/** Eighths that carry the beat, with quieter 16ths rolling between them. */
const HATS = ['x.x.x.x.x.x.x.x.', 'x.xox.x.x.xox.xo', 'xox.x.xoxox.x.xo'];
export const SHAKER = 'gogogogogogogogo';
export const RIDE = 'x.o.x.o.x.o.x.o.';
/** A drop adds a layer after each of these shares of its length: first the break, then the ride. */
export const BREAK_ENTRY_SHARE = 1 / 3;
export const RIDE_ENTRY_SHARE = 2 / 3;
const LAYER_GRID_BARS = 4;
const BREAK_CHANNELS = { kick: 'breakKick', snare: 'breakSnare', hat: 'breakHat' };
const BREAK_OPTIONS = { variation: BREAKBEATS.amenEdit, variationEvery: 4, pitch: 3 };

/** Nearly always the root: a bassline that wanders is heard as a melody. */
const PLAIN_TONES = ['root', 'root', 'root', 'root', 'root', 'seventhBelow'];
/** What the plain basslines share. Every note is held until the next one, since gaps would make the line stumble. */
export const PLAIN_BASSLINE = { longestNote: 16, slideChance: 0.3, tones: PLAIN_TONES };
/** Their filter swells and closes over this many beats without ever jumping, as multiples of its own cutoff. */
const SWELL_BEATS = 32;
const SWELL_CUTOFFS = [0.7, 1.9];
/**
 * The styles of a drop: the bassline (see compose/bass-phrases.js), how its filter moves as [start, end] of half a
 * bar, whether chords play over it and what holds them.
 */
const STYLES = {
  roller: {
    channels: ['reese'],
    rhythms: [
      'X..x..x...x..x..  X..x..x...x.x.x.',
      'X.....x..x..x...  X.....x..x.x..x.',
      'X..x....x..x..x.  X..x....x.x...x.'
    ],
    longestNote: 4,
    slideChance: 0.3,
    filterMotions: [
      [0.6, 1.1],
      [1.1, 0.6],
      [0.8, 0.8],
      [0.7, 1.4]
    ],
    hasChords: true
  },
  /** The other liquid style: a round, warm bass under the chords and a choir. */
  liquid: {
    channels: ['warmBass'],
    rhythms: [
      'X.....x...x..x..  X.....x...x.....',
      'X..x......x.....  X..x......x..x..',
      'X.........x..x..  X.....x..x......'
    ],
    longestNote: 5,
    slideChance: 0.35,
    filterMotions: [
      [0.7, 1.2],
      [1.2, 0.8],
      [1, 1]
    ],
    hasChords: true,
    padChannel: 'choir'
  },
  /** A dark bass on even, rolling notes. */
  dark: {
    channels: ['darkBass'],
    rhythms: [
      'X..x..x...x.....  X..x..x...x.....',
      'X..x..x.........  X..x..x.........',
      'X.....x...x..x..  X.....x...x..x..'
    ],
    ...PLAIN_BASSLINE,
    hasChords: false
  }
};
/** The roller without its chords: long notes that run into each other. */
STYLES.rolling = {
  ...STYLES.roller,
  rhythms: [
    'X.....x...x..x..  X.....x...x..x..',
    'X..x..x...x..x..  X..x..x...x..x..',
    'X.....x..x..x...  X.....x..x..x...'
  ],
  ...PLAIN_BASSLINE,
  filterMotions: null,
  hasChords: false
};
const LIQUID_STYLES = [STYLES.roller, STYLES.liquid];
const PLAIN_STYLES = [STYLES.rolling, STYLES.dark];
export const FILTER_MOTION_BEATS = 2;
export const BUILD_UPS = [
  { drum: 'snare', roll: ROLLS.rising, riser: 'riser' },
  { drum: 'snare', roll: ROLLS.triplets, riser: 'reverseCymbal' },
  { drum: 'snare', roll: ROLLS.halting, riser: 'pulseRiser' },
  { drum: 'tom', roll: ROLLS.tumbling, riser: 'riser' },
  { drum: 'tom', roll: ROLLS.falling, riser: 'pulseRiser' },
  { drum: null, riser: 'pulseRiser' },
  { drum: null, riser: 'reverseCymbal' }
];

const RHYTHM_GAPS = {
  closedHat: { chance: 0.25, gaps: ['beat'] },
  shaker: { chance: 0.35, gaps: ['beat', 'tail'] },
  breakHat: { chance: 0.35, gaps: ['beat'] },
  ghostSnare: { chance: 0.3, gaps: ['notes'] }
};
/** The effects each layer takes turns with (see compose/effect-moves.js). The kick and the sub have none. */
const EFFECT_MOVES = {
  reese: { phaser: 0.75, wobble: 0.5 },
  darkPad: { phaser: 0.6 },
  darkStab: { longReverb: 0.6 },
  keys: { delay: 0.95, longReverb: 0.6 },
  pad: { phaser: 0.6 },
  breakSnare: { flanger: 0.6, highpass: 1200, delay: 0.3 },
  breakHat: { flanger: 0.6, crusher: 0.5 },
  keysLead: { delay: 0.7, longReverb: 0.6 },
  sawLead: { delay: 0.65, phaser: 0.6 },
  warmBass: { phaser: 0.5 },
  darkBass: { phaser: 0.6 }
};
export const EFFECT_MOVE_CHANCE = 0.4;
/** Attack and release in seconds. The basses only soften their attack: a longer release would blur into the next note. */
export const ENVELOPE_MOVES = {
  reese: { attack: [0.01, 0.05] },
  warmBass: { attack: [0.008, 0.04] },
  darkBass: { attack: [0.012, 0.05] },
  darkStab: { attack: [0.003, 0.05], release: [0.25, 0.9] },
  keys: { attack: [0.002, 0.03], release: [0.5, 1] },
  keysLead: { release: [0.5, 1] },
  sawLead: { attack: [0.004, 0.04], release: [0.2, 0.7] }
};

export const FLANGER = { type: 'flanger', rate: 0.2, delay: 0.004, depth: 0.0035, feedback: 0.65, mix: 0 };
export const CRUSHER = { type: 'crusher', bits: 4, mix: 0 };
export const PHASER = { type: 'phaser', rate: 0.35, frequency: 1100, depth: 900, mix: 0 };
/** Wobbles at quarters. */
export const WOBBLE = { type: 'wobble', beats: 1, frequency: 700, depth: 1.6, mix: 0 };

/** The stab preset with its filter nearly closed: a dull thud of a chord that the echo repeats. */
export const DARK_STAB = {
  ...INSTRUMENT_PRESETS.stab,
  filter: { ...INSTRUMENT_PRESETS.stab.filter, frequency: 380, q: 1.5, envelope: 1.5 }
};

export const PUNCHY_KICK = {
  ...INSTRUMENT_PRESETS.breakKick,
  startFrequency: 220,
  endFrequency: 52,
  pitchDecay: 0.04,
  hold: 0.02,
  decay: 0.24,
  drive: 3.2
};
/** Short and high, for busy basslines. */
export const TIGHT_KICK = {
  ...PUNCHY_KICK,
  startFrequency: 300,
  endFrequency: 60,
  pitchDecay: 0.025,
  decay: 0.17,
  click: 0.85
};
/** Longer and lower, with a harder drive. */
export const HEAVY_KICK = { ...PUNCHY_KICK, startFrequency: 190, endFrequency: 46, decay: 0.32, click: 0.35, drive: 5 };
/** The snare of the genre: a loud drum-head tone near 200 Hz with a bright, tight crack on top. */
export const CRACKING_SNARE = {
  ...INSTRUMENT_PRESETS.breakSnare,
  tone: 198,
  toneDecay: 0.08,
  toneLevel: 1.1,
  noiseLowCut: 1700,
  noiseDecay: 0.14,
  noiseLevel: 1,
  gain: 0.8
};
export const TIGHT_RIDE = { ...INSTRUMENT_PRESETS.ride, decay: 0.25, noiseLevel: 0.35 };
/** A warm, slowly beating reese. The sub below it is a channel of its own. */
export const ROLLING_REESE = {
  ...INSTRUMENT_PRESETS.reeseBass,
  oscillators: [{ wave: 'sawtooth', unison: 3, spread: 32, width: 0.4 }],
  filter: { frequency: 620, q: 1.6, slope: 24, envelope: 0.8, decay: 0.35, sustain: 0.5, keyTrack: 0.3 },
  body: { drive: 2.6 }
};
/** Round and soft: mostly its fundamental, with just enough saw to be heard on small speakers. */
export const WARM_BASS = {
  engine: 'synth',
  oscillators: [{ wave: 'triangle' }, { wave: 'sawtooth', unison: 2, spread: 10, gain: 0.4 }],
  filter: { frequency: 420, q: 1, envelope: 1, decay: 0.3, sustain: 0.5, keyTrack: 0.4 },
  amp: { attack: 0.008, decay: 0.25, sustain: 0.85, release: 0.08 },
  body: { drive: 1.6 },
  gain: 0.4
};
/** The night to the warm bass's day: a hollow, overdriven growl under a low filter, with a soft start so that it never pushes. */
export const DARK_BASS = {
  engine: 'synth',
  oscillators: [
    { wave: 'square', unison: 2, spread: 16 },
    { wave: 'sawtooth', detune: 12, gain: 0.6 }
  ],
  filter: { frequency: 380, q: 2.2, slope: 24, envelope: 0.9, attack: 0.03, decay: 0.4, sustain: 0.5, keyTrack: 0.3 },
  amp: { attack: 0.012, decay: 0.25, sustain: 0.85, release: 0.07 },
  body: { drive: 5 },
  gain: 0.3
};
/** Muffled saws that swell in slowly: heard as a mood behind the bass rather than as chords. */
export const DARK_PAD = {
  ...INSTRUMENT_PRESETS.supersawPad,
  oscillators: [{ wave: 'sawtooth', unison: 4, spread: 26, width: 1 }],
  filter: { frequency: 750, q: 0.8, envelope: 0.5, attack: 1, decay: 2, sustain: 0.7, release: 1, keyTrack: 0.2 }
};
export const SHORT_SAW_LEAD = {
  ...INSTRUMENT_PRESETS.supersawLead,
  oscillators: [{ wave: 'sawtooth', unison: 5, spread: 30, width: 0.8 }],
  amp: { attack: 0.004, decay: 0.25, sustain: 0.55, release: 0.2 },
  vibrato: null
};
/** The electric piano of liquid, struck harder: more of its bark and its tines, so that it is not too sweet. */
export const BARKING_KEYS = {
  ...INSTRUMENT_PRESETS.electricPiano,
  index: 2.4,
  indexSustain: 0.25,
  tine: { ratio: 14, index: 0.7, decay: 0.08 }
};
export const KEYS_SATURATION = { type: 'saturation', drive: 4, mix: 0.45 };
const KICK_CHANNEL = { sidechainSource: true, highpass: 30 };
/** What the mid-range basses share: they leave the low end to the sub and duck under the kick and the snare. */
const MID_BASS = { sidechain: 0.75, highpass: 120, minIntensity: 0.3 };
const LEAD_CHANNEL = { delay: 0.4, reverb: 0.3, sidechain: 0.5, highpass: 350, minIntensity: 0.6 };

const CHANNELS = {
  kick: { instrument: PUNCHY_KICK, volume: -2, ...KICK_CHANNEL },
  tightKick: { instrument: TIGHT_KICK, volume: -2, ...KICK_CHANNEL },
  heavyKick: { instrument: HEAVY_KICK, volume: -2, ...KICK_CHANNEL },
  snare: {
    instrument: CRACKING_SNARE,
    volume: -1,
    // The snare ducks the rest as the kick does, so the whole mix pumps with the two-step beat.
    sidechainSource: true,
    highpass: 120,
    reverb: 0.1,
    inserts: [{ type: 'saturation', drive: 3, mix: 0.4 }]
  },
  ghostSnare: { instrument: CRACKING_SNARE, volume: -8, highpass: 250, reverb: 0.08 },
  closedHat: { instrument: 'closedHat', volume: -5, pan: 0.12 },
  shaker: { instrument: 'shaker', volume: -12, pan: -0.3, minIntensity: 0.3 },
  ride: { instrument: TIGHT_RIDE, volume: -12, pan: 0.25, minIntensity: 0.5 },
  // The break is texture: thinned out so that the kick and the snare keep their punch.
  breakKick: { instrument: 'breakKick', volume: -14, highpass: 200 },
  breakSnare: { instrument: 'breakSnare', volume: -13, highpass: 400, reverb: 0.08, inserts: [FLANGER] },
  breakHat: { instrument: TIGHT_RIDE, volume: -14, pan: -0.15, inserts: [CRUSHER, FLANGER] },
  sub: { instrument: 'subBass', volume: -11, sidechain: 0.8, lowpass: 160 },
  reese: { instrument: ROLLING_REESE, volume: -8, ...MID_BASS, inserts: [PHASER, WOBBLE] },
  warmBass: { instrument: WARM_BASS, volume: -8, ...MID_BASS, inserts: [PHASER] },
  darkBass: { instrument: DARK_BASS, volume: -10, ...MID_BASS, inserts: [PHASER] },
  // Short chords with room between them: the echo and the chorus tie them to the pads.
  keys: {
    instrument: BARKING_KEYS,
    volume: -13.5,
    delay: 0.65,
    reverb: 0.4,
    sidechain: 0.5,
    highpass: 250,
    inserts: [KEYS_SATURATION, { type: 'chorus', mix: 0.35 }]
  },
  pad: {
    instrument: 'warmPad',
    volume: -4,
    reverb: 0.5,
    sidechain: 0.7,
    highpass: 200,
    inserts: [{ type: 'chorus', mix: 0.4 }, PHASER]
  },
  choir: { instrument: 'choir', volume: -7, reverb: 0.5, sidechain: 0.7, highpass: 200 },
  darkPad: {
    instrument: DARK_PAD,
    volume: -1,
    reverb: 0.4,
    sidechain: 0.55,
    highpass: 140,
    inserts: [{ type: 'chorus', mix: 0.4 }, PHASER]
  },
  darkStab: { instrument: DARK_STAB, volume: -3, delay: 0.6, reverb: 0.4, sidechain: 0.5, highpass: 180 },
  sawLead: { instrument: SHORT_SAW_LEAD, volume: -8, ...LEAD_CHANNEL, inserts: [PHASER] },
  keysLead: { instrument: BARKING_KEYS, volume: -6, ...LEAD_CHANNEL, inserts: [KEYS_SATURATION] },
  crash: { instrument: 'crash', volume: -8, reverb: 0.3 },
  riser: { instrument: 'riser', volume: -4, reverb: 0.3 },
  pulseRiser: { instrument: 'pulseRiser', volume: -3, reverb: 0.3 },
  reverseCymbal: { instrument: 'reverseCymbal', volume: -7, reverb: 0.3 },
  tom: { instrument: 'tom', volume: -9, pan: -0.2, reverb: 0.2 },
  impact: { instrument: 'impact', volume: -8, reverb: 0.4 }
};

export const LEAD_CHANNELS = ['keysLead', 'sawLead'];
const KEYS_RHYTHMS = [
  'X.....x.........  ..x.....x.......',
  '..X.....x..x....  ..X.......x.....',
  'X..x......x.....  ................'
];
/** One stab in two bars or so: the echo fills the rest. */
export const DARK_STAB_RHYTHMS = [
  '..........x.....  ................',
  '......x.........  ..........x.....',
  '..x.............  ......x.........'
];
const DARK_STAB_BEATS = 0.4;
/** Low, and without the third: a stab that spelled out the major chords of the key was too cheerful for the genre. */
const DARK_STAB_RANGE = { low: 45, high: 62, voices: 3 };
const THIRD_PLACE = 1;
const DARK_PAD_VELOCITY = 0.8;
const PAD_RANGE = { low: 50, high: 69 };
/** Lower than the others: the higher the chords lay, the more plain drum and bass was mistaken for liquid. */
const DARK_PAD_RANGE = { low: 47, high: 64 };
const KEYS_BARS = 2;
const KEYS_BEATS = 0.8;
/** The pads' low-pass over a beatless section, in Hz: it opens until the drop. */
const PAD_CUTOFFS = [600, 6000];
const DROP_PAD_VELOCITY = 0.35;
/** The hook moves in eighths, half as fast as in techno: at this tempo 16ths would rush it. */
export const HOOK_STEP_BEATS = 0.5;
/** D4 to D5: higher than this, the hook grates. */
export const HOOK_RANGE = { low: 62, high: 74 };
const BREAKDOWN_HOOK_LEVEL = 0.8;
const CRASH_BARS = 8;
/** A beatless section ends in a riser and a snare roll of at most this many bars. */
const LONGEST_RISER_BARS = 8;
const LONGEST_ROLL_BARS = 4;

export const beatOf = bar => bar * BEATS_PER_BAR;

export function swellingCutoff(beat) {
  const [closed, open] = SWELL_CUTOFFS;
  const openness = (1 - Math.cos((2 * Math.PI * beat) / SWELL_BEATS)) / 2;
  return closed + (open - closed) * openness;
}

/**
 * Besides the common options, form: 'short' composes a version of about a minute that loops as a whole, and round
 * (0, 1, 2...) gives the same song new chords, basslines, drop styles and hooks over the same kind of drums.
 */
export function generateDrumAndBass(options = {}) {
  return compose(options, {
    title: 'Drum and bass',
    modes: ['minor', 'minor', 'phrygian'],
    dropStyles: random => random.shuffle(PLAIN_STYLES),
    progressions: PROGRESSIONS.drumAndBass,
    isMelodic: false
  });
}

/** The same beats with liquid drops, chords and a hook. */
export function generateLiquidDrumAndBass(options = {}) {
  return compose(options, {
    title: 'Liquid drum and bass',
    // Its chords lean on the minor dominant, which the Phrygian mode does not have.
    modes: 'minor',
    dropStyles: () => LIQUID_STYLES,
    progressions: PROGRESSIONS.liquidDrumAndBass,
    isMelodic: true
  });
}

/**
 * dropStyles gives the styles that the drops take in turns, from round to round too. isMelodic adds the hook, and the
 * gaps in the hats that go with it: a plain bassline needs an unbroken beat.
 */
function compose(options, { title, modes, dropStyles, progressions, isMelodic }) {
  const round = options.round ?? 0;
  const isShort = options.form === 'short';
  const { random, key, sections, totalBars, romans, builder, finish } = startGenreSong(options, {
    genre: 'drumAndBass',
    title,
    keys: ['F', 'F#', 'G', 'E', 'A', 'D'],
    mode: modes,
    tempos: [172, 174, 174, 176],
    form: isShort ? formByTurns(SHORT_FORMS, round) : FORM,
    progressions,
    round,
    barsPerChord: BARS_PER_CHORD,
    channels: CHANNELS,
    reverb: 'plate',
    longReverb: 'cavern',
    delay: { beats: 0.75, feedback: 0.4 },
    swing: SWING
  });
  const roundRandom = part => random.fork(round === 0 ? part : `${part} round ${round}`);
  const timeline = diatonicSevenths(sectionChords(key, sections, romans), key);
  const styles = dropStyles(random.fork('styles'));

  addDrums(builder, sections, random.fork('drums'), roundRandom('kick sounds').shuffle(KICK_CHANNELS));
  sectionsNamed(sections, ...DROPS).forEach((section, index) => {
    const style = styles[(round * DROPS.length + index) % styles.length];
    const styleRandom = roundRandom(section.name);
    addBassPhrases(builder, {
      subChannel: 'sub',
      section,
      timeline,
      low: SUB_LOW,
      random: styleRandom,
      cutoffAt: style.filterMotions
        ? createKnobMotion(styleRandom.fork('filter'), totalBars, {
            motions: style.filterMotions,
            beatsPerMotion: FILTER_MOTION_BEATS
          })
        : swellingCutoff,
      style
    });
    if (style.hasChords) {
      addDropChords(builder, section, timeline, styleRandom.fork('chords'), style.padChannel);
    } else {
      addDarkChords(builder, section, timeline, roundRandom('dark chords').pick(DARK_STAB_RHYTHMS));
    }
  });
  addIntroAndOutroPads(builder, sections, timeline);
  const beatless = sectionsNamed(sections, ...BEATLESS);
  addOpeningPads(builder, beatless, timeline);
  if (isMelodic) {
    const hook = createHook(roundRandom('hook'), { stepBeats: HOOK_STEP_BEATS });
    const keysFigure = roundRandom('keys figure').pick(RINGING_FIGURES);
    introduceHook(createFigurePlayer(builder, timeline, { keys: keysFigure }), beatless, timeline, hook);
    addLead(builder, {
      hook,
      channels: LEAD_CHANNELS,
      sections: sectionsNamed(sections, ...DROPS),
      timeline,
      random: roundRandom('lead'),
      range: HOOK_RANGE
    });
    addGaps(builder, { parts: RHYTHM_GAPS, totalBars, random: roundRandom('gaps') });
  }
  addEffectMoves(builder, {
    moves: EFFECT_MOVES,
    totalBars,
    random: roundRandom('effects'),
    chance: EFFECT_MOVE_CHANCE
  });
  addEnvelopeMoves(builder, { moves: ENVELOPE_MOVES, totalBars, random: roundRandom('envelopes') });
  addTransitions(builder, sections, createBuildUps(roundRandom('build-ups'), BUILD_UPS));
  return finish(isShort ? undefined : 'build');
}

/** The progression over the whole song, starting again in every section and moving faster where there is no beat. */
export function sectionChords(key, sections, romans) {
  const progression = romans.slice(0, CHORDS_IN_PROGRESSION);
  return sections.flatMap(section => {
    const barsPerChord = BEATLESS.includes(section.name) ? BREAKDOWN_BARS_PER_CHORD : BARS_PER_CHORD;
    return chordTimeline(key, repeatProgression(progression, section.bars, barsPerChord), {
      startBeat: beatOf(section.startBar),
      beatsPerChord: beatOf(barsPerChord)
    });
  });
}

/** kicks are the channels of the kick, the second one for the second drop. */
function addDrums(builder, sections, random, [firstKick, secondKick]) {
  for (const section of sections) {
    const kick = section.name === 'drop 2' ? secondKick : firstKick;
    if (section.name === 'intro') {
      addIntroDrums(builder, section, random, kick);
    } else if (section.name === 'outro') {
      addBeat(builder, section, random, kick);
      addTops(builder, section, random);
    } else if (DROPS.includes(section.name)) {
      addBeat(builder, section, random, kick);
      addTops(builder, section, random);
      addBreakLayer(builder, laterPart(section, BREAK_ENTRY_SHARE));
      const ridePart = laterPart(section, RIDE_ENTRY_SHARE);
      builder.pattern('ride', beatOf(ridePart.startBar), RIDE, { bars: ridePart.bars });
    }
  }
}

/** For mixing: hats and the break alone, joined by the beat halfway. */
function addIntroDrums(builder, section, random, kick) {
  addTops(builder, section, random);
  addBreakLayer(builder, section);
  addBeat(builder, laterPart(section, 0.5), random, kick);
}

/** The end of a section from a share of its length on, starting on the four-bar grid. */
export function laterPart(section, share) {
  const wait = Math.round((section.bars * share) / LAYER_GRID_BARS) * LAYER_GRID_BARS;
  return { ...section, startBar: section.startBar + wait, bars: section.bars - wait };
}

/** Kick, snare and ghost notes: a groove for eight bars at a time, ending in a fill. */
function addBeat(builder, section, random, kick) {
  let kicks = null;
  let ghosts = null;
  for (let bar = 0; bar < section.bars; bar++) {
    const beat = beatOf(section.startBar + bar);
    if (bar % GROOVE_BARS === 0) {
      kicks = random.pick(KICKS);
      ghosts = random.pick(GHOST_SNARES);
    }
    if ((bar + 1) % FILL_BARS === 0) {
      const fill = random.pick(FILLS);
      builder.pattern(kick, beat, fill.kick);
      builder.pattern('snare', beat, fill.snare);
      continue;
    }
    builder.pattern(kick, beat, (bar + 1) % KICK_TURN_BARS === 0 ? kicks.turn : kicks.main);
    builder.pattern('snare', beat, SNARE);
    builder.pattern('ghostSnare', beat, ghosts);
  }
}

function addTops(builder, section, random) {
  for (let bar = 0; bar < section.bars; bar += GROOVE_BARS) {
    const start = beatOf(section.startBar + bar);
    const bars = Math.min(GROOVE_BARS, section.bars - bar);
    builder.pattern('closedHat', start, random.pick(HATS), { bars });
    builder.pattern('shaker', start, SHAKER, { bars });
  }
}

export function addBreakLayer(builder, { startBar, bars }) {
  addBreakbeat(builder, BREAKBEATS.amen, BREAK_CHANNELS, startBar, bars, BREAK_OPTIONS);
}

/** The chords of a liquid drop: electric piano stabs that echo, over a quiet pad. */
export function addDropChords(builder, section, timeline, random, padChannel) {
  const voiced = voiceTimeline(timeline, { low: 55, high: 74, voices: 4 });
  const hits = parsePattern(random.pick(KEYS_RHYTHMS));
  for (let bar = section.startBar; bar < section.endBar; bar += KEYS_BARS) {
    for (const { step, velocity } of hits) {
      const beat = beatOf(bar) + step * STEP_BEATS;
      builder.chord('keys', beat, notesAt(voiced, beat), KEYS_BEATS, velocity);
    }
  }
  addPads(builder, section, timeline, DROP_PAD_VELOCITY, padChannel);
}

/** The harmony of a plain drop: low held chords that tie the beat and the bass together, and a stab now and then. */
export function addDarkChords(builder, section, timeline, rhythm) {
  addPads(builder, section, timeline, DARK_PAD_VELOCITY, 'darkPad', DARK_PAD_RANGE);
  const voiced = voiceTimeline(withoutThird(timeline), DARK_STAB_RANGE);
  const hits = parsePattern(rhythm);
  for (let bar = section.startBar; bar < section.endBar; bar += KEYS_BARS) {
    for (const { step, velocity } of hits) {
      const beat = beatOf(bar) + step * STEP_BEATS;
      builder.chord('darkStab', beat, notesAt(voiced, beat), DARK_STAB_BEATS, velocity);
    }
  }
}

const withoutThird = timeline =>
  timeline.map(entry => {
    const intervals = entry.chord.intervals.filter((_, place) => place !== THIRD_PLACE);
    return { ...entry, chord: { ...entry.chord, intervals } };
  });

function addPads(builder, section, timeline, velocity, channel = 'pad', range = PAD_RANGE) {
  const voiced = voiceTimeline(timeline, { ...range, voices: 4 });
  const start = beatOf(section.startBar);
  const end = beatOf(section.endBar);
  for (const { beat, duration, notes } of voiced.filter(entry => entry.beat >= start && entry.beat < end)) {
    builder.chord(channel, beat, notes, duration, velocity);
  }
}

export function addIntroAndOutroPads(builder, sections, timeline) {
  for (const section of sectionsNamed(sections, 'intro', 'outro')) {
    addPads(builder, section, timeline, DROP_PAD_VELOCITY);
  }
}

export function addOpeningPads(builder, sections, timeline) {
  for (const section of sections) {
    const start = beatOf(section.startBar);
    const beats = beatOf(section.bars);
    const [closed, open] = PAD_CUTOFFS;
    builder.automate('pad', start, 'cutoff', closed);
    builder.automate('pad', start + 1, 'cutoff', open, beats - 1);
    builder.automate('pad', start + beats, 'cutoff', builder.channelSetting('pad', 'cutoff'));
    addPads(builder, section, timeline, 0.8);
  }
}

/** An electric piano plays the hook, broken into short notes, at the end of the sections, so that it is known when a drop brings it back. */
export function introduceHook(builder, sections, timeline, hook) {
  for (const section of sections) {
    const startBar = section.endBar - hook.bars;
    addHook(builder, { hook, channel: 'keys', startBar, timeline, level: BREAKDOWN_HOOK_LEVEL, range: HOOK_RANGE });
  }
}

export function addTransitions(builder, sections, nextBuildUp) {
  for (const section of sectionsNamed(sections, ...BEATLESS)) {
    const riserBars = Math.min(LONGEST_RISER_BARS, section.bars / 2);
    const rollBars = Math.min(LONGEST_ROLL_BARS, section.bars / 4);
    addBuildUp(builder, nextBuildUp(), beatOf(section.endBar), {
      rollBeats: beatOf(rollBars),
      riserBeats: beatOf(riserBars)
    });
  }
  for (const section of sectionsNamed(sections, ...DROPS)) {
    builder.note('impact', beatOf(section.startBar), 36, 4, 0.9);
    for (let bar = section.startBar; bar < section.endBar; bar += CRASH_BARS) {
      builder.note('crash', beatOf(bar), 49, 4, 0.8);
    }
  }
}
