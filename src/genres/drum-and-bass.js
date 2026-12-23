/*
 * Modern drum and bass at 172–176 bpm in 16-bar blocks:
 *   intro → build → drop → breakdown → second drop → outro
 * A two-step beat with the snare on 2 and 4, ghost notes and a chopped break layered quietly on top. Under it a
 * clean sub, and over the sub a mid-range bass whose sound keeps moving. The drops of drum and bass alternate between
 * two liquid styles with chords and two hard ones: neurofunk with growls that answer each other, and bouncing jump up.
 * Liquid drum and bass is a genre of its own with only the liquid ones.
 */

import { PROGRESSIONS, chordTimeline, diatonicSevenths, notesAt, voiceTimeline } from '../compose/harmony.js';
import { addBassPhrases } from '../compose/bass-phrases.js';
import { ROLLS, addBuildUp, createBuildUps } from '../compose/build-ups.js';
import { BREAKBEATS, addBreakbeat } from '../compose/breakbeats.js';
import { addEffectMoves } from '../compose/effect-moves.js';
import { addGaps } from '../compose/gaps.js';
import { createKnobMotion } from '../compose/gate.js';
import { addHook, addLead, createHook } from '../compose/lead.js';
import { INSTRUMENT_PRESETS } from '../instruments/presets.js';
import { parsePattern } from '../music/notation.js';
import { repeatProgression, sectionsNamed, startGenreSong } from '../compose/arrangement.js';

const BEATS_PER_BAR = 4;
const STEP_BEATS = 0.25;
const BARS_PER_CHORD = 4;
/** Without drums the harmony moves twice as fast. */
const BREAKDOWN_BARS_PER_CHORD = 2;
/** F1, 44 Hz: the lowest root that club systems and good headphones still play with weight. */
const SUB_LOW = 29;
/** Just enough shuffle for the 16ths between the hats to roll. */
const SWING = 0.12;

const FORM = [
  { name: 'intro', bars: 32 },
  { name: 'build', bars: 16 },
  { name: 'drop', bars: 48 },
  { name: 'breakdown', bars: 16 },
  { name: 'drop 2', bars: 48 },
  { name: 'outro', bars: 16 }
];
/** About a minute, for the demo. The rounds of an endless song take these in turn. */
const SHORT_FORMS = [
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
    { name: 'breakdown', bars: 8 },
    { name: 'drop', bars: 16 },
    { name: 'drop 2', bars: 24 }
  ]
];
const DROPS = ['drop', 'drop 2'];
const BEATLESS = ['build', 'breakdown'];

/**
 * Two-step beats as the bar that repeats and the one that ends every fourth bar. The kick is always on the
 * downbeat, the snare always on 2 and 4; what differs is where the second kick falls.
 */
