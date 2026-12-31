/*
 * Hip hop at about 90 bpm, in the boom bap manner of the 1990s:
 *   intro → verse → chorus → breakdown → verse → chorus → outro
 * A heavy kick and snare swing behind the beat, and over them runs a two-bar loop of dusty minor chords, as if it had
 * been sampled from an old record. The verse leaves room, as it would for a rapper; the chorus adds a held layer and a
 * low, dark riff, at times on the gliding synth of the west coast. The breakdown takes the drums away and muffles the loop.
 */

import { PROGRESSIONS, chordAt, diatonicSevenths, notesAt, voiceTimeline } from '../compose/harmony.js';
import { addBuildUp } from '../compose/build-ups.js';
import { addEffectMoves } from '../compose/effect-moves.js';
import { addEnvelopeMoves } from '../compose/envelope-moves.js';
import { addGaps } from '../compose/gaps.js';
import { INSTRUMENT_PRESETS } from '../instruments/presets.js';
import { parsePattern, patternLength } from '../music/notation.js';
import { chordsIn, formByTurns, rootInRange, sectionsNamed, startGenreSong } from '../compose/arrangement.js';

const BEATS_PER_BAR = 4;
export const STEP_BEATS = 0.25;
export const BARS_PER_CHORD = 1;
/** The drums drag their feet: well on the way to a triplet, but not quite there. */
const SWING = 0.6;
/** E1, 41 Hz: the bass stays within an octave from here. */
export const BASS_LOW = 28;

const FORM = [
  { name: 'intro', bars: 4 },
  { name: 'verse', bars: 16 },
  { name: 'chorus', bars: 8 },
  { name: 'breakdown', bars: 8 },
  { name: 'verse', bars: 16 },
  { name: 'chorus', bars: 8 },
  { name: 'outro', bars: 4 }
];
/** About a minute, for the demo. The rounds of an endless song take these in turn. */
const SHORT_FORMS = [
  [
    { name: 'verse', bars: 8 },
    { name: 'breakdown', bars: 4 },
    { name: 'chorus', bars: 12 }
  ],
  [
    { name: 'chorus', bars: 8 },
    { name: 'verse', bars: 8 },
    { name: 'breakdown', bars: 4 },
    { name: 'chorus', bars: 4 }
  ],
  [
    { name: 'verse', bars: 12 },
    { name: 'breakdown', bars: 4 },
    { name: 'chorus', bars: 8 }
  ],
  [
    { name: 'chorus', bars: 4 },
    { name: 'breakdown', bars: 4 },
    { name: 'verse', bars: 8 },
    { name: 'chorus', bars: 8 }
  ]
];
const PARTS_WITH_BASS = ['verse', 'chorus'];

/** Two bars each. The snare never leaves 2 and 4: the kick is what makes the groove. */
const KICKS = [
  'X......x..X.....  X.....xx..X.....',
  'X.x.......X..x..  X.x....x..X.....',
  'X.....x...X.....  X..x......X..x..',
  'X......X..x.....  X.x....X..x...x.'
];
const SNARE = '....X.......X...';
const GHOST_SNARES = ['.......g.g......', '.........g.....g', '.......g.......g'];
const HATS = ['x.x.x.x.x.x.x.xo', 'x.x.x.xox.x.x.x.', 'x.xox.x.x.x.xox.', 'x.x.xox.x.xox.x.'];
const FILL = { kick: 'X......x..X.....', snare: '....X..o..o.X.xx' };
const FILL_BARS = 4;

/** Two-bar loops of chords. Each is held until the next one, as a chopped sample is. */
const LOOPS = [
  'X.........x.....  X.....x.........',
  'X.....x.....x...  X.....x.........',
  'X..x......x.....  X..x......x.....',
  'X.......x.....x.  ..x.....x.......'
];
export const LOOP_SHARE = 0.95;
/** A hand never lands on every key at once. */
const STRUM_BEATS = 0.015;
const LOOP_CHANNELS = ['keysLoop', 'pianoLoop', 'vibesLoop'];
const LAYER_CHANNELS = ['strings', 'choir', 'pad'];
const LEAD_CHANNELS = ['keysLead', 'vibesLead', 'whineLead'];
/** The lead that slides from note to note. */
const GLIDING_LEAD = 'whineLead';
/** Low, so that the loop is dark. */
const LOOP_RANGE = { low: 48, high: 65 };
const BASS_CHANNELS = ['roundBass', 'deepBass'];
/** The loop's low-pass in Hz where it is muffled and where it is open. */
const MUFFLED_CUTOFF = 700;
const OPEN_CUTOFF = 4500;
const LAYER_VELOCITY = 0.6;

