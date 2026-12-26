/*
 * Psychedelic trance at about 140 bpm, in the same parts as trance:
 *   intro → groove → breakdown → climax → groove 2 → outro
 * Under it all, three short bass notes on the root fill the gap after every kick. The harmony is a drone in the Phrygian
 * mode, whose second note is only a semitone above the tonic and gives the music its eastern colour. What moves is the
 * sound: a sequence drifts through a phaser and against the bars, and zaps and bubbles fly past and dissolve in the echo.
 * The melody is as low and calm as in trance. There is no acid line: listeners found that it does not fit here.
 */

import { PROGRESSIONS, diatonicSevenths } from '../compose/harmony.js';
import { addBassPhrases } from '../compose/bass-phrases.js';
import { ROLLS, createBuildUps } from '../compose/build-ups.js';
import { addEffectMoves } from '../compose/effect-moves.js';
import { addEnvelopeMoves } from '../compose/envelope-moves.js';
import { HOOK_MOODS, createHook } from '../compose/lead.js';
import { chordsIn, rootInRange, sectionsNamed, startGenreSong } from '../compose/arrangement.js';
import { scaleIndexToMidi } from '../core/theory.js';
import { INSTRUMENT_PRESETS } from '../instruments/presets.js';
import { BASS_LOW, HOOVER_LEAD, SIZZLING_HAT, SQUARE_LEAD, bassOpenness } from './club-sounds.js';
import {
  ARP_PLACES,
  CLUB_KICK,
  GROOVES,
  PLUCK_CHANNEL,
  PLUCK_MOVES,
  addArpeggio,
  addTranceMelody,
  addTransitions,
  tranceForm
} from './trance-parts.js';

const BEATS_PER_BAR = 4;
const STEP_BEATS = 0.25;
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
  arp: { delay: 0.7, longReverb: 0.4, phaser: 0.8 },
  bellArp: { delay: 0.7, longReverb: 0.4, phaser: 0.8 },
  zap: { longReverb: 0.8, delay: 0.9 },
  bubble: { longReverb: 0.8, delay: 0.9 },
  pluck: PLUCK_MOVES,
  metalLead: { flanger: 0.7, delay: 0.75, longReverb: 0.5 }
};
const EFFECT_MOVE_CHANCE = 0.45;
/** Attack and release in seconds. The attacks stay short, so that the rhythm is still heard. */
const ENVELOPE_MOVES = {
  arp: { attack: [0.003, 0.03], release: [0.12, 0.6] },
  bellArp: { attack: [0.005, 0.03], release: [0.15, 0.7] },
  zap: { release: [0.06, 0.5] },
  bubble: { release: [0.06, 0.5] },
  metalLead: { release: [0.15, 0.6] }
};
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
const METAL_ARP = {
  ...INSTRUMENT_PRESETS.fmBass,
  modulatorRatio: 2.01,
  index: 4,
  indexDecay: 0.35,
  indexSustain: 0.35,
  amp: { attack: 0.005, decay: 0.4, sustain: 0.7, release: 0.15 },
  detune: 9,
  gain: 0.22
};
/** The same metal for long notes: it stays bright while a note is held, growls and has a second, higher clang on top. */
const METAL_LEAD = {
  ...METAL_ARP,
  index: 6,
  indexDecay: 0.8,
  indexSustain: 0.55,
  tine: { ratio: 5.03, index: 1.2, decay: 0.25 },
  amp: { ...METAL_ARP.amp, sustain: 0.8, release: 0.2 },
  detune: 16,
  body: { drive: 3 }
};
/** The low-pass of the metal lead in the climax, in Hz: [closed, open]. */
const METAL_SWELL = [1200, 11000];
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
  arp: { instrument: 'arpSynth', volume: -2.5, pan: -0.15, ...ARP_CHANNEL },
  bellArp: { instrument: METAL_ARP, volume: -5.5, pan: -0.15, ...ARP_CHANNEL },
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
  metalLead: {
    instrument: METAL_LEAD,
    volume: -8,
    ...LEAD_CHANNEL,
    inserts: [
      { type: 'distortion', drive: 12, lowCut: 250, tone: 8000, mix: 0.3 },
      { type: 'flanger', rate: 0.13, feedback: 0.6, mix: 0 }
    ]
  },
  pad: {
    instrument: 'warmPad',
    volume: -5,
    reverb: 0.6,
    highpass: 150,
    inserts: [{ type: 'phaser', rate: 0.1, stages: 6, frequency: 1000, depth: 850, mix: 0.5 }]
  },
  pluck: PLUCK_CHANNEL,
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
    form: songRandom => tranceForm(options, songRandom),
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
  addFlyingSounds(builder, totalBars, { key, random: roundRandom('flying sounds') });
  const leadChannel = pickSound(LEAD_CHANNELS);
  addTranceMelody(builder, sections, chords, {
    hook: createHook(roundRandom('hook'), { mood: HOOK_MOODS.hypnotic, isLegato: true }),
    leadChannel,
    swellCutoffs: leadChannel === 'metalLead' ? METAL_SWELL : null
  });
  addEffectMoves(builder, {
    moves: EFFECT_MOVES,
    totalBars,
    random: roundRandom('effects'),
    chance: EFFECT_MOVE_CHANCE
  });
  addEnvelopeMoves(builder, { moves: ENVELOPE_MOVES, totalBars, random: roundRandom('envelopes') });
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