const SNARE = '....X.......X...';
const KICKS = [
  { main: 'X.........X.....', turn: 'X.x.......X.....' },
  { main: 'X......X........', turn: 'X......X..X.....' },
  { main: 'X.........X.....', turn: 'X..x......X...x.' },
  { main: 'X.....x...X.....', turn: 'X..x..x...X.....' }
];
const KICK_TURN_BARS = 4;
/** The two drops of a round have different kicks. */
const KICK_CHANNELS = ['kick', 'tightKick', 'heavyKick'];
/** Each groove lasts this long before another may take over. */
const GROOVE_BARS = 8;
/** Fills that end every eighth bar, as kick and snare. */
const FILLS = [
  { kick: 'X.........X.....', snare: '....X..x..X.x.XX' },
  { kick: 'X......X........', snare: '....X.....XxX.xX' },
  { kick: 'X.....X...X.....', snare: '....X..X....XxXX' }
];
const FILL_BARS = 8;
const GHOST_SNARES = ['.......g.g......', '..g....g.......g', '.......g..g...g.', '......g..g.....g'];
/** Eighths that carry the beat, with quieter 16ths rolling between them. */
const HATS = ['x.x.x.x.x.x.x.x.', 'x.xox.x.x.xox.xo', 'xox.x.xoxox.x.xo'];
const SHAKER = 'gogogogogogogogo';
const RIDE = 'x.o.x.o.x.o.x.o.';
/** A drop adds a layer after each of these shares of its length: first the break, then the ride. */
const BREAK_ENTRY_SHARE = 1 / 3;
const RIDE_ENTRY_SHARE = 2 / 3;
const LAYER_GRID_BARS = 4;
const BREAK_CHANNELS = { kick: 'breakKick', snare: 'breakSnare', hat: 'breakHat' };
const BREAK_OPTIONS = { variation: BREAKBEATS.amenEdit, variationEvery: 4, pitch: 3 };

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
  neurofunk: {
    channels: ['neuro', 'growl'],
    rhythms: [
      'X.....x.xx....x.  X..x..x.x...xx..',
      'X..x..x...xx....  X.x...x..x..x.xx',
      'X...x.x..x....x.  X..x.xx...x.x...'
    ],
    longestNote: 3,
    slideChance: 0.2,
    filterMotions: [
      [0.4, 2.5],
      [2.5, 0.5],
      [1, 1],
      [0.5, 0.5],
      [3, 1]
    ],
    hasChords: false
  },
  jumpUp: {
    channels: ['bounce', 'growl'],
    rhythms: [
      'X.x...X.x.X.....  X.x...X...x.x.x.',
      'X...x.x...X.x...  X...x.x.X.X.X...',
      'X..X..X...x.x...  X..X..X.X.x.....'
    ],
    longestNote: 2,
    slideChance: 0.35,
    filterMotions: [
      [0.6, 1.8],
      [1.8, 0.6],
      [1.2, 1.2],
      [0.5, 2.4]
    ],
    hasChords: false
  }
};
const LIQUID_STYLES = [STYLES.roller, STYLES.liquid];
const HARD_STYLES = [STYLES.neurofunk, STYLES.jumpUp];
const FILTER_MOTION_BEATS = 2;
const BUILD_UPS = [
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
  neuro: { wobble: 0.8, flanger: 0.5, distortion: 0.6 },
  growl: { wobble: 0.7, crusher: 0.5, longReverb: 0.3 },
  bounce: { wobble: 0.75, distortion: 0.5, delay: 0.3 },
  reese: { phaser: 0.75, wobble: 0.5 },
  keys: { delay: 0.7, longReverb: 0.5 },
  pad: { phaser: 0.6 },
  breakSnare: { flanger: 0.6, highpass: 1200, delay: 0.3 },
  breakHat: { flanger: 0.6, crusher: 0.5 },
  softLead: { delay: 0.7, longReverb: 0.6 },
  sawLead: { delay: 0.65, phaser: 0.6 },
  warmBass: { phaser: 0.5 }
};
const EFFECT_MOVE_CHANCE = 0.4;

const FLANGER = { type: 'flanger', rate: 0.2, delay: 0.004, depth: 0.0035, feedback: 0.65, mix: 0 };
const CRUSHER = { type: 'crusher', bits: 4, mix: 0 };
const DISTORTION = { type: 'distortion', mix: 0 };
const PHASER = { type: 'phaser', rate: 0.35, frequency: 1100, depth: 900, mix: 0 };
/** Always on: its moving notches keep the neurofunk bass changing even on a held note. */
const NOTCHES = { type: 'phaser', rate: 0.7, stages: 6, frequency: 900, depth: 700, q: 1.2, mix: 0.5 };
/** Wobbles at eighths, eighth triplets and quarters. */
const createWobble = (beats, frequency) => ({ type: 'wobble', beats, frequency, depth: 1.6, mix: 0 });

