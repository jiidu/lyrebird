/*
 * Jazz for a small combo in a late bar, at about 145 bpm:
 *   head → solo → breakdown → solo → head
 * A double bass walks in quarter notes, a ride cymbal and brushes swing over it, and a piano or a guitar answers with
 * short chords. Two soloists, one of them usually on a trumpet or a saxophone, take turns from one part to the next. The
 * head states a simple theme. The solo plays short phrases on the same chords, each of them said twice
 * with another ending, so that it has a thread to follow. In the breakdown the drums rest and the bass plays in two.
 */

import { PROGRESSIONS, chordAt, notesAt, voiceTimeline } from '../compose/harmony.js';
import { addEffectMoves } from '../compose/effect-moves.js';
import { addEnvelopeMoves } from '../compose/envelope-moves.js';
import { addMelody } from '../compose/anthem.js';
import { HOOK_MOODS, createHook } from '../compose/lead.js';
import { mod } from '../core/units.js';
import { INSTRUMENT_PRESETS } from '../instruments/presets.js';
import { parsePattern } from '../music/notation.js';
import { chordsIn, formByTurns, rootInRange, sectionsNamed, startGenreSong } from '../compose/arrangement.js';

const BEATS_PER_BAR = 4;
const SEMITONES_PER_OCTAVE = 12;
const SECONDS_PER_MINUTE = 60;
const BARS_PER_CHORD = 1;
/** Where the second eighth of a beat falls: a triplet late, which is what swings. */
export const OFFBEAT = 2 / 3;

