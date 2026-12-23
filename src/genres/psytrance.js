/*
 * Psychedelic trance at about 140 bpm, in the same parts as trance:
 *   intro → groove → breakdown → climax → groove 2 → outro
 * Under it all, three short bass notes on the root fill the gap after every kick. The harmony is a drone in the Phrygian
 * mode, whose second note is only a semitone above the tonic and gives the music its eastern colour. What moves is the
 * sound: an acid line squelches while its filter turns in a cycle that does not fit the bars, a sequence drifts
 * through a phaser, and zaps and bubbles fly past and dissolve in the echo. The melody is as low and calm as in trance.
 */

import { PROGRESSIONS, chordAt, diatonicSevenths } from '../compose/harmony.js';
import { addBassPhrases } from '../compose/bass-phrases.js';
import { ROLLS, createBuildUps } from '../compose/build-ups.js';
import { addEffectMoves } from '../compose/effect-moves.js';
import { HOOK_MOODS, createHook } from '../compose/lead.js';
import { chordsIn, rootInRange, sectionsNamed, startGenreSong } from '../compose/arrangement.js';
import { scaleIndexToMidi } from '../core/theory.js';
import { INSTRUMENT_PRESETS } from '../instruments/presets.js';
import { BASS_LOW, HOOVER_LEAD, SIZZLING_HAT, SQUARE_LEAD, bassOpenness } from './club-sounds.js';
import {
  ARP_PLACES,
  CLUB_KICK,
  GROOVES,
  addArpeggio,
  addTranceMelody,
  addTransitions,
  tranceForm
} from './trance-parts.js';

const BEATS_PER_BAR = 4;
const STEP_BEATS = 0.25;
const STEPS_PER_BEAT = 4;
const BARS_PER_CHORD = 4;

/** The round draws one of each of these. */
const ARP_CHANNELS = ['arp', 'bellArp'];
const LEAD_CHANNELS = ['squareLead', 'hooverLead', 'metalLead'];

/** Short notes on the root alone, and never on the beat: the kick and the bass together are one rolling sound. */
const ROLLING_BASS = {
  channels: ['bass'],
  rhythms: ['.xxX.xxX.xxX.xxX  .xxX.xxX.xxX.xxX', '.xxX.xxX.xxX.xxX  .xxX.xxX.xxX.XxX'],
  longestNote: 0.8,
  tones: ['root'],
  slideChance: 0
};
const GALLOPING_BASS = {
  ...ROLLING_BASS,
  rhythms: ['..xX..xX..xX..xX  ..xX..xX..xX..xX', '..xX..xX..xX..xX  ..xX..xX..xX.xxX']
};
const BASS_STYLES = [ROLLING_BASS, ROLLING_BASS, GALLOPING_BASS];

const { ROOT, FIFTH, SEVENTH, OCTAVE } = ARP_PLACES;
/** None of these fills a bar, so the sequence keeps turning against the beat. */
const ARP_WALKS = [
  [ROOT, ROOT, OCTAVE, ROOT, FIFTH, ROOT],
  [ROOT, FIFTH, ROOT, ROOT, SEVENTH, ROOT, OCTAVE],
  [ROOT, ROOT, SEVENTH, ROOT, OCTAVE],
  [ROOT, OCTAVE, ROOT, ROOT, FIFTH, ROOT, ROOT, SEVENTH, ROOT, ROOT]
];
/** The low-pass of the sequence over a section, in Hz: [start, end]. */
const ARP_CUTOFFS = {
  intro: [250, 700],
  groove: [500, 3200],
  climax: [1500, 3500],
  'groove 2': [3500, 900],
  outro: [900, 300]
};