/** The bass falls with the kick. No note rings for longer than this. */
export const LONGEST_BASS_BEATS = 1.5;
/** Mostly the root: the other notes only lean on it. Places among the chord's intervals. */
export const BASS_TONES = [0, 0, 0, 0, 2, 3];

/**
 * Four-bar riffs as [beat, semitones from the tonic]. They keep to the minor pentatonic scale of the key while the chords
 * change under them, as a sampled riff does: tunes that followed every chord were heard as bad melodies. Every other bar
 * is one held note, a seventh or a fifth, which fits all the chords that can be under it.
 */
const RIFFS = [
  [
    [0, 0],
    [1.5, 3],
    [2.5, 0],
    [4, -2],
    [8, 0],
    [9.5, 3],
    [10.5, 5],
    [12, -2]
  ],
  [
    [0, 3],
    [1.5, 0],
    [4, -5],
    [8, 3],
    [9.5, 5],
    [10.5, 3],
    [12, -2]
  ],
  [
    [0.5, 0],
    [1, 0],
    [2.5, 3],
    [4, -2],
    [8.5, 0],
    [9, 0],
    [10.5, 3],
    [12, -5]
  ],
  [
    [0, 0],
    [3, 0],
    [3.5, -2],
    [4, -5],
    [8, 0],
    [11, 3],
    [11.5, 0],
    [12, -2]
  ],
  [
    [0, 0],
    [0.5, -2],
    [1, 0],
    [4, -2],
    [8, 0],
    [8.5, -2],
    [9, 3],
    [12, -5]
  ]
];
const RIFF_BARS = 4;
const LONGEST_RIFF_BEATS = 3;
const RIFF_VELOCITY = 0.85;
/** The tonic of the riff is within an octave from A3. */
const RIFF_LOW = 57;

const RHYTHM_GAPS = {
  closedHat: { chance: 0.3, gaps: ['beat', 'notes'] },
  ghostSnare: { chance: 0.4, gaps: ['notes'] }
};
const EFFECT_MOVES = {
  keysLoop: { delay: 0.5, phaser: 0.5 },
  pianoLoop: { delay: 0.5, longReverb: 0.4 },
  vibesLoop: { delay: 0.5, longReverb: 0.4 },
  snare: { longReverb: 0.4 },
  keysLead: { delay: 0.6, longReverb: 0.5 },
  vibesLead: { delay: 0.6, longReverb: 0.5 },
  whineLead: { delay: 0.6, longReverb: 0.5 }
};
const EFFECT_MOVE_CHANCE = 0.3;
/** Attack and release in seconds. */
const ENVELOPE_MOVES = {
  keysLoop: { attack: [0.002, 0.03], release: [0.4, 0.9] },
  pianoLoop: { attack: [0.002, 0.03], release: [0.35, 0.8] },
  vibesLoop: { release: [0.6, 1.2] }
};

