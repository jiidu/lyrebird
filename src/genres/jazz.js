/*
 * Jazz for a small combo in a late bar, at about 145 bpm:
 *   head → solo → breakdown → solo → head
 * A double bass walks in quarter notes, a ride cymbal and brushes swing over it, and a piano or a guitar answers with
 * short chords. Two soloists, one of them usually on a trumpet or a saxophone, take turns from one part to the next. The
 * head states a simple theme. The solo improvises on the same chords with the rhythms, runs, rests and moves that real
 * soloists were measured to play. In the breakdown the drums rest and the bass plays in two.
 */

import { PROGRESSIONS, chordAt, notesAt, voiceTimeline } from '../compose/harmony.js';
import { addEffectMoves } from '../compose/effect-moves.js';
import { addEnvelopeMoves } from '../compose/envelope-moves.js';
import { addMelody } from '../compose/anthem.js';
import { HOOK_MOODS, createHook } from '../compose/lead.js';
import { improviseEnding, improviseNote, improviseRhythm, placeCells } from '../compose/improvise.js';
import { kindOfChord, nextWalkingNote } from '../compose/walking-bass.js';
import { mod } from '../core/units.js';
import { INSTRUMENT_PRESETS } from '../instruments/presets.js';
import { WALKING_WEIGHTS } from '../learned/jazz-bass.js';
import { JAZZ_DRUMMING } from '../learned/jazz-drums.js';
import { JAZZ_SOLOS } from '../learned/jazz-solos.js';
import { parsePattern } from '../music/notation.js';
import { chordsIn, formByTurns, rootInRange, sectionsNamed, startGenreSong } from '../compose/arrangement.js';

const BEATS_PER_BAR = 4;
const SEMITONES_PER_OCTAVE = 12;
const SECONDS_PER_MINUTE = 60;
const BARS_PER_CHORD = 1;
/** Where the second eighth of a beat falls: a triplet late, which is what swings. */
const OFFBEAT = 2 / 3;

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
/** Brushes that sweep the snare on every beat and lean on the backbeat. */
const BRUSHES = 'o.x.o.x.';
/**
 * How hard the parts are hit that drummers have taught (see learned/jazz-drums.js), on average. The snare answers the
 * soloist and the kick joins in now and then: mostly softly, at times with an accent.
 */
const LEARNED_DRUMS = { ride: 0.8, hatFoot: 0.75, snare: 0.34, kick: 0.34 };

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
const HORNS = ['trumpetSolo', 'saxSolo'];
const LONGEST_TIED_BEATS = 3;
/** A note of the theme that a horn holds for this long ends in a pickup that leads on: held alone it was dull. */
const PICKUP_FROM_BEATS = 2;
const PICKUP_VELOCITY = 0.6;
/** Notes closer than this are on the same breath, and the second one is slurred from the first. */
const SLUR_GAP_BEATS = 0.05;
const SLUR_SECONDS = 0.045;
/** In a run the slur, the attack and the release take these shares of a note, or the notes would smear into each other. */
const RUN_NOTE_SECONDS = 0.25;
const RUN_SHARES = { glide: 0.2, attack: 0.15, release: 0.6 };
/** The pickup of a long note above this one goes down, and that of a lower one up. */
const PICKUP_TURN = 67;
/** Which chords go with which soloist: nobody accompanies on the instrument that they solo on. */
const SAME_PLAYER = { pianoSolo: 'pianoComp', guitarSolo: 'guitarComp' };

/** E1 to B2: the lowest string of a double bass and up. */
const BASS_RANGE = { low: 28, high: 47 };
const WALK_SHARE = 0.92;

/** Only one real gap in twenty between two notes is shorter than this, so no tempo makes a soloist play any faster. */
const FASTEST_NOTE_SECONDS = 0.06;
/** Now and then a short phrase is said again with another ending, which gives the listener a thread to follow. */
const ANSWER_CHANCE = 0.35;
const LONGEST_ANSWERED_BEATS = 8;
const LONGEST_SOLO_BEATS = 1.5;
const LONGEST_HORN_ENDING_BEATS = 2.5;
/** Real soloists lean a little on the first note of a phrase and let the last one go. */
const SOLO_VELOCITIES = { first: 0.85, inner: 0.77, last: 0.7 };
/**
 * Where each soloist plays: about where most of the notes of real ones are, but lower at the top, since listeners found
 * high solos too bright. The horns are a trumpet in its middle and a tenor saxophone.
 */