/** Acid lines in 16ths as steps of the scale above the chord's root, null being a rest. 1 is the Phrygian second. */
const ACID_LINES = [
  [0, null, 0, 7, 0, 1, null, 0, 0, null, 7, 0, 4, 1, 0, null],
  [0, 0, null, 1, 0, null, 7, 8, 7, null, 0, 0, null, 1, 0, 4],
  [0, null, 7, 0, null, 0, 1, 0, null, 4, 0, null],
  [0, 0, 7, null, 0, 1, 0, null, 0, 6, 7, null]
];
/** F2: the line starts just above the bass. */
const ACID_LOW = 41;
const HIGHEST_DEGREE_ABOVE = 3;
const ACID_SLIDE_CHANCE = 0.3;
const ACID_ACCENT_CHANCE = 0.3;
const ACID_VELOCITIES = { plain: 0.7, accented: 1 };
const ACID_NOTE_SHARES = { plain: 0.6, sliding: 1.05 };
const SLIDE_SECONDS = 0.05;
/** The filter turns once in six beats, against the bars, while a slower swell opens and closes it over eight bars. */
const SQUELCH_CYCLES = [
  { beats: 6, octaves: 0.7 },
  { beats: 32, octaves: 0.8 }
];
/** The acid line gives way to the melody in the climax. */
const CLIMAX_ACID_LEVEL = 0.75;

const FLYING_CHANNELS = ['zap', 'bubble'];
/** Where in the second bar of every two a zap or a bubble may start: away from the beats. */
const FLYING_STEPS = [3, 6, 7, 10, 11, 14];
const FLYING_BARS = 2;
const FLYING_CHANCE = 0.7;
const MOST_FLYING_NOTES = 3;
/** Scale steps above the tonic: tonic, fifth or octave. */
const FLYING_DEGREES = [0, 4, 7];
const FLYING_VELOCITY = 0.85;

const DRONE_VELOCITY = 0.7;
/** A2: the drone holds the root and the fifth here. */
const DRONE_LOW = 45;

const EFFECT_MOVES = {
  acid: { delay: 0.7, longReverb: 0.5, flanger: 0.6 },
  arp: { delay: 0.7, longReverb: 0.4, phaser: 0.8 },
  bellArp: { delay: 0.7, longReverb: 0.4, phaser: 0.8 },
  zap: { longReverb: 0.8, delay: 0.9 },
  bubble: { longReverb: 0.8, delay: 0.9 },
  pluck: { delay: 0.8, longReverb: 0.6 }
};
const EFFECT_MOVE_CHANCE = 0.45;
const BUILD_UPS = [
  { drum: 'snare', roll: ROLLS.rising, riser: 'riser' },
  { drum: 'snare', roll: ROLLS.triplets, riser: 'pulseRiser' },
  { drum: 'clap', roll: ROLLS.triplets, riser: 'reverseCymbal' },
  { drum: null, riser: 'pulseRiser' }
];

/** Closes within a 16th, so that the three notes between two kicks stay apart. */
const PSY_BASS = {
  engine: 'synth',
  oscillators: [{ wave: 'sawtooth' }, { wave: 'sine', octave: -1, gain: 0.6 }],
  filter: { frequency: 300, q: 2, slope: 24, envelope: 2.4, decay: 0.07, sustain: 0.1, release: 0.03, keyTrack: 0.3 },
  amp: { attack: 0.002, decay: 0.1, sustain: 0.6, release: 0.025 },
  body: { drive: 2.2 },
  gain: 0.36
};
/** Between a voice and a machine: the modulator is out of tune with the carrier. */
const METAL_LEAD = {
  ...INSTRUMENT_PRESETS.fmBass,
  modulatorRatio: 2.01,
  index: 4,
  indexDecay: 0.35,
  indexSustain: 0.35,
  amp: { attack: 0.005, decay: 0.4, sustain: 0.7, release: 0.15 },
  detune: 9,
  gain: 0.22
};
/** A short pulse that falls or rises over two octaves as it starts. */
const flyingSound = ({ semitones, seconds }) => ({
  engine: 'synth',
  oscillators: [{ wave: 'sawtooth' }],
  filter: { frequency: 700, q: 9, envelope: 2, decay: seconds, sustain: 0.1, release: 0.05, keyTrack: 0.4 },
  amp: { attack: 0.003, decay: seconds, sustain: 0.2, release: 0.06 },
  pitch: { amount: semitones, decay: seconds },
  gain: 0.2
});

