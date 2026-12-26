/*
 * Rally house at about 130 bpm: the house music that played behind the rally games of the first two PlayStations.
 *   intro → groove → breakdown → drive → groove 2 → outro
 * It is the deep house of the 1990s with more bounce: a 909 beat with shuffled hats, a syncopated bass, minor seventh and
 * ninth chords on pads, and piano or synth stabs of the same chords, which are the tune more than any lead is. The drive
 * adds a chopped break and a short hook. The whole mix goes through the sound of the consoles (see music/tone.js).
 */

import { PROGRESSIONS, diatonicSevenths, voiceTimeline } from '../compose/harmony.js';
import { addBassPhrases } from '../compose/bass-phrases.js';
import { BREAKBEATS, addBreakbeat } from '../compose/breakbeats.js';
import { ROLLS, addBuildUp, createBuildUps } from '../compose/build-ups.js';
import { addEffectMoves } from '../compose/effect-moves.js';
import { addEnvelopeMoves } from '../compose/envelope-moves.js';
import { addGaps } from '../compose/gaps.js';
import { HOOK_MOODS, addLead, createHook } from '../compose/lead.js';
import { addStabs } from '../compose/stabs.js';
import { INSTRUMENT_PRESETS } from '../instruments/presets.js';
import { mod } from '../core/units.js';
import { formByTurns, chordsIn, rootInRange, sectionsNamed, startGenreSong } from '../compose/arrangement.js';
import { BASS_LOW, SAW_LEAD, SIZZLING_HAT, bassOpenness } from './club-sounds.js';

const BEATS_PER_BAR = 4;
const BARS_PER_CHORD = 2;
const SEMITONES_PER_OCTAVE = 12;
/** The shuffle of a drum machine: enough to bounce, not enough to limp. */
const SWING = 0.35;

const FORM = [
  { name: 'intro', bars: 16 },
  { name: 'groove', bars: 32 },
  { name: 'breakdown', bars: 16 },
  { name: 'drive', bars: 32 },
  { name: 'groove 2', bars: 16 },
  { name: 'outro', bars: 16 }
];
/** About a minute, for the demo. The rounds of an endless song take these in turn. */
const SHORT_FORMS = [
  [
    { name: 'groove', bars: 8 },
    { name: 'breakdown', bars: 8 },
    { name: 'drive', bars: 16 }
  ],
  [
    { name: 'drive', bars: 16 },
    { name: 'breakdown', bars: 4 },
    { name: 'groove', bars: 12 }
  ],
  [
    { name: 'groove', bars: 12 },
    { name: 'breakdown', bars: 4 },
    { name: 'drive', bars: 16 }
  ],
  [
    { name: 'breakdown', bars: 8 },
    { name: 'drive', bars: 16 },
    { name: 'groove 2', bars: 8 }
  ],
  [
    { name: 'groove', bars: 4 },
    { name: 'breakdown', bars: 4 },
    { name: 'drive', bars: 16 },
    { name: 'groove 2', bars: 8 }
  ],
  [
    { name: 'groove', bars: 16 },
    { name: 'breakdown', bars: 4 },
    { name: 'drive', bars: 8 },
    { name: 'groove 2', bars: 4 }
  ]
];
const GROOVES = ['groove', 'groove 2'];

/** The round draws one of each of these. */
const KICK_CHANNELS = ['kick', 'softKick'];
const STAB_CHANNELS = ['pianoStab', 'keysStab', 'synthStab', 'organStab'];
const PERCUSSION_CHANNELS = ['conga', 'rim', 'tambourine'];
const LEAD_CHANNELS = ['keysLead', 'sawLead'];

const OPEN_HATS = '..X...X...X...X.';
const CLOSED_HATS = ['x.ox.xo.x.ox.xo.', 'xo.xxo.xxo.xxo.x', 'x.oxx.o.x.oxx.ox'];
const SHAKER = 'gxgogxgogxgogxgo';
const PERCUSSION = ['..x..x....x..x..', 'x..x..x...x..x..', '...x..x....x..x.'];
const BREAK_CHANNELS = { kick: 'breakKick', snare: 'breakSnare', hat: 'breakHat' };
const BREAK_OPTIONS = { variation: BREAKBEATS.amenEdit, variationEvery: 4, pitch: 1 };

/** Two-bar basslines for bass-phrases.js. They leave most kicks alone and push against the beat after them. */
const BASS_RHYTHMS = [
  '..X..X.x..X..X..  ..X..X.x..X.x.x.',
  'X..X..X...x..X..  X..X..X...x.x.X.',
  '..X...Xx..X...X.  ..X...Xx..X..xX.'
];
/** Mostly the root, with the octave that makes a house bass bounce. */
const BASS_TONES = ['root', 'root', 'root', 'octave', 'seventhBelow'];
const BASS_STYLES = ['houseBass', 'organBass', 'rollingBass'].map(channel => ({
  channels: [channel],
  rhythms: BASS_RHYTHMS,
  longestNote: 2,
  slideChance: 0.1,
  tones: BASS_TONES
}));