/** A kick from a worn drum break: short, thick and a little overdriven. */
const DUSTY_KICK = {
  ...INSTRUMENT_PRESETS.breakKick,
  startFrequency: 150,
  endFrequency: 50,
  decay: 0.34,
  click: 0.4,
  drive: 3.4
};
/** Lower and thicker than a snare for fast music. */
const DUSTY_SNARE = {
  ...INSTRUMENT_PRESETS.breakSnare,
  tone: 178,
  toneDecay: 0.1,
  toneLevel: 0.8,
  noiseLowCut: 1300,
  noiseDecay: 0.19
};
const ROUND_BASS = {
  engine: 'synth',
  oscillators: [{ wave: 'sine' }, { wave: 'triangle', gain: 0.5 }, { wave: 'sawtooth', gain: 0.25 }],
  filter: { frequency: 600, q: 0.8, envelope: 0.8, decay: 0.2, sustain: 0.4, keyTrack: 0.3 },
  amp: { attack: 0.006, decay: 0.3, sustain: 0.8, release: 0.08 },
  body: { drive: 2 },
  gain: 0.45
};
/** Felt more than heard: a long sine with just enough overtones to be followed on small speakers. */
const DEEP_BASS = {
  engine: 'synth',
  oscillators: [{ wave: 'sine' }, { wave: 'triangle', gain: 0.3 }],
  filter: { frequency: 320, q: 0.6, envelope: 0.5, decay: 0.25, sustain: 0.5, keyTrack: 0.3 },
  amp: { attack: 0.008, decay: 0.4, sustain: 0.85, release: 0.1 },
  body: { drive: 2.2 },
  gain: 0.5
};
/** A vibraphone with soft mallets behind a curtain: its bright upper modes made the loop too cheerful. */
const DUSKY_VIBES = {
  ...INSTRUMENT_PRESETS.vibraphone,
  modes: [
    { ratio: 1, amplitude: 1, decay: 4 },
    { ratio: 3.98, amplitude: 0.08, decay: 0.7 }
  ],
  strike: { amplitude: 0.03, decay: 0.01, cutoffRatio: 2 },
  body: { filters: [{ type: 'lowpass', frequency: 1400, q: 0.5 }] }
};
/** Closer to the struck metal of a real electric piano than to a synth: fewer overtones, and a wooden case around them. */
const WOODEN_KEYS = {
  ...INSTRUMENT_PRESETS.electricPiano,
  index: 1.1,
  indexSustain: 0.1,
  tine: { ratio: 14, index: 0.3, decay: 0.05 },
  body: {
    filters: [
      { type: 'peaking', frequency: 240, q: 0.9, gain: 3 },
      { type: 'lowpass', frequency: 3000, q: 0.5 }
    ]
  }
};
/** The thin synth that whines over the hip hop of the west coast, kept low and dark. */
const WHINE = {
  engine: 'synth',
  oscillators: [{ wave: 'sine' }, { wave: 'sawtooth', gain: 0.3 }],
  filter: { frequency: 1300, q: 1.2, envelope: 0.4, decay: 0.3, sustain: 0.6, keyTrack: 0.4 },
  amp: { attack: 0.02, decay: 0.3, sustain: 0.85, release: 0.25 },
  vibrato: { rate: 5.2, depth: 12, delay: 0.35, fadeIn: 0.4 },
  glide: 0.09,
  gain: 0.2
};

const PHASER = { type: 'phaser', rate: 0.25, stages: 4, frequency: 900, depth: 600, mix: 0 };
/** What makes the loop sound sampled: a light crush and the wow of a worn record. */
const DUST = [
  { type: 'crusher', bits: 6, mix: 0.2 },
  { type: 'chorus', rate: 0.6, depth: 0.0025, mix: 0.35 }
];
const LOOP_CHANNEL = {
  reverb: 0.2,
  delay: 0.15,
  sidechain: 0.35,
  highpass: 160,
  lowpass: OPEN_CUTOFF,
  humanize: 0.012,
  inserts: [...DUST, PHASER]
};
const LAYER_CHANNEL = { reverb: 0.45, sidechain: 0.4, highpass: 220, lowpass: 3500 };
const LEAD_CHANNEL = { delay: 0.4, reverb: 0.3, sidechain: 0.25, highpass: 200, humanize: 0.012, minIntensity: 0.4 };
const BASS_CHANNEL = { sidechain: 0.35, highpass: 32 };

export const CHANNELS = {
  kick: { instrument: DUSTY_KICK, volume: -2, sidechainSource: true, highpass: 30 },
  snare: {
    instrument: DUSTY_SNARE,
    volume: -2,
    reverb: 0.15,
    humanize: 0.008,
    inserts: [{ type: 'saturation', drive: 3, mix: 0.4 }]
  },
  ghostSnare: { instrument: DUSTY_SNARE, volume: -8, humanize: 0.012 },
  closedHat: { instrument: 'closedHat', volume: 5, pan: 0.12, humanize: 0.012 },
  openHat: { instrument: 'openHat', volume: 0, pan: 0.12 },
  crash: { instrument: 'crash', volume: -6, reverb: 0.3 },
  roundBass: { instrument: ROUND_BASS, volume: -11, ...BASS_CHANNEL },
  deepBass: { instrument: DEEP_BASS, volume: -11, ...BASS_CHANNEL },
  keysLoop: { instrument: WOODEN_KEYS, volume: -9, ...LOOP_CHANNEL },
  pianoLoop: { instrument: 'piano', volume: -6, ...LOOP_CHANNEL },
  vibesLoop: { instrument: DUSKY_VIBES, volume: -8, ...LOOP_CHANNEL },
  strings: { instrument: 'strings', volume: -5, ...LAYER_CHANNEL },
  choir: { instrument: 'choir', volume: -10, ...LAYER_CHANNEL },
  pad: { instrument: 'warmPad', volume: -6, ...LAYER_CHANNEL },
  keysLead: { instrument: 'electricPiano', volume: -4, ...LEAD_CHANNEL },
  vibesLead: { instrument: 'vibraphone', volume: -4, ...LEAD_CHANNEL },
  whineLead: { instrument: WHINE, volume: -8.5, ...LEAD_CHANNEL },
  reverseCymbal: { instrument: 'reverseCymbal', volume: -10, reverb: 0.3 }
};