const PUNCHY_KICK = {
  ...INSTRUMENT_PRESETS.breakKick,
  startFrequency: 220,
  endFrequency: 52,
  pitchDecay: 0.04,
  hold: 0.02,
  decay: 0.24,
  drive: 3.2
};
/** Short and high, for busy basslines. */
const TIGHT_KICK = {
  ...PUNCHY_KICK,
  startFrequency: 300,
  endFrequency: 60,
  pitchDecay: 0.025,
  decay: 0.17,
  click: 0.85
};
/** Longer and lower, with a harder drive. */
const HEAVY_KICK = { ...PUNCHY_KICK, startFrequency: 190, endFrequency: 46, decay: 0.32, click: 0.35, drive: 5 };
/** The snare of the genre: a loud drum-head tone near 200 Hz with a bright, tight crack on top. */
const CRACKING_SNARE = {
  ...INSTRUMENT_PRESETS.breakSnare,
  tone: 198,
  toneDecay: 0.08,
  toneLevel: 1.1,
  noiseLowCut: 1700,
  noiseDecay: 0.14,
  noiseLevel: 1,
  gain: 0.8
};
const TIGHT_RIDE = { ...INSTRUMENT_PRESETS.ride, decay: 0.25, noiseLevel: 0.35 };
/** A warm, slowly beating reese. The sub below it is a channel of its own. */
const ROLLING_REESE = {
  ...INSTRUMENT_PRESETS.reeseBass,
  oscillators: [{ wave: 'sawtooth', unison: 3, spread: 32, width: 0.4 }],
  filter: { frequency: 620, q: 1.6, slope: 24, envelope: 0.8, decay: 0.35, sustain: 0.5, keyTrack: 0.3 },
  body: { drive: 2.6 }
};
/** Round and soft: mostly its fundamental, with just enough saw to be heard on small speakers. */
const WARM_BASS = {
  engine: 'synth',
  oscillators: [{ wave: 'triangle' }, { wave: 'sawtooth', unison: 2, spread: 10, gain: 0.4 }],
  filter: { frequency: 420, q: 1, envelope: 1, decay: 0.3, sustain: 0.5, keyTrack: 0.4 },
  amp: { attack: 0.008, decay: 0.25, sustain: 0.85, release: 0.08 },
  body: { drive: 1.6 },
  gain: 0.4
};
/** Wide saws and a square, driven hard. */
const NEURO_BASS = {
  engine: 'synth',
  oscillators: [
    { wave: 'sawtooth', unison: 3, spread: 48, width: 0.35 },
    { wave: 'square', detune: 14, gain: 0.45 }
  ],
  filter: { frequency: 700, q: 4, slope: 24, envelope: 1.6, decay: 0.18, sustain: 0.45, keyTrack: 0.2 },
  amp: { attack: 0.004, decay: 0.2, sustain: 0.85, release: 0.04 },
  body: { drive: 6 },
  gain: 0.3
};
/** A talking growl: the formants of an open vowel over a driven saw. */
const GROWL_BASS = {
  engine: 'synth',
  oscillators: [
    { wave: 'sawtooth', unison: 2, spread: 30 },
    { wave: 'square', octave: 1, gain: 0.3 }
  ],
  filter: { frequency: 900, q: 5, envelope: 2, attack: 0.05, decay: 0.16, sustain: 0.35, keyTrack: 0.2 },
  amp: { attack: 0.004, decay: 0.2, sustain: 0.85, release: 0.04 },
  body: {
    drive: 5,
    formants: [
      { frequency: 480, q: 3, level: 1 },
      { frequency: 1150, q: 4, level: 0.8 },
      { frequency: 2600, q: 5, level: 0.45 }
    ]
  },
  gain: 0.8
};
/** The jump up bass: hollow and resonant, each note falling into its pitch. */
const BOUNCING_BASS = {
  engine: 'synth',
  oscillators: [
    { wave: 'square', unison: 2, spread: 14 },
    { wave: 'sawtooth', octave: 1, gain: 0.25 }
  ],
  filter: { frequency: 480, q: 7, slope: 24, envelope: 2.4, decay: 0.14, sustain: 0.2, keyTrack: 0.3 },
  amp: { attack: 0.003, decay: 0.18, sustain: 0.7, release: 0.04 },
  pitch: { amount: 7, decay: 0.07 },
  body: { drive: 4 },
  gain: 0.3
};
const SHORT_SAW_LEAD = {
  ...INSTRUMENT_PRESETS.supersawLead,
  oscillators: [{ wave: 'sawtooth', unison: 5, spread: 30, width: 0.8 }],
  amp: { attack: 0.004, decay: 0.25, sustain: 0.55, release: 0.2 },
  vibrato: null
};
/** A muted analogue lead: detuned saws over a lower square. Purer waves with a slow start would sound like a flute. */
const SOFT_LEAD = {
  engine: 'synth',
  oscillators: [
    { wave: 'sawtooth', unison: 3, spread: 18, width: 0.5 },
    { wave: 'square', octave: -1, gain: 0.35 }
  ],
  filter: { frequency: 1300, q: 1.4, envelope: 1.5, decay: 0.22, sustain: 0.3, keyTrack: 0.4 },
  amp: { attack: 0.004, decay: 0.3, sustain: 0.55, release: 0.2 },
  gain: 0.4
};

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
  reese: { instrument: ROLLING_REESE, volume: -8, ...MID_BASS, inserts: [PHASER, createWobble(1, 700)] },
  warmBass: { instrument: WARM_BASS, volume: -8, ...MID_BASS, inserts: [PHASER] },
  neuro: {
    instrument: NEURO_BASS,
    volume: -6,
    ...MID_BASS,
    inserts: [NOTCHES, DISTORTION, createWobble(0.5, 900), FLANGER]
  },
  growl: { instrument: GROWL_BASS, volume: -7, ...MID_BASS, inserts: [CRUSHER, createWobble(1 / 3, 1100)] },
  bounce: { instrument: BOUNCING_BASS, volume: -6, ...MID_BASS, inserts: [DISTORTION, createWobble(0.5, 1000)] },
  keys: { instrument: 'electricPiano', volume: -11, delay: 0.35, reverb: 0.3, sidechain: 0.5, highpass: 250 },
  pad: {
    instrument: 'warmPad',
    volume: -4,
    reverb: 0.5,
    sidechain: 0.7,
    highpass: 200,
    inserts: [{ type: 'chorus', mix: 0.4 }, PHASER]
  },
  choir: { instrument: 'choir', volume: -7, reverb: 0.5, sidechain: 0.7, highpass: 200 },
  sawLead: { instrument: SHORT_SAW_LEAD, volume: -8, ...LEAD_CHANNEL, inserts: [PHASER] },
  softLead: { instrument: SOFT_LEAD, volume: -8, ...LEAD_CHANNEL },
  crash: { instrument: 'crash', volume: -8, reverb: 0.3 },
  riser: { instrument: 'riser', volume: -4, reverb: 0.3 },
  pulseRiser: { instrument: 'pulseRiser', volume: -3, reverb: 0.3 },
  reverseCymbal: { instrument: 'reverseCymbal', volume: -7, reverb: 0.3 },
  tom: { instrument: 'tom', volume: -9, pan: -0.2, reverb: 0.2 },
  impact: { instrument: 'impact', volume: -8, reverb: 0.4 }
};