/** One bar of stabs, all of them syncopated: the rhythm that the ear follows through the song. */
const HOUSE_STABS = ['X..x..x...x..x..', '..X..x....X..x..', 'x..X...x..X.....', '..X..X.x......x.'];
/** The chords open over a section as if a filter was turned by hand, in Hz: [start, end]. */
const STAB_CUTOFFS = {
  groove: [900, 5000],
  breakdown: [600, 3500],
  drive: [5000, 9000],
  'groove 2': [6000, 1200]
};
const NINTH = 14;
/** The ninth sits on top of the stab, but never above this note (G5), where it would sound sweet. */
const HIGHEST_STAB = 79;
const PAD_VELOCITY = 0.75;

/** From D#3 up, among the stabs rather than above them, and wide enough that no step needs to be a leap. */
const LEAD_PLACEMENT = { range: { low: 51, high: 67 } };
const LEAD_CHANCE = 0.8;

const RHYTHM_GAPS = {
  closedHat: { chance: 0.2, gaps: ['beat'] },
  conga: { chance: 0.35, gaps: ['notes', 'beat'] },
  rim: { chance: 0.35, gaps: ['notes', 'beat'] },
  tambourine: { chance: 0.35, gaps: ['notes', 'beat'] }
};
const EFFECT_MOVES = {
  pianoStab: { delay: 0.6, longReverb: 0.5 },
  keysStab: { delay: 0.7, longReverb: 0.5 },
  synthStab: { delay: 0.7, phaser: 0.6 },
  organStab: { delay: 0.7, phaser: 0.6 },
  pad: { phaser: 0.6 },
  conga: { delay: 0.6 },
  rim: { delay: 0.6 },
  keysLead: { delay: 0.7, longReverb: 0.6 },
  sawLead: { delay: 0.6, longReverb: 0.5 }
};
const EFFECT_MOVE_CHANCE = 0.35;
/** Attack and release in seconds. The attacks stay short, so that the rhythm is still heard. */
const ENVELOPE_MOVES = {
  pianoStab: { attack: [0.004, 0.04], release: [0.35, 0.7] },
  keysStab: { attack: [0.002, 0.04], release: [0.5, 0.8] },
  synthStab: { attack: [0.003, 0.05], release: [0.25, 0.8] },
  organStab: { attack: [0.003, 0.05], release: [0.12, 0.6] }
};
const LONGEST_RISER_BARS = 4;
const LONGEST_ROLL_BARS = 2;
/** House changes parts with a small gesture, so half of these have no roll. */
const BUILD_UPS = [
  { drum: 'snare', roll: ROLLS.halting, riser: null },
  { drum: 'tom', roll: ROLLS.tumbling, riser: 'reverseCymbal' },
  { drum: null, riser: 'reverseCymbal' },
  { drum: null, riser: 'riser' }
];

/** The hollow bass of a 1990s workstation: an organ's lowest pipes with a knock at the start. */
const ORGAN_BASS = {
  engine: 'synth',
  oscillators: [{ wave: 'sine' }, { wave: 'sine', octave: 1, gain: 0.55 }, { wave: 'square', octave: -1, gain: 0.25 }],
  filter: { frequency: 900, q: 1, envelope: 1.5, decay: 0.08, sustain: 0.3, keyTrack: 0.4 },
  amp: { attack: 0.002, decay: 0.22, sustain: 0.55, release: 0.05 },
  body: { drive: 2.2 },
  gain: 0.4
};
const ORGAN_STAB = { ...INSTRUMENT_PRESETS.organ, amp: { attack: 0.002, decay: 0.25, sustain: 0.4, release: 0.12 } };

const PHASER = { type: 'phaser', rate: 0.3, stages: 4, frequency: 1200, depth: 900, mix: 0 };
const KICK_CHANNEL = { sidechainSource: true, highpass: 30 };
const BASS_CHANNEL = { sidechain: 0.5, highpass: 35 };
const STAB_CHANNEL = { delay: 0.35, reverb: 0.35, sidechain: 0.45, highpass: 220, inserts: [PHASER] };
const LEAD_CHANNEL = { delay: 0.45, reverb: 0.4, sidechain: 0.4, highpass: 220, minIntensity: 0.5 };
const PERCUSSION_CHANNEL = { pan: 0.35, delay: 0.2, reverb: 0.15, minIntensity: 0.3 };