const KICK_CHANNEL = { sidechainSource: true, highpass: 30 };
const ARP_CHANNEL = {
  delay: 0.4,
  reverb: 0.25,
  sidechain: 0.55,
  highpass: 160,
  inserts: [{ type: 'phaser', rate: 0.13, stages: 6, frequency: 1300, depth: 1100, mix: 0.45 }]
};
const LEAD_CHANNEL = { delay: 0.45, reverb: 0.4, sidechain: 0.45, highpass: 220 };
const FLYING_CHANNEL = {
  delay: 0.65,
  longReverb: 0.35,
  sidechain: 0.3,
  highpass: 250,
  inserts: [{ type: 'autopan', rate: 0.37, depth: 0.8 }]
};

const CHANNELS = {
  kick: { instrument: CLUB_KICK, volume: -5, ...KICK_CHANNEL },
  bass: { instrument: PSY_BASS, volume: -2.5, sidechain: 0.4, highpass: 32 },
  clap: { instrument: 'clap', volume: 0, reverb: 0.2 },
  openHat: { instrument: SIZZLING_HAT, volume: 3, pan: -0.1, reverb: 0.08 },
  closedHat: { instrument: 'closedHat', volume: -3, pan: 0.15, minIntensity: 0.3 },
  shaker: { instrument: 'shaker', volume: -13, pan: -0.3, minIntensity: 0.3 },
  ride: { instrument: 'ride', volume: -9, pan: 0.2, minIntensity: 0.5 },
  snare: { instrument: 'breakSnare', volume: -8, reverb: 0.3 },
  crash: { instrument: 'crash', volume: -7, reverb: 0.3, sidechain: 0.4 },
  acid: {
    instrument: 'acid',
    volume: -4.5,
    pan: 0.1,
    delay: 0.3,
    reverb: 0.15,
    sidechain: 0.5,
    highpass: 160,
    inserts: [
      { type: 'distortion', drive: 12, lowCut: 200, tone: 6500, mix: 0.35 },
      { type: 'flanger', rate: 0.09, feedback: 0.6, mix: 0 }
    ]
  },
  arp: { instrument: 'arpSynth', volume: -4.5, pan: -0.15, ...ARP_CHANNEL },
  bellArp: { instrument: METAL_LEAD, volume: -7.5, pan: -0.15, ...ARP_CHANNEL },
  zap: { instrument: flyingSound({ semitones: 26, seconds: 0.16 }), volume: -4, ...FLYING_CHANNEL },
  bubble: { instrument: flyingSound({ semitones: -22, seconds: 0.12 }), volume: -4, ...FLYING_CHANNEL },
  drone: {
    instrument: 'warmPad',
    volume: -6,
    reverb: 0.4,
    sidechain: 0.6,
    highpass: 130,
    inserts: [{ type: 'phaser', rate: 0.07, stages: 6, frequency: 900, depth: 780, mix: 0.5 }]
  },
  squareLead: { instrument: SQUARE_LEAD, volume: -8, ...LEAD_CHANNEL },
  hooverLead: { instrument: HOOVER_LEAD, volume: -5, ...LEAD_CHANNEL },
  metalLead: { instrument: METAL_LEAD, volume: -4, ...LEAD_CHANNEL },
  pad: {
    instrument: 'warmPad',
    volume: -5,
    reverb: 0.6,
    highpass: 150,
    inserts: [{ type: 'phaser', rate: 0.1, stages: 6, frequency: 1000, depth: 850, mix: 0.5 }]
  },
  pluck: { instrument: 'pluck', volume: -3, delay: 0.55, reverb: 0.45, highpass: 150 },
  riser: { instrument: 'riser', volume: -4, reverb: 0.3 },
  pulseRiser: { instrument: 'pulseRiser', volume: -3, reverb: 0.3 },
  reverseCymbal: { instrument: 'reverseCymbal', volume: -7, reverb: 0.3 },
  impact: { instrument: 'impact', volume: -8, reverb: 0.4 }
};