const FORM = [
  { name: 'head', bars: 16 },
  { name: 'solo', bars: 32 },
  { name: 'breakdown', bars: 16 },
  { name: 'solo', bars: 16 },
  { name: 'head', bars: 16 }
];
/** About a minute, for the demo. The rounds of an endless song take these in turn. The progressions last eight bars. */
const SHORT_FORMS = [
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
const RIDES = ['X.xoX.xo', 'X.xoX.x.', 'X.x.X.xo'];
export const HAT_FOOT = '..x...x.';
/** Brushes that sweep the snare on every beat and lean on the backbeat. */
export const BRUSHES = 'o.x.o.x.';
/** Now and then the drummer answers the soloist. */
const SNARE_COMMENTS = ['...g....', '.....g.g', '.g...g..', '........', '.......o'];
/** So soft that it is felt rather than heard. */
const FEATHERED_KICK = 'g.g.g.g.';

/** Two bars of chords each: they fall between the notes of the melody rather than under them. */
const COMPING = [
  'X..x.... ...x....',
  '...X.... X..x....',
  'X....x.. ...x..x.',
  '.x....X. .x......',
  'X..x.... .x....x.'
];
const COMP_BEATS = 0.55;
/** The thumb of a guitarist goes over the strings one by one. */
const STRUM_BEATS = 0.03;
const BREAKDOWN_CHORD_VELOCITY = 0.55;
const COMP_CHANNELS = ['pianoComp', 'guitarComp', 'keysComp'];
/** The soloists of a song. Nearly every band has a horn, and the vibraphone is the horns' most frequent partner. */
const FRONT_LINES = [
  ['vibesSolo', 'trumpetSolo'],
  ['vibesSolo', 'saxSolo'],
  ['trumpetSolo', 'saxSolo'],
  ['pianoSolo', 'trumpetSolo'],
  ['guitarSolo', 'saxSolo'],
  ['vibesSolo']
];
/** They tie their notes together on one breath; gaps made them sound detached from the band. */
export const HORNS = ['trumpetSolo', 'saxSolo'];
const LONGEST_TIED_BEATS = 3;
/**
 * A note of the theme that a horn holds for this long ends in a pickup that leads on: held alone it was dull. Only the
 * last note of a phrase is this long. In the middle of one the pickup played what the theme went on with, to and fro.
 */
const PICKUP_FROM_BEATS = LONGEST_TIED_BEATS;
const PICKUP_VELOCITY = 0.6;
/** Notes closer than this are on the same breath, and the second one is slurred from the first. */
const SLUR_GAP_BEATS = 0.05;
const SLUR_SECONDS = 0.045;
/** Which chords go with which soloist: nobody accompanies on the instrument that they solo on. */
const SAME_PLAYER = { pianoSolo: 'pianoComp', guitarSolo: 'guitarComp' };

/** E1 to B2: the lowest string of a double bass and up. */
export const BASS_RANGE = { low: 28, high: 47 };
export const WALK_SHARE = 0.92;
/** The last beat of a bar leans towards the next root from a semitone below or above. */
const APPROACHES = [-1, 1];

/** Two-bar rhythms of the solo. Every one of them ends in a rest, which is where the comping answers. */
const SOLO_RHYTHMS = [
  'x.xx.x.. X.......',
  '..xxx.x. ..X.....',
  'X..x.xx. x.......',
  '.xx.x..x X.......',
  'x.x.xxx. ..X.....',
  '...xx.x. x..X....'
];
const SOLO_RHYTHM_BARS = 2;
/** The soloist breathes: some of the phrases are left out. */
const SOLO_REST_CHANCE = 0.2;
/** How many notes of the scale a line moves at a time: mostly the next one. */
const SOLO_STEPS = [1, 1, 1, 1, 2];
const TURN_CHANCE = 0.3;
export const LONGEST_SOLO_BEATS = 1.5;
export const LONGEST_HORN_ENDING_BEATS = 2.5;
/** C4 to A5 would be a bright solo; this one stays in the warm middle, G3 to D5. */
const SOLO_RANGE = { low: 55, high: 74 };
/** How high the thirds of a solo may climb: it begins low, tells its story and comes down again. */
const SOLO_PEAKS = [67, SOLO_RANGE.high, 70];
/**
 * The chords change in every bar, and a theme that kept to the same place in each of them leapt up and down by sixths and
 * sevenths, which sounded odd on the trumpet. Saving a leap of more than a fourth is worth another note of the chord.
 */
const HEAD_PLACEMENT = { range: { low: 55, high: 70 }, otherNoteCost: 25 };

const EFFECT_MOVES = {
  vibesSolo: { vibrato: 1, longReverb: 0.4, delay: 0.3 },
  pianoSolo: { longReverb: 0.4 },
  guitarSolo: { vibrato: 0.8, longReverb: 0.4, delay: 0.3 },
  trumpetSolo: { vibrato: 0.8, longReverb: 0.4, delay: 0.3 },
  saxSolo: { vibrato: 0.8, longReverb: 0.4 },
  guitarComp: { vibrato: 0.7 },
  keysComp: { vibrato: 0.8 }
};
const EFFECT_MOVE_CHANCE = 0.35;
/** Attack and release in seconds: the touch of the players, so the ranges are narrow. */
const ENVELOPE_MOVES = {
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

const CHANNELS = {
  bass: { instrument: DOUBLE_BASS, volume: 4, reverb: 0.18, highpass: 35, humanize: 0.008 },
  ride: { instrument: 'ride', volume: 10, pan: 0.25, reverb: 0.25, humanize: 0.008 },
  hatFoot: { instrument: 'closedHat', volume: 8, pan: -0.2, reverb: 0.1 },
  brushes: { instrument: BRUSH, volume: 3, pan: -0.05, reverb: 0.25 },
  snare: { instrument: 'snare', volume: -3, reverb: 0.3, humanize: LOOSE },
  kick: { instrument: 'softKick', volume: -5 },
  crash: { instrument: 'crash', volume: -2, reverb: 0.3 },
  pianoComp: { instrument: 'piano', volume: -3, ...COMP_CHANNEL },
  guitarComp: { instrument: 'nylonGuitar', volume: -1, ...COMP_CHANNEL },
  keysComp: { instrument: 'electricPiano', volume: -7, ...COMP_CHANNEL },
  vibesSolo: { instrument: 'vibraphone', volume: -1, ...SOLO_CHANNEL, inserts: [{ ...VIBRATO, mix: 0.35 }] },
  pianoSolo: { instrument: 'piano', volume: 4, ...SOLO_CHANNEL },
  guitarSolo: { instrument: JAZZ_GUITAR, volume: 5, ...SOLO_CHANNEL },
  trumpetSolo: { instrument: TRUMPET, volume: -2, ...HORN_CHANNEL },
  saxSolo: { instrument: TENOR_SAX, volume: -4.5, ...HORN_CHANNEL }
};

/** Takes the common options, form: 'short' for a one-minute version, and round, as the other genres do. */
export function generateJazz(options = {}) {
  return composeJazz(options, { title: 'Jazz', addDrums, addBass, addSolo });
}

/**
 * The song that the combo plays. The players decide how: jazz-v2.js has others in the place of these.
 * @param {object} options
 * @param {object} players
 * @param {string} players.title
 * @param {(builder:object, sections:object[], random:object) => void} players.addDrums
 * @param {(builder:object, sections:object[], timeline:object[], random:object) => void} players.addBass
 * @param {(builder:object, section:object, timeline:object[], solo:object) => void} players.addSolo
 * @param {(slide:object, seconds:number) => object} [players.touchOfHorn] The slide into a note and its length, as the
 *   event fields that a horn plays it with.
 */
export function composeJazz(options, { title, addDrums, addBass, addSolo, touchOfHorn }) {
  const round = options.round ?? 0;
  const isShort = options.form === 'short';
  const { random, key, sections, totalBars, timeline, builder, finish } = startGenreSong(options, {
    genre: 'jazz',
    title,
    keys: ['C', 'D', 'F', 'G', 'A', 'A#'],
    mode: 'minor',
    // Slower songs dragged: one was liked only when it was sped up to 160.
    tempos: [134, 138, 144, 150, 158],
    form: isShort ? formByTurns(SHORT_FORMS, round) : FORM,
    progressions: PROGRESSIONS.jazz,
    round,
    barsPerChord: BARS_PER_CHORD,
    channels: CHANNELS,
    reverb: 'chamber',
    longReverb: 'hall',
    delay: { beats: 1, feedback: 0.2 }
  });
  const roundRandom = part => random.fork(round === 0 ? part : `${part} round ${round}`);
  const soloistRandom = roundRandom('soloists');
  const soloists = soloistRandom.shuffle(soloistRandom.pick(FRONT_LINES));
  const soloistOf = section => soloists[sections.indexOf(section) % soloists.length];
  const compChannel = roundRandom('comping sound').pick(
    COMP_CHANNELS.filter(channel => !soloists.some(soloist => SAME_PLAYER[soloist] === channel))
  );
  const theme = swungHook(createTheme(roundRandom('theme')));
  const themeFor = soloist => (HORNS.includes(soloist) ? tiedHook(theme) : theme);
  const partsWithBeat = sections.filter(({ name }) => name !== 'breakdown');

  addDrums(builder, partsWithBeat, roundRandom('drums'));
  addBass(builder, sections, timeline, roundRandom('bass'));
  addComping(builder, partsWithBeat, timeline, { channel: compChannel, random: roundRandom('comping') });
  addHeldChords(builder, sectionsNamed(sections, 'breakdown'), timeline, compChannel);
  const hornPlayer = createHornPlayer(builder, timeline, touchOfHorn);
  const playerFor = soloist => (HORNS.includes(soloist) ? hornPlayer : builder);
  for (const section of sectionsNamed(sections, 'head', 'breakdown')) {
    addMelody(playerFor(soloistOf(section)), section, timeline, {
      hook: themeFor(soloistOf(section)),
      channel: soloistOf(section),
      placement: HEAD_PLACEMENT
    });
  }
  for (const section of sectionsNamed(sections, 'solo')) {
    addSolo(playerFor(soloistOf(section)), section, timeline, {
      key,
      channel: soloistOf(section),
      random: roundRandom(`solo at ${section.startBar}`)
    });
  }
  addEffectMoves(builder, {
    moves: EFFECT_MOVES,
    totalBars,
    random: roundRandom('effects'),
    chance: EFFECT_MOVE_CHANCE
  });
  addEnvelopeMoves(builder, { moves: ENVELOPE_MOVES, totalBars, random: roundRandom('envelopes') });
  return finish();
}

export const beatOf = bar => bar * BEATS_PER_BAR;

/** The beat of a swung eighth, counted from the start of its pattern. */
const swungBeat = eighth => Math.floor(eighth / 2) + (eighth % 2) * OFFBEAT;

/** Two hooks in a row: the second begins like the first and goes on with a new idea, so that the theme develops. */
function createTheme(random) {
  const [first, other] = [0, 1].map(() => createHook(random, { mood: HOOK_MOODS.lyrical }));
  const middle = beatOf(first.bars) / 2;
  const second = [
    ...first.notes.filter(({ offset }) => offset < middle),
    ...other.notes.filter(({ offset }) => offset >= middle)
  ];
  const shifted = second.map(note => ({ ...note, offset: note.offset + beatOf(first.bars) }));
  return { ...first, bars: 2 * first.bars, notes: [...first.notes, ...shifted] };
}

/** A hook is written in 16ths; every note off the beat moves to the swung eighth. */
function swungHook(hook) {
  const swung = hook.notes.map(({ offset }) => Math.floor(offset) + (Number.isInteger(offset) ? 0 : OFFBEAT));
  const notes = hook.notes.map((note, index) => {
    const untilNext = (swung[index + 1] ?? beatOf(hook.bars)) - swung[index];
    return { ...note, offset: swung[index], duration: Math.min(note.duration, untilNext) };
  });
  return { ...hook, notes };
}

/** Every note lasts until the next one, as long as the breath does. */
function tiedHook(hook) {
  const notes = hook.notes.map((note, index) => {
    const next = hook.notes[index + 1]?.offset ?? beatOf(hook.bars);
    return { ...note, duration: Math.min(next - note.offset, LONGEST_TIED_BEATS) };
  });
  return { ...hook, notes };
}

/**
 * Takes the place of the builder for the horns: slurs the notes of one breath together, and ends the long notes of a
 * tune in two short ones that lead on to the next.
 */
function createHornPlayer(builder, timeline, touchOfHorn = slide => slide) {
  const player = Object.create(builder);
  let previous = null;
  const slur = (channel, beat, midi, duration, velocity) => {
    const isSameBreath = previous?.channel === channel && beat >= previous.beat && beat - previous.end < SLUR_GAP_BEATS;
    const slide = isSameBreath && previous.midi !== midi ? { glideFrom: previous.midi, glide: SLUR_SECONDS } : {};
    const seconds = (duration * SECONDS_PER_MINUTE) / builder.song.bpm;
    builder.note(channel, beat, midi, duration, velocity, touchOfHorn(slide, seconds));
    previous = { channel, beat, midi, end: beat + duration };
  };
  player.note = (channel, beat, midi, duration, velocity, { hasPickup = true } = {}) => {
    if (!hasPickup || duration < PICKUP_FROM_BEATS) {
      slur(channel, beat, midi, duration, velocity);
      return player;
    }
    const end = beat + duration;
    const pickupBeat = Math.ceil(end) - 1;
    slur(channel, beat, midi, pickupBeat - beat, velocity);
    let line = { midi, direction: midi > SOLO_PEAKS[0] ? -1 : 1 };
    for (const pickup of [pickupBeat, pickupBeat + OFFBEAT].filter(start => start < end)) {
      const notes = notesOf(chordAt(timeline, pickup).pitchClasses, HEAD_PLACEMENT.range);
      line = moveAlong(notes, line.midi, line.direction, 1);
      const until = pickup === pickupBeat ? Math.min(pickupBeat + OFFBEAT, end) : end;
      slur(channel, pickup, line.midi, until - pickup, velocity * PICKUP_VELOCITY);
    }
    return player;
  };
  return player;
}

export function addSwungPattern(builder, channel, startBar, pattern) {
  for (const { step, velocity } of parsePattern(pattern)) {
    builder.note(channel, beatOf(startBar) + swungBeat(step), 60, 0.25, velocity);
  }
}

function addDrums(builder, sections, random) {
  for (const { startBar, endBar } of sections) {
    builder.note('crash', beatOf(startBar), 49, 4, 0.6);
    for (let bar = startBar; bar < endBar; bar++) {
      addSwungPattern(builder, 'ride', bar, random.pick(RIDES));
      addSwungPattern(builder, 'hatFoot', bar, HAT_FOOT);
      addSwungPattern(builder, 'brushes', bar, BRUSHES);
      addSwungPattern(builder, 'snare', bar, random.pick(SNARE_COMMENTS));
      addSwungPattern(builder, 'kick', bar, FEATHERED_KICK);
    }
  }
}

/** One line through the whole song: each bar goes on from where the one before it ended. */
function addBass(builder, sections, timeline, random) {
  let previous = (BASS_RANGE.low + BASS_RANGE.high) / 2;
  for (const { name, startBar, endBar } of sections) {
    const barOfBass = name === 'breakdown' ? bassInTwo : walkingBar;
    for (let bar = startBar; bar < endBar; bar++) {
      const start = beatOf(bar);
      const notes = barOfBass(timeline, start, previous, random);
      const beats = BEATS_PER_BAR / notes.length;
      notes.forEach((midi, index) =>
        builder.note('bass', start + index * beats, midi, beats * WALK_SHARE, index % 2 === 0 ? 0.85 : 0.75)
      );
      previous = notes.at(-1);
    }
  }
}

/** Begins on the root of the chord, goes through two other notes of it and leans towards the next root. */
function walkingBar(timeline, start, previous, random) {
  const chord = chordAt(timeline, start);
  const root = nearestInRange(chord.rootPc, previous, BASS_RANGE);
  const [, third, fifth, seventh] = chord.intervals.map(interval =>
    nearestInRange(chord.rootPc + interval, root, BASS_RANGE)
  );
  const middle = random.pick([
    [third, fifth],
    [fifth, third],
    [seventh, fifth],
    [fifth, seventh]
  ]);
  const nextRoot = nearestInRange(chordAt(timeline, start + BEATS_PER_BAR).rootPc, middle[1], BASS_RANGE);
  const approach = nextRoot + (nextRoot === BASS_RANGE.low ? 1 : random.pick(APPROACHES));
  return [root, ...middle, approach];
}

/** Half notes: the root and the fifth. */
export function bassInTwo(timeline, start, previous) {
  const { rootPc, intervals } = chordAt(timeline, start);
  const root = nearestInRange(rootPc, previous, BASS_RANGE);
  return [root, nearestInRange(rootPc + intervals[2], root, BASS_RANGE)];
}

/** The note of a pitch class that is closest to a target and still within the range, which is wider than an octave. */
function nearestInRange(pitchClass, target, { low, high }) {
  const candidates = [];
  for (let midi = rootInRange({ rootPc: pitchClass }, low); midi <= high; midi += SEMITONES_PER_OCTAVE) {
    candidates.push(midi);
  }
  return nearest(candidates, target);
}

function nearest(notes, target) {
  return notes.reduce((best, midi) => (Math.abs(midi - target) < Math.abs(best - target) ? midi : best));
}

/** Leaves the root to the bass. */
const withoutRoot = timeline =>
  timeline.map(entry => ({ ...entry, chord: { ...entry.chord, intervals: entry.chord.intervals.slice(1) } }));

const voicedForComping = timeline => voiceTimeline(withoutRoot(timeline), { low: 52, high: 69, voices: 3 });

function addComping(builder, sections, timeline, { channel, random }) {
  const voiced = voicedForComping(timeline);
  const strum = channel === 'guitarComp' ? STRUM_BEATS : 0;
  for (const { startBar, endBar } of sections) {
    for (let bar = startBar; bar < endBar; bar += 2) {
      for (const { step, velocity } of parsePattern(random.pick(COMPING))) {
        const beat = beatOf(bar) + swungBeat(step);
        builder.chord(channel, beat, notesAt(voiced, beat), COMP_BEATS, velocity * 0.8, { strum });
      }
    }
  }
}

function addHeldChords(builder, sections, timeline, channel) {
  const voiced = voicedForComping(timeline);
  for (const section of sections) {
    for (const { beat, duration, notes } of chordsIn(voiced, section)) {
      builder.chord(channel, beat, notes, duration * WALK_SHARE, BREAKDOWN_CHORD_VELOCITY);
    }
  }
}

/** Phrases of two bars, in pairs: the second has the rhythm of the first and goes on from where that ended. */
function addSolo(builder, { startBar, endBar }, timeline, { key, channel, random }) {
  let line = { midi: random.int(SOLO_RANGE.low + 5, SOLO_PEAKS[0] - 2), direction: 1 };
  for (let bar = startBar; bar < endBar; bar += 2 * SOLO_RHYTHM_BARS) {
    const hits = parsePattern(random.pick(SOLO_RHYTHMS));
    const third = Math.floor((SOLO_PEAKS.length * (bar - startBar)) / (endBar - startBar));
    const range = { ...SOLO_RANGE, high: SOLO_PEAKS[third] };
    line = addSoloPhrase(builder, { bar, hits, line, range, key, channel, timeline, random });
    if (!random.chance(SOLO_REST_CHANCE)) {
      line = addSoloPhrase(builder, { bar: bar + SOLO_RHYTHM_BARS, hits, line, range, key, channel, timeline, random });
    }
  }
}

/** @returns {{midi:number, direction:number}} Where the line ended and which way it was going. */
function addSoloPhrase(builder, { bar, hits, line, range, key, channel, timeline, random }) {
  let { midi, direction } = line;
  const isHorn = HORNS.includes(channel);
  const share = isHorn ? 1 : WALK_SHARE;
  hits.forEach(({ step, velocity }, index) => {
    const offset = swungBeat(step);
    const beat = beatOf(bar) + offset;
    const chord = chordAt(timeline, beat);
    if (random.chance(TURN_CHANCE)) {
      direction = -direction;
    }
    const isOnBeat = step % 2 === 0;
    const isLast = index === hits.length - 1;
    // Notes on the beat and the one that is held belong to the chord; the others may pass between them.
    const pitchClasses = isOnBeat || isLast ? chord.pitchClasses : passingScale(chord, key);
    ({ midi, direction } = moveAlong(notesOf(pitchClasses, range), midi, direction, random.pick(SOLO_STEPS)));
    const nextOffset = isLast ? beatOf(SOLO_RHYTHM_BARS) : swungBeat(hits[index + 1].step);
    // A horn lets the last note of a phrase ring over the rest: cut short, the phrases were apart from each other.
    const longest = isHorn && isLast ? LONGEST_HORN_ENDING_BEATS : LONGEST_SOLO_BEATS;
    const duration = Math.min(nextOffset - offset, longest) * share;
    builder.note(channel, beat, midi, duration, velocity * 0.9, isHorn ? { hasPickup: false } : {});
  });
  return { midi, direction };
}

/** The key's scale with the notes of the chord in it. A chord note from outside the key replaces its neighbours. */
export function passingScale({ pitchClasses }, { tonicPc, intervals }) {
  const scale = intervals.map(interval => mod(tonicPc + interval, SEMITONES_PER_OCTAVE));
  const borrowed = pitchClasses.filter(pitchClass => !scale.includes(pitchClass));
  const isNextToBorrowed = pitchClass =>
    borrowed.some(note => [1, SEMITONES_PER_OCTAVE - 1].includes(mod(pitchClass - note, SEMITONES_PER_OCTAVE)));
  return [...pitchClasses, ...scale.filter(note => !pitchClasses.includes(note) && !isNextToBorrowed(note))];
}

export function notesOf(pitchClasses, { low, high }) {
  return Array.from({ length: high - low + 1 }, (_, index) => low + index).filter(midi =>
    pitchClasses.includes(mod(midi, SEMITONES_PER_OCTAVE))
  );
}

/** Goes some notes up (1) or down (-1) from a pitch, and turns around at the ends of the range. */
function moveAlong(notes, from, direction, steps) {
  const ahead = towards => notes.filter(midi => (midi - from) * towards > 0);
  const turned = ahead(direction).length > 0 ? direction : -direction;
  const choices = ahead(turned).sort((one, other) => Math.abs(one - from) - Math.abs(other - from));
  return { midi: choices[Math.min(steps, choices.length) - 1], direction: turned };
}