const CHANNELS = {
  kick: { instrument: 'punchKick', volume: -6, ...KICK_CHANNEL },
  softKick: { instrument: 'deepKick', volume: -8.5, ...KICK_CHANNEL },
  clap: { instrument: 'clap', volume: 3, reverb: 0.2 },
  openHat: { instrument: SIZZLING_HAT, volume: 2, pan: -0.1, reverb: 0.08 },
  closedHat: { instrument: 'closedHat', volume: -1, pan: 0.15 },
  shaker: { instrument: 'shaker', volume: -8, pan: -0.3, minIntensity: 0.3 },
  conga: { instrument: 'conga', volume: -10, ...PERCUSSION_CHANNEL },
  rim: { instrument: 'rim', volume: -8, ...PERCUSSION_CHANNEL },
  tambourine: { instrument: 'tambourine', volume: -8, ...PERCUSSION_CHANNEL },
  // The break is texture: thinned out below, so that the straight kick keeps the low end.
  breakKick: { instrument: 'breakKick', volume: -11, highpass: 150 },
  breakSnare: { instrument: 'breakSnare', volume: -6, highpass: 250, reverb: 0.08 },
  breakHat: { instrument: 'ride', volume: -12, pan: -0.15 },
  snare: { instrument: 'breakSnare', volume: -8, reverb: 0.25 },
  tom: { instrument: 'tom', volume: -10, pan: -0.2, reverb: 0.2 },
  crash: { instrument: 'crash', volume: -8, reverb: 0.3, sidechain: 0.4 },
  houseBass: { instrument: 'houseBass', volume: -3.5, ...BASS_CHANNEL },
  organBass: { instrument: ORGAN_BASS, volume: -4.5, ...BASS_CHANNEL },
  rollingBass: { instrument: 'rollingBass', volume: -3.5, ...BASS_CHANNEL },
  // The two pianos hit much harder than the synthesizers, so they are level with those only when turned down this far.
  pianoStab: { instrument: 'piano', volume: -5.5, ...STAB_CHANNEL },
  keysStab: { instrument: 'electricPiano', volume: -10, ...STAB_CHANNEL },
  synthStab: { instrument: 'stab', volume: -4, ...STAB_CHANNEL },
  organStab: { instrument: ORGAN_STAB, volume: -5, ...STAB_CHANNEL },
  pad: {
    instrument: 'warmPad',
    volume: -5.5,
    reverb: 0.5,
    sidechain: 0.55,
    highpass: 180,
    inserts: [{ type: 'chorus', mix: 0.4 }, PHASER]
  },
  keysLead: { instrument: 'electricPiano', volume: -4, ...LEAD_CHANNEL },
  sawLead: { instrument: SAW_LEAD, volume: -4, ...LEAD_CHANNEL },
  riser: { instrument: 'riser', volume: -6, reverb: 0.3 },
  reverseCymbal: { instrument: 'reverseCymbal', volume: -7, reverb: 0.3 }
};

/** Takes the common options, form: 'short' for a one-minute version, and round, as the other genres do. */
export function generateRallyHouse(options = {}) {
  const round = options.round ?? 0;
  const isShort = options.form === 'short';
  const { random, key, sections, totalBars, timeline, builder, finish } = startGenreSong(options, {
    genre: 'rallyHouse',
    title: 'Rally house',
    keys: ['F', 'G', 'A', 'C', 'D', 'E'],
    mode: 'minor',
    tempos: [126, 128, 130, 132],
    form: isShort ? formByTurns(SHORT_FORMS, round) : FORM,
    progressions: PROGRESSIONS.rallyHouse,
    round,
    barsPerChord: BARS_PER_CHORD,
    channels: CHANNELS,
    reverb: 'plate',
    longReverb: 'cavern',
    delay: { beats: 0.75, feedback: 0.4 },
    swing: SWING,
    eras: ['ps1', 'ps2']
  });
  const roundRandom = part => random.fork(round === 0 ? part : `${part} round ${round}`);
  const pickSound = channels => roundRandom(`sound of ${channels[0]}`).pick(channels);
  const chords = diatonicSevenths(timeline, key);
  const partsWithBeat = sections.filter(({ name }) => name !== 'breakdown');

  addDrums(builder, partsWithBeat, {
    kick: pickSound(KICK_CHANNELS),
    percussion: pickSound(PERCUSSION_CHANNELS),
    random: roundRandom('drums')
  });
  const bassStyle = roundRandom('bass').pick(BASS_STYLES);
  for (const section of sectionsNamed(sections, ...GROOVES, 'drive')) {
    addBassPhrases(builder, {
      section,
      timeline: chords,
      low: BASS_LOW,
      // The same draws every time, so that every section has the same bassline.
      random: roundRandom('bass phrases'),
      cutoffAt: bassOpenness(section),
      style: bassStyle
    });
  }
  addPads(builder, sections, chords);
  addChordStabs(builder, sectionsNamed(sections, ...Object.keys(STAB_CUTOFFS)), chords, {
    key,
    channel: pickSound(STAB_CHANNELS),
    rhythm: roundRandom('stabs').pick(HOUSE_STABS)
  });
  addLead(builder, {
    hook: createHook(roundRandom('hook'), { mood: HOOK_MOODS.hypnotic, isLegato: true }),
    channels: [pickSound(LEAD_CHANNELS)],
    sections: sectionsNamed(sections, 'drive'),
    timeline: chords,
    random: roundRandom('lead'),
    chance: LEAD_CHANCE,
    ...LEAD_PLACEMENT
  });
  addGaps(builder, { parts: RHYTHM_GAPS, totalBars, random: roundRandom('gaps') });
  addEffectMoves(builder, {
    moves: EFFECT_MOVES,
    totalBars,
    random: roundRandom('effects'),
    chance: EFFECT_MOVE_CHANCE
  });
  addEnvelopeMoves(builder, { moves: ENVELOPE_MOVES, totalBars, random: roundRandom('envelopes') });
  addTransitions(builder, sections, createBuildUps(roundRandom('build-ups'), BUILD_UPS));
  return finish(isShort ? undefined : 'groove');
}