/** Takes the common options, form: 'short' for a one-minute version, and round, as the other genres do. */
export function generatePsytrance(options = {}) {
  const round = options.round ?? 0;
  const { random, key, sections, totalBars, timeline, builder, finish } = startGenreSong(options, {
    genre: 'psytrance',
    title: 'Psychedelic trance',
    keys: ['F', 'F#', 'G', 'E', 'D', 'A'],
    mode: 'phrygian',
    tempos: [138, 140, 142, 144],
    form: tranceForm(options),
    progressions: PROGRESSIONS.psytrance,
    round,
    barsPerChord: BARS_PER_CHORD,
    channels: CHANNELS,
    reverb: 'hall',
    longReverb: 'cavern',
    delay: { beats: 0.75, feedback: 0.55 }
  });
  const roundRandom = part => random.fork(round === 0 ? part : `${part} round ${round}`);
  const pickSound = channels => roundRandom(`sound of ${channels[0]}`).pick(channels);
  const chords = diatonicSevenths(timeline, key);
  const partsWithBeat = sections.filter(({ name }) => name !== 'breakdown');

  addDrums(builder, partsWithBeat);
  const bassStyle = roundRandom('bass').pick(BASS_STYLES);
  for (const section of partsWithBeat) {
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
  addDrone(builder, partsWithBeat, chords);
  addArpeggio(builder, partsWithBeat, chords, {
    channel: pickSound(ARP_CHANNELS),
    walks: ARP_WALKS,
    cutoffs: ARP_CUTOFFS,
    random: roundRandom('arpeggio')
  });
  addAcidLine(builder, acidParts(sections), chords, { key, random: roundRandom('acid') });
  addFlyingSounds(builder, totalBars, { key, random: roundRandom('flying sounds') });
  addTranceMelody(builder, sections, chords, {
    hook: createHook(roundRandom('hook'), { mood: HOOK_MOODS.grounded, isLegato: true }),
    leadChannel: pickSound(LEAD_CHANNELS)
  });
  addEffectMoves(builder, {
    moves: EFFECT_MOVES,
    totalBars,
    random: roundRandom('effects'),
    chance: EFFECT_MOVE_CHANCE
  });
  addTransitions(builder, sections, createBuildUps(roundRandom('build-ups'), BUILD_UPS));
  return finish(options.form === 'short' ? undefined : 'groove');
}

const beatOf = bar => bar * BEATS_PER_BAR;

/** The intro and the outro are for mixing and leave out the clap; only the climax has the ride. */
function addDrums(builder, sections) {
  for (const { name, startBar, bars } of sections) {
    const start = beatOf(startBar);
    builder.pattern('kick', start, 'X...X...X...X...', { bars });
    builder.pattern('openHat', start, '..x...x...x...x.', { bars });
    builder.pattern('shaker', start, 'gxgogxgogxgogxgo', { bars });
    if (name !== 'intro' && name !== 'outro') {
      builder.pattern('clap', start, '....x.......x...', { bars });
      builder.pattern('closedHat', start, 'g.xog.xog.xog.xo', { bars });
    }
    if (name === 'climax') {
      builder.pattern('ride', start, 'x...x...x...x...', { bars });
    }
  }
}

/** The root and the fifth of each chord, held through every part that the pads of the breakdown leave empty. */
function addDrone(builder, sections, timeline) {
  for (const section of sections) {
    for (const { beat, duration, chord } of chordsIn(timeline, section)) {
      const root = rootInRange(chord, DRONE_LOW);
      builder.chord('drone', beat, [root, root + chord.intervals[2]], duration, DRONE_VELOCITY);
    }
  }
}

/** The acid line joins halfway through a groove, once the ear knows the sequence, and stays through the climax. */
function acidParts(sections) {
  return sectionsNamed(sections, ...GROOVES, 'climax').map(({ name, startBar, endBar }) => ({
    startBar: name === 'climax' ? startBar : (startBar + endBar) / 2,
    endBar,
    level: name === 'climax' ? CLIMAX_ACID_LEVEL : 1
  }));
}

function addAcidLine(builder, parts, timeline, { key, random }) {
  const line = random.pick(ACID_LINES).map(degree => ({
    degree,
    isAccented: random.chance(ACID_ACCENT_CHANCE),
    slides: random.chance(ACID_SLIDE_CHANCE)
  }));
  for (const { startBar, endBar, level } of parts) {
    const start = beatOf(startBar);
    const stepCount = (endBar - startBar) * BEATS_PER_BAR * STEPS_PER_BEAT;
    let previous = null;
    for (let step = 0; step < stepCount; step++) {
      const { degree, isAccented, slides } = line[step % line.length];
      if (degree === null) {
        previous = null;
        continue;
      }
      const beat = start + step * STEP_BEATS;
      const midi = scaleNoteAbove(key, chordAt(timeline, beat), degree);
      const isSliding = slides && previous !== null;
      builder.note(
        'acid',
        beat,
        midi,
        STEP_BEATS * (isSliding ? ACID_NOTE_SHARES.sliding : ACID_NOTE_SHARES.plain),
        level * (isAccented ? ACID_VELOCITIES.accented : ACID_VELOCITIES.plain),
        { cutoffScale: squelchAt(beat), ...(isSliding ? { glideFrom: previous, glide: SLIDE_SECONDS } : {}) }
      );
      previous = midi;
    }
  }
}

/** How far the acid line's filter is open at a beat, as a multiple of its own cutoff. */
function squelchAt(beat) {
  const octaves = SQUELCH_CYCLES.map(cycle => cycle.octaves * Math.sin((2 * Math.PI * beat) / cycle.beats));
  return 2 ** octaves.reduce((sum, octave) => sum + octave, 0);
}

/** A note of the key so many scale steps above the chord's root, counted from the tonic nearest above ACID_LOW. */
function scaleNoteAbove(key, chord, degree) {
  // The chords high in the scale are taken from below the tonic, so that the line does not jump up with them.
  const chordDegree = chord.degree > HIGHEST_DEGREE_ABOVE ? chord.degree - key.intervals.length : chord.degree;
  return tonicAbove(key, ACID_LOW) + scaleIndexToMidi(key, chordDegree + degree) - scaleIndexToMidi(key, 0);
}

function tonicAbove(key, low) {
  return rootInRange({ rootPc: key.tonicPc }, low);
}

/** Single zaps and bubbles, or a few in a row, through the whole song: the echo turns them into a texture. */
function addFlyingSounds(builder, totalBars, { key, random }) {
  for (let bar = FLYING_BARS - 1; bar < totalBars; bar += FLYING_BARS) {
    if (!random.chance(FLYING_CHANCE)) {
      continue;
    }
    const channel = random.pick(FLYING_CHANNELS);
    const firstStep = random.pick(FLYING_STEPS);
    const count = random.int(1, MOST_FLYING_NOTES);
    const midi = scaleIndexToMidi(key, random.pick(FLYING_DEGREES));
    for (let index = 0; index < count; index++) {
      const beat = beatOf(bar) + (firstStep + index) * STEP_BEATS;
      builder.note(channel, beat, midi, STEP_BEATS, FLYING_VELOCITY);
    }
  }
}