/** Takes the common options, form: 'short' for a one-minute version, and round, as the other genres do. */
export function generateHipHop(options = {}) {
  return composeHipHop(options, { title: 'Hip hop', swing: SWING, channels: CHANNELS, addRhythm });
}

/**
 * The song around a rhythm section, which hip-hop-v2.js replaces.
 * @param {object} options
 * @param {object} style
 * @param {string} style.title
 * @param {number|((random:object) => number)} style.swing
 * @param {object} style.channels
 * @param {(builder:object, parts:object) => void} style.addRhythm Adds the drums and the bass.
 */
export function composeHipHop(options, { title, swing, channels, addRhythm }) {
  const round = options.round ?? 0;
  const isShort = options.form === 'short';
  const { random, key, sections, totalBars, timeline, builder, finish } = startGenreSong(options, {
    genre: 'hipHop',
    title,
    keys: ['C', 'D', 'E', 'F', 'G', 'A'],
    // The major sixth of the Dorian mode made half of its songs too cheerful.
    mode: 'minor',
    tempos: [86, 88, 90, 92, 94],
    form: isShort ? formByTurns(SHORT_FORMS, round) : FORM,
    progressions: PROGRESSIONS.hipHop,
    round,
    barsPerChord: BARS_PER_CHORD,
    channels,
    reverb: 'room',
    longReverb: 'hall',
    delay: { beats: 0.75, feedback: 0.3 },
    swing
  });
  const roundRandom = part => random.fork(round === 0 ? part : `${part} round ${round}`);
  const pickSound = channels => roundRandom(`sound of ${channels[0]}`).pick(channels);
  const chords = diatonicSevenths(timeline, key);
  const loopChannel = pickSound(LOOP_CHANNELS);

  addRhythm(builder, {
    drumSections: sections.filter(({ name }) => name !== 'breakdown'),
    bassSections: sectionsNamed(sections, ...PARTS_WITH_BASS),
    chords,
    bassChannel: pickSound(BASS_CHANNELS),
    totalBars,
    roundRandom
  });
  addLoop(builder, sections, chords, { channel: loopChannel, rhythm: roundRandom('loop').pick(LOOPS) });
  const choruses = sectionsNamed(sections, 'chorus');
  addLayer(builder, choruses, chords, pickSound(LAYER_CHANNELS));
  addRiff(builder, choruses, key, { channel: pickSound(LEAD_CHANNELS), riff: roundRandom('riff').pick(RIFFS) });
  addEffectMoves(builder, {
    moves: EFFECT_MOVES,
    totalBars,
    random: roundRandom('effects'),
    chance: EFFECT_MOVE_CHANCE
  });
  addEnvelopeMoves(builder, { moves: ENVELOPE_MOVES, totalBars, random: roundRandom('envelopes') });
  addTransitions(builder, sections);
  return finish(isShort ? undefined : 'verse');
}

export const beatOf = bar => bar * BEATS_PER_BAR;

/** The drums with their rests, and the bass that falls with the kick. */
function addRhythm(builder, { drumSections, bassSections, chords, bassChannel, totalBars, roundRandom }) {
  const kicks = roundRandom('kicks').pick(KICKS);
  addDrums(builder, drumSections, { kicks, random: roundRandom('drums') });
  addBass(builder, bassSections, chords, { channel: bassChannel, kicks, random: roundRandom('bass') });
  addGaps(builder, { parts: RHYTHM_GAPS, totalBars, random: roundRandom('gaps') });
}

/** The same two bars of the kick over and over, with a fill at the end of every fourth, and hats that take turns over it. */
function addDrums(builder, sections, { kicks, random }) {
  const kickBars = kicks.split('  ');
  const hats = random.shuffle(HATS).slice(0, 2);
  const ghosts = random.shuffle(GHOST_SNARES).slice(0, 2);
  for (const { startBar, bars } of sections) {
    for (let bar = 0; bar < bars; bar++) {
      const beat = beatOf(startBar + bar);
      const isFill = (bar + 1) % FILL_BARS === 0;
      builder.pattern('kick', beat, isFill ? FILL.kick : kickBars[bar % kickBars.length]);
      builder.pattern('snare', beat, isFill ? FILL.snare : SNARE);
      builder.pattern('closedHat', beat, hats[bar % hats.length]);
      if (isFill) {
        builder.note('openHat', beat + 3.5, 60, 0.5, 0.7);
      } else {
        builder.pattern('ghostSnare', beat, ghosts[bar % ghosts.length]);
      }
    }
  }
}