const LEAD_CHANNELS = ['softLead', 'sawLead'];
const KEYS_RHYTHMS = [
  'X.....x.........  ..x.....x.......',
  '..X.....x..x....  ..X.......x.....',
  'X..x......x.....  ................'
];
const KEYS_BARS = 2;
const KEYS_BEATS = 0.8;
/** The pads' low-pass over a beatless section, in Hz: it opens until the drop. */
const PAD_CUTOFFS = [600, 6000];
const DROP_PAD_VELOCITY = 0.35;
/** The hook moves in eighths, half as fast as in techno: at this tempo 16ths would rush it. */
const HOOK_STEP_BEATS = 0.5;
const BREAKDOWN_HOOK_LEVEL = 0.8;
const CRASH_BARS = 8;
/** A beatless section ends in a riser and a snare roll of at most this many bars. */
const LONGEST_RISER_BARS = 8;
const LONGEST_ROLL_BARS = 4;

const beatOf = bar => bar * BEATS_PER_BAR;

/**
 * Besides the common options, form: 'short' composes a version of about a minute that loops as a whole, and round
 * (0, 1, 2...) gives the same song new chords, basslines, drop styles and hooks over the same kind of drums.
 */
export function generateDrumAndBass(options = {}) {
  return compose(options, { title: 'Drum and bass', dropStyles: mixedStyles });
}

/** The same with only liquid drops. A seed opens with the drop that it has in drum and bass, if that one is liquid. */
export function generateLiquidDrumAndBass(options = {}) {
  return compose(options, { title: 'Liquid drum and bass', dropStyles: () => LIQUID_STYLES });
}