const SOLO_RANGES = {
  vibesSolo: { low: 58, high: 77 },
  pianoSolo: { low: 57, high: 77 },
  guitarSolo: { low: 55, high: 75 },
  trumpetSolo: { low: 58, high: 77 },
  saxSolo: { low: 55, high: 74 }
};
/** How far below its top each third of a solo stays: it begins lower, tells its story and comes down again. */
const SOLO_HEADROOM = [4, 0, 2];
const HEAD_PLACEMENT = { range: { low: 55, high: 70 } };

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
  const round = options.round ?? 0;
  const isShort = options.form === 'short';
  const { random, key, sections, totalBars, timeline, builder, finish } = startGenreSong(options, {
    genre: 'jazz',
    title: 'Jazz',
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
  const hornPlayer = createHornPlayer(builder, timeline);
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

const beatOf = bar => bar * BEATS_PER_BAR;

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
function createHornPlayer(builder, timeline) {
  const player = Object.create(builder);
  let previous = null;
  const slur = (channel, beat, midi, duration, velocity) => {
    const isSameBreath = previous?.channel === channel && beat >= previous.beat && beat - previous.end < SLUR_GAP_BEATS;
    const seconds = (duration * SECONDS_PER_MINUTE) / builder.song.bpm;
    const slide = { glideFrom: previous?.midi, glide: Math.min(SLUR_SECONDS, seconds * RUN_SHARES.glide) };
    builder.note(channel, beat, midi, duration, velocity, {
      ...(isSameBreath && previous.midi !== midi ? slide : {}),
      ...(seconds < RUN_NOTE_SECONDS ? touchOfRun(seconds) : {})
    });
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
    let line = { midi, direction: midi > PICKUP_TURN ? -1 : 1 };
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

/** How a note of a run begins and ends, in seconds. */
const touchOfRun = seconds => ({ attack: seconds * RUN_SHARES.attack, release: seconds * RUN_SHARES.release });

function addSwungPattern(builder, channel, startBar, pattern) {
  for (const { step, velocity } of parsePattern(pattern)) {
    builder.note(channel, beatOf(startBar) + swungBeat(step), 60, 0.25, velocity);
  }
}

function addDrums(builder, sections, random) {
  for (const section of sections) {
    const { startBar, endBar } = section;
    builder.note('crash', beatOf(startBar), 49, 4, 0.6);
    for (const [part, level] of Object.entries(LEARNED_DRUMS)) {
      addLearnedDrum(builder, section, { part, level, random });
    }
    for (let bar = startBar; bar < endBar; bar++) {
      addSwungPattern(builder, 'brushes', bar, BRUSHES);
    }
  }
}

/** Plays a part beat by beat, each by what it did on the beat before, as the drummers did who taught it. */
function addLearnedDrum(builder, { startBar, endBar }, { part, level, random }) {
  const { beats } = JAZZ_DRUMMING[part];
  let played = 'none';
  for (let beat = beatOf(startBar); beat < beatOf(endBar); beat++) {
    const beatInBar = beat % BEATS_PER_BAR;
    played = random.weighted(beats[beatInBar][played] ?? beats[beatInBar].any);
    for (const place of played === 'none' ? [] : played.split('+')) {
      addDrummersHit(builder, beat, { part, place, level, random });
    }
  }
}

/** One hit with the timing and the strength of a drummer. place is on the beat, or on one of the two triplets after it. */
function addDrummersHit(builder, beat, { part, place, level, random }) {
  const { accents, strengths, timing } = JAZZ_DRUMMING[part];
  const { at, loose } = timing[place];
  const velocity = level * accents[place][beat % BEATS_PER_BAR] * random.pick(strengths);
  builder.note(part, Math.max(0, beat + at + random.pick(loose)), 60, 0.25, Math.min(1, velocity));
}

/** One line through the whole song: each bar goes on from where the one before it ended. */
function addBass(builder, sections, timeline, random) {
  let line = [Math.round((BASS_RANGE.low + BASS_RANGE.high) / 2)];
  for (const { name, startBar, endBar } of sections) {
    for (let bar = startBar; bar < endBar; bar++) {
      const start = beatOf(bar);
      const notes =
        name === 'breakdown' ? bassInTwo(timeline, start, line.at(-1)) : walkingBar(timeline, start, line, random);
      const beats = BEATS_PER_BAR / notes.length;
      notes.forEach((midi, index) =>
        builder.note('bass', start + index * beats, midi, beats * WALK_SHARE, index % 2 === 0 ? 0.85 : 0.75)
      );
      line = notes;
    }
  }
}

/**
 * Four quarter notes, each likely after the one before it. A new chord begins on one of its own notes, mostly the root: the
 * strange ones that the recordings have there are mistakes of their transcription. The rest of the bar may pass through any.
 */
function walkingBar(timeline, start, lineBefore, random) {
  const chord = chordAt(timeline, start);
  const isNewChord = start === 0 || chordAt(timeline, start - 1).rootPc !== chord.rootPc;
  const everyNote = Array.from({ length: SEMITONES_PER_OCTAVE }, (_, pitchClass) => pitchClass);
  const line = [...lineBefore];
  for (let beat = 0; beat < BEATS_PER_BAR; beat++) {
    const pitchClasses = beat === 0 && isNewChord ? chord.pitchClasses : everyNote;
    const previous = line.at(-1);
    const place = {
      previous,
      lastStep: previous - (line.at(-2) ?? previous),
      beat,
      chord: { rootPc: chord.rootPc, kind: kindOfChord(chord.intervals) },
      nextRootPc: chordAt(timeline, start + BEATS_PER_BAR).rootPc,
      isNewChord
    };
    line.push(nextWalkingNote(random, WALKING_WEIGHTS, place, notesOf(pitchClasses, BASS_RANGE)));
  }
  return line.slice(-BEATS_PER_BAR);
}

/** Half notes: the root and the fifth. */
function bassInTwo(timeline, start, previous) {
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

function addSolo(builder, { startBar, endBar }, timeline, { key, channel, random }) {
  const [start, end] = [beatOf(startBar), beatOf(endBar)];
  const { low, high } = SOLO_RANGES[channel];
  let line = { midi: Math.round((low + high) / 2), before: 'start', isPassing: false };
  const phrases = planPhrases(start, end, FASTEST_NOTE_SECONDS * (builder.song.bpm / SECONDS_PER_MINUTE), random);
  phrases.forEach(({ beat, cells }, index) => {
    const third = Math.floor((SOLO_HEADROOM.length * (beat - start)) / (end - start));
    const range = { low, high: high - SOLO_HEADROOM[third] };
    const next = phrases[index + 1];
    const until = next ? next.beat + placeCells(JAZZ_SOLOS, next.cells)[0].offset : end;
    line = addSoloPhrase(builder, { beat, cells, until, line, range, key, channel, timeline, random });
  });
}

/** The phrases of a solo as where each begins and its rhythm. Their lengths and the rests between them are learned. */
function planPhrases(start, end, shortestGap, random) {
  const phrases = [];
  let beat = start;
  const add = cells => {
    phrases.push({ beat, cells });
    const untilNextBeat = cells.length - placeCells(JAZZ_SOLOS, cells).at(-1).offset;
    // The next phrase may begin on the very next beat, unless this one ends too close to it.
    const shortestRest = untilNextBeat < shortestGap ? 1 : 0;
    beat += cells.length + Math.max(Number(random.weighted(JAZZ_SOLOS.restBeats)), shortestRest);
  };
  while (beat < end) {
    const beats = pickLength(JAZZ_SOLOS.phraseBeats, end - beat, random);
    const cells = improviseRhythm(JAZZ_SOLOS, { startBeat: beat, beats, shortestGap }, random);
    const startOfFirst = beat;
    add(cells);
    if (beats > 1 && beats <= LONGEST_ANSWERED_BEATS && random.chance(ANSWER_CHANCE)) {
      // The answer leans on the same beats as the phrase that it repeats.
      beat += (beat - startOfFirst) % 2;
      if (beat + beats <= end) {
        const opening = cells.slice(0, -1);
        add([...opening, improviseEnding(JAZZ_SOLOS, { previous: opening.at(-1), shortestGap }, random)]);
      }
    }
  }
  return phrases;
}

/** A length in beats from a learned table that is no longer than the time that is left. */
function pickLength(table, longest, random) {
  return Number(random.weighted(Object.fromEntries(Object.entries(table).filter(([beats]) => beats <= longest))));
}

/**
 * Plays a phrase that has to be over by the beat until.
 * @returns {object} Where the line ended (see improviseNote).
 */
function addSoloPhrase(builder, { beat: start, cells, until, line, range, key, channel, timeline, random }) {
  const isHorn = HORNS.includes(channel);
  const share = isHorn ? 1 : JAZZ_SOLOS.legato;
  // The first move of a phrase has none before it to follow.
  let current = { ...line, before: 'start', isPassing: false };
  const notes = placeCells(JAZZ_SOLOS, cells);
  notes.forEach(({ offset, isOnBeat }, index) => {
    const beat = start + offset;
    const chord = chordAt(timeline, beat);
    const isLast = index === notes.length - 1;
    const mayPass = !isOnBeat && index < notes.length - 2;
    const surroundings = { chord, scale: passingScale(chord, key), range, isOnBeat, isLast, mayPass };
    current = improviseNote(JAZZ_SOLOS, current, surroundings, random);
    // A horn lets the last note of a phrase ring over the rest: cut short, the phrases were apart from each other.
    const longest = isHorn && isLast ? LONGEST_HORN_ENDING_BEATS : LONGEST_SOLO_BEATS;
    const nextBeat = isLast ? until : start + notes[index + 1].offset;
    const duration = Math.min(nextBeat - beat, longest) * share;
    const velocity = SOLO_VELOCITIES[isLast ? 'last' : index === 0 ? 'first' : 'inner'];
    builder.note(channel, beat, current.midi, duration, velocity, isHorn ? { hasPickup: false } : {});
  });
  return current;
}

/** The key's scale with the notes of the chord in it. A chord note from outside the key replaces its neighbours. */
function passingScale({ pitchClasses }, { tonicPc, intervals }) {
  const scale = intervals.map(interval => mod(tonicPc + interval, SEMITONES_PER_OCTAVE));
  const borrowed = pitchClasses.filter(pitchClass => !scale.includes(pitchClass));
  const isNextToBorrowed = pitchClass =>
    borrowed.some(note => [1, SEMITONES_PER_OCTAVE - 1].includes(mod(pitchClass - note, SEMITONES_PER_OCTAVE)));
  return [...pitchClasses, ...scale.filter(note => !pitchClasses.includes(note) && !isNextToBorrowed(note))];
}

function notesOf(pitchClasses, { low, high }) {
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