/** One bassline for the whole song: a note with every kick, each with its own place in the chord. */
function addBass(builder, sections, timeline, { channel, kicks, random }) {
  const hits = heldHits(kicks);
  // A chord begins on its root, whatever the line does after that.
  const tones = hits.map(({ offset }) => (offset % beatOf(BARS_PER_CHORD) === 0 ? 0 : random.pick(BASS_TONES)));
  forEachRepeat(sections, patternLength(kicks) * STEP_BEATS, start => {
    hits.forEach(({ offset, beats, velocity }, index) => {
      const beat = start + offset;
      const chord = chordAt(timeline, beat);
      const midi = rootInRange({ rootPc: chord.rootPc + chord.intervals[tones[index]] }, BASS_LOW);
      builder.note(channel, beat, midi, Math.min(beats, LONGEST_BASS_BEATS) * LOOP_SHARE, velocity);
    });
  });
}

function addLoop(builder, sections, timeline, { channel, rhythm }) {
  const voiced = voiceTimeline(timeline, { ...LOOP_RANGE, voices: 4 });
  const hits = heldHits(rhythm);
  forEachRepeat(sections, patternLength(rhythm) * STEP_BEATS, start => {
    for (const { offset, beats, velocity } of hits) {
      const beat = start + offset;
      const untilNextChord = beatOf(BARS_PER_CHORD) - (beat % beatOf(BARS_PER_CHORD));
      const duration = Math.min(beats, untilNextChord) * LOOP_SHARE;
      builder.chord(channel, beat, notesAt(voiced, beat), duration, velocity, { strum: STRUM_BEATS });
    }
  });
  for (const { name, startBar, endBar } of sections) {
    const isMuffled = !PARTS_WITH_BASS.includes(name);
    builder.automate(channel, beatOf(startBar), 'cutoff', isMuffled ? MUFFLED_CUTOFF : OPEN_CUTOFF);
    if (name === 'breakdown') {
      const middle = beatOf((startBar + endBar) / 2);
      builder.automate(channel, middle, 'cutoff', OPEN_CUTOFF, beatOf(endBar) - middle);
    }
  }
}

/** The hits of a pattern with how long each lasts until the next one, in beats. */
function heldHits(pattern) {
  const hits = parsePattern(pattern);
  const length = patternLength(pattern);
  return hits.map(({ step, velocity }, index) => ({
    offset: step * STEP_BEATS,
    beats: ((hits[index + 1]?.step ?? length) - step) * STEP_BEATS,
    velocity
  }));
}

/** Calls play with the beat of each repeat of a pattern that lasts the given number of beats. */
export function forEachRepeat(sections, patternBeats, play) {
  for (const { startBar, endBar } of sections) {
    for (let beat = beatOf(startBar); beat < beatOf(endBar); beat += patternBeats) {
      play(beat);
    }
  }
}

function addLayer(builder, sections, timeline, channel) {
  const voiced = voiceTimeline(timeline, { low: 55, high: 72, voices: 3 });
  for (const section of sections) {
    for (const { beat, duration, notes } of chordsIn(voiced, section)) {
      builder.chord(channel, beat, notes, duration, LAYER_VELOCITY);
    }
  }
}

function addRiff(builder, sections, { tonicPc }, { channel, riff }) {
  const tonic = rootInRange({ rootPc: tonicPc }, RIFF_LOW);
  forEachRepeat(sections, beatOf(RIFF_BARS), start => {
    riff.forEach(([offset, interval], index) => {
      const nextOffset = riff[index + 1]?.[0] ?? beatOf(RIFF_BARS);
      const duration = Math.min(nextOffset - offset, LONGEST_RIFF_BEATS);
      const slides = channel === GLIDING_LEAD && index > 0;
      const extra = slides ? { glideFrom: tonic + riff[index - 1][1] } : {};
      builder.note(channel, start + offset, tonic + interval, duration, RIFF_VELOCITY, extra);
    });
  });
}

function addTransitions(builder, sections) {
  for (const { endBar } of sectionsNamed(sections, 'breakdown')) {
    addBuildUp(builder, { drum: null, riser: 'reverseCymbal' }, beatOf(endBar), {
      rollBeats: 0,
      riserBeats: beatOf(1)
    });
  }
  for (const { startBar } of sectionsNamed(sections, 'chorus')) {
    builder.note('crash', beatOf(startBar), 49, 4, 0.7);
  }
}