const beatOf = bar => bar * BEATS_PER_BAR;

/** The intro and the outro are for mixing and leave out the clap; the break runs only in the drive. */
function addDrums(builder, sections, { kick, percussion, random }) {
  const hats = random.pick(CLOSED_HATS);
  const percussionPattern = random.pick(PERCUSSION);
  for (const { name, startBar, bars } of sections) {
    const start = beatOf(startBar);
    builder.pattern(kick, start, 'X...X...X...X...', { bars });
    builder.pattern('closedHat', start, hats, { bars });
    builder.pattern('shaker', start, SHAKER, { bars });
    if (name === 'intro' || name === 'outro') {
      continue;
    }
    builder.pattern('clap', start, '....X.......X...', { bars });
    builder.pattern('openHat', start, OPEN_HATS, { bars, velocity: 0.85 });
    builder.pattern(percussion, start, percussionPattern, { bars });
    if (name === 'drive') {
      addBreakbeat(builder, BREAKBEATS.amen, BREAK_CHANNELS, startBar, bars, BREAK_OPTIONS);
    }
  }
}

/** Held under the whole song, the breakdown and the mixing parts included: they keep it in one piece. */
function addPads(builder, sections, timeline) {
  const voiced = voiceTimeline(timeline, { low: 48, high: 66, voices: 4 });
  for (const section of sections) {
    for (const { beat, duration, notes } of chordsIn(voiced, section)) {
      builder.chord('pad', beat, notes, duration, PAD_VELOCITY);
    }
  }
}

function addChordStabs(builder, sections, timeline, { key, channel, rhythm }) {
  const voiced = voiceTimeline(timeline, { low: 55, high: 67, voices: 4 });
  const chordNotesAt = beat => {
    const { chord, notes } = voiced.findLast(entry => entry.beat <= beat);
    return withNinth(notes, chord, key);
  };
  for (const { name, startBar, endBar, bars } of sections) {
    addStabs(builder, { channel, startBar, bars, rhythm, chordNotesAt, gateAt: () => 1 });
    const [from, to] = STAB_CUTOFFS[name];
    const start = beatOf(startBar);
    builder.automate(channel, start, 'cutoff', from);
    builder.automate(channel, start + 1, 'cutoff', to, beatOf(endBar) - start - 1);
  }
}

/** Adds the ninth that gives deep house its colour, on the chords where the key has it. */
function withNinth(notes, chord, { tonicPc, intervals }) {
  const isInKey = intervals.includes(mod(chord.rootPc + NINTH - tonicPc, SEMITONES_PER_OCTAVE));
  const ninth = rootInRange({ rootPc: chord.rootPc + NINTH }, notes.at(-1) + 1);
  return isInKey && ninth <= HIGHEST_STAB ? [...notes, ninth] : notes;
}

function addTransitions(builder, sections, nextBuildUp) {
  for (const section of sectionsNamed(sections, 'breakdown', 'groove')) {
    addBuildUp(builder, nextBuildUp(), beatOf(section.endBar), {
      rollBeats: beatOf(Math.min(section.bars / 4, LONGEST_ROLL_BARS)),
      riserBeats: beatOf(Math.min(section.bars / 2, LONGEST_RISER_BARS))
    });
  }
  for (const section of sectionsNamed(sections, ...GROOVES, 'drive')) {
    builder.note('crash', beatOf(section.startBar), 49, 4, 0.8);
  }
}