/** dropStyles gives the styles that the drops take in turns, from round to round too. */
function compose(options, { title, dropStyles }) {
  const round = options.round ?? 0;
  const isShort = options.form === 'short';
  const { random, key, sections, totalBars, romans, builder, finish } = startGenreSong(options, {
    genre: 'drumAndBass',
    title,
    keys: ['F', 'F#', 'G', 'E', 'A', 'D'],
    mode: ['minor', 'minor', 'phrygian'],
    tempos: [172, 174, 174, 176],
    form: isShort ? SHORT_FORMS[round % SHORT_FORMS.length] : FORM,
    progressions: PROGRESSIONS.drumAndBass,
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
      cutoffAt: createKnobMotion(styleRandom.fork('filter'), totalBars, {
        motions: style.filterMotions,
        beatsPerMotion: FILTER_MOTION_BEATS
      }),
      style
    });
    if (style.hasChords) {
      addDropChords(builder, section, timeline, styleRandom.fork('chords'), style.padChannel);
    }
  });
  addIntroAndOutroPads(builder, sections, timeline);
  const hook = createHook(roundRandom('hook'), { stepBeats: HOOK_STEP_BEATS });
  addBeatlessSections(builder, sectionsNamed(sections, ...BEATLESS), timeline, hook);
  addLead(builder, {
    hook,
    channels: LEAD_CHANNELS,
    sections: sectionsNamed(sections, ...DROPS),
    timeline,
    random: roundRandom('lead')
  });
  addGaps(builder, { parts: RHYTHM_GAPS, totalBars, random: roundRandom('gaps') });
  addEffectMoves(builder, {
    moves: EFFECT_MOVES,
    totalBars,
    random: roundRandom('effects'),
    chance: EFFECT_MOVE_CHANCE
  });
  addTransitions(builder, sections, createBuildUps(roundRandom('build-ups'), BUILD_UPS));
  return finish(isShort ? undefined : 'build');
}

/** The progression over the whole song, starting again in every section and moving faster where there is no beat. */
function sectionChords(key, sections, romans) {
  const progression = romans.slice(0, PROGRESSIONS.drumAndBass[0].length);
  return sections.flatMap(section => {
    const barsPerChord = BEATLESS.includes(section.name) ? BREAKDOWN_BARS_PER_CHORD : BARS_PER_CHORD;
    return chordTimeline(key, repeatProgression(progression, section.bars, barsPerChord), {
      startBeat: beatOf(section.startBar),
      beatsPerChord: beatOf(barsPerChord)
    });
  });
}

/** Liquid and hard drops in turns: the liquid ones are what listeners have liked the most. */
function mixedStyles(random) {
  const drawn = random.shuffle([STYLES.roller, ...HARD_STYLES]);
  const hard = drawn.filter(style => style !== STYLES.roller);
  const startsLiquid = drawn[0] === STYLES.roller;
  return LIQUID_STYLES.flatMap((liquid, index) => (startsLiquid ? [liquid, hard[index]] : [hard[index], liquid]));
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
function laterPart(section, share) {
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

function addBreakLayer(builder, { startBar, bars }) {
  addBreakbeat(builder, BREAKBEATS.amen, BREAK_CHANNELS, startBar, bars, BREAK_OPTIONS);
}

/** The chords of a liquid drop: electric piano stabs that echo, over a quiet pad. */
function addDropChords(builder, section, timeline, random, padChannel) {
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

function addPads(builder, section, timeline, velocity, channel = 'pad') {
  const voiced = voiceTimeline(timeline, { low: 50, high: 69, voices: 4 });
  const start = beatOf(section.startBar);
  const end = beatOf(section.endBar);
  for (const { beat, duration, notes } of voiced.filter(entry => entry.beat >= start && entry.beat < end)) {
    builder.chord(channel, beat, notes, duration, velocity);
  }
}

function addIntroAndOutroPads(builder, sections, timeline) {
  for (const section of sectionsNamed(sections, 'intro', 'outro')) {
    addPads(builder, section, timeline, DROP_PAD_VELOCITY);
  }
}

/** Pads that open up while an electric piano plays the hook, so that it is known when a drop brings it back. */
function addBeatlessSections(builder, sections, timeline, hook) {
  for (const section of sections) {
    const start = beatOf(section.startBar);
    const beats = beatOf(section.bars);
    const [closed, open] = PAD_CUTOFFS;
    builder.automate('pad', start, 'cutoff', closed);
    builder.automate('pad', start + 1, 'cutoff', open, beats - 1);
    builder.automate('pad', start + beats, 'cutoff', builder.channelSetting('pad', 'cutoff'));
    addPads(builder, section, timeline, 0.8);
    const startBar = section.endBar - hook.bars;
    addHook(builder, { hook, channel: 'keys', startBar, timeline, level: BREAKDOWN_HOOK_LEVEL });
  }
}

function addTransitions(builder, sections, nextBuildUp) {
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
