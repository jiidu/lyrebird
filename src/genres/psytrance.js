/*
 * Psychedelic trance at 138 to 150 bpm, taught by real tracks (see tools/learn), in the same parts as trance:
 *   opening → intro → groove → breakdown → climax → groove 2 → outro → ending
 * Under it all, short bass notes on the root roll between the kicks, in rhythms drawn from those tracks. The harmony is a
 * drone in the Phrygian mode, whose second note is only a semitone above the tonic and gives the music its eastern colour.
 * What moves is the sound: a sequence drifts through a phaser and against the bars, and zaps and bubbles fly past and
 * dissolve in the echo. The melody is as low and calm as in trance. There is no acid line: listeners found that it does
 * not fit here.
 */

import { PROGRESSIONS, diatonicSevenths } from '../compose/harmony.js';
import { addBassPhrases } from '../compose/bass-phrases.js';
import { ROLLS, createBuildUps } from '../compose/build-ups.js';
import { addEffectMoves } from '../compose/effect-moves.js';
import { addEnvelopeMoves } from '../compose/envelope-moves.js';
import { RINGING_FIGURES } from '../compose/figures.js';
import { HOOK_MOODS, createHook } from '../compose/lead.js';
import { drawBassRhythms, drawSwing } from '../compose/learned-beats.js';
import { TRANCE_RHYTHMS } from '../learned/trance-rhythms.js';
import { chordsIn, rootInRange, startGenreSong } from '../compose/arrangement.js';
import { scaleIndexToMidi } from '../core/theory.js';
import { INSTRUMENT_PRESETS } from '../instruments/presets.js';
import { BASS_LOW, SIZZLING_HAT, bassOpenness } from './club-sounds.js';
import {
  LEARNED_ARPEGGIO_FIGURES,
  LEARNED_CLUB_KICK,
  addEdgePads,
  addLearnedArpeggio,
  addTranceDrums,
  createMiddleRhythm,
  learnedTranceForm,
  withBeat,
  withEveryKick
} from './learned-trance-parts.js';
import {
  ARP_PLACES,
  PLUCK_CHANNEL,
  PLUCK_MOVES,
  SAW_ARP_CHANNEL,
  SAW_ARP_MOVES,
  addTranceMelody,
  addTransitions
} from './trance-parts.js';

const BEATS_PER_BAR = 4;
const STEP_BEATS = 0.25;
const BARS_PER_CHORD = 4;

const RHYTHMS = withEveryKick(TRANCE_RHYTHMS.psytrance);
/** The 16ths of the kick, which the bass leaves to it. */
const KICK_STEPS = [0, 4, 8, 12];
/** As common as in the tracks: half of them are between 140 and 149, and their median is 145. */
const TEMPOS = [138, 140, 142, 145, 145, 146, 148, 150];
/** In more than a third of the tracks the hats stay away when the kick comes back. */
const LATE_HATS_CHANCE = 0.4;
const PERCUSSION_CHANNELS = ['rim', 'conga', 'tambourine'];

/**
 * Whole songs, built as the measured tracks are (see tools/learn/audio/analyse_form.py). Half of the tracks have between 258 and 298
 * bars. They begin with 8 to 18 bars without a kick and end with about 8. One to three breaks take 3 to 11 % of a track;
 * most last 8 or 16 bars, some 32, and the longest one comes just after the middle.
 */
const FORMS = [
  [
    { name: 'opening', bars: 16 },
    { name: 'intro', bars: 32 },
    { name: 'groove', bars: 48 },
    { name: 'breakdown', bars: 8 },
    { name: 'groove', bars: 32 },
    { name: 'breakdown', bars: 16 },
    { name: 'climax', bars: 64 },
    { name: 'breakdown', bars: 8 },
    { name: 'climax', bars: 32 },
    { name: 'outro', bars: 16 },
    { name: 'ending', bars: 8 }
  ],
  [
    { name: 'opening', bars: 8 },
    { name: 'intro', bars: 32 },
    { name: 'groove', bars: 80 },
    { name: 'breakdown', bars: 16 },
    { name: 'climax', bars: 64 },
    { name: 'groove 2', bars: 40 },
    { name: 'outro', bars: 24 },
    { name: 'ending', bars: 8 }
  ],
  [
    { name: 'opening', bars: 16 },
    { name: 'intro', bars: 32 },
    { name: 'groove', bars: 56 },
    { name: 'breakdown', bars: 32 },
    { name: 'climax', bars: 64 },
    { name: 'groove 2', bars: 32 },
    { name: 'outro', bars: 24 },
    { name: 'ending', bars: 8 }
  ],
  [
    { name: 'opening', bars: 16 },
    { name: 'intro', bars: 16 },
    { name: 'groove', bars: 64 },
    { name: 'breakdown', bars: 8 },
    { name: 'groove', bars: 32 },
    { name: 'breakdown', bars: 16 },
    { name: 'climax', bars: 80 },
    { name: 'outro', bars: 24 },
    { name: 'ending', bars: 8 }
  ]
];

/** The round draws one of these. */
const ARP_CHANNELS = ['arp', 'bellArp'];
/** The only lead: the long notes of a square, a hoover and a metallic sound were all heard as detached. */
const LEAD_CHANNEL = 'sawArp';

/** Short notes on the root alone, and never on the beat: the kick and the bass together are one rolling sound. */
const PSY_BASSLINE = { channels: ['bass'], longestNote: 0.8, tones: ['root'], slideChance: 0 };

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
  opening: [250, 900],
  intro: [250, 700],
  groove: [500, 3200],
  breakdown: [350, 2000],
  climax: [1500, 3500],
  'groove 2': [3500, 900],
  outro: [900, 600],
  ending: [600, 250]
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
  sawArp: SAW_ARP_MOVES
};
const EFFECT_MOVE_CHANCE = 0.45;
/** Attack and release in seconds. The attacks stay short, so that the rhythm is still heard. */
const ENVELOPE_MOVES = {
  arp: { attack: [0.003, 0.03], release: [0.12, 0.6] },
  bellArp: { attack: [0.005, 0.03], release: [0.15, 0.7] },
  zap: { release: [0.06, 0.5] },
  bubble: { release: [0.06, 0.5] }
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
/** A short pulse that falls or rises over two octaves as it starts. */
const flyingSound = ({ semitones, seconds }) => ({
  engine: 'synth',
  oscillators: [{ wave: 'sawtooth' }],
  filter: { frequency: 700, q: 9, envelope: 2, decay: seconds, sustain: 0.1, release: 0.05, keyTrack: 0.4 },
  amp: { attack: 0.003, decay: seconds, sustain: 0.2, release: 0.06 },
  pitch: { amount: semitones, decay: seconds },
  gain: 0.2
});

/**
 * The levels, filters and ducking below follow what was measured in real psytrance (see tools/learn): the weight between 60
 * and 120 Hz rather than below, more between 1 and 6 kHz, and a kick that ducks the rest by about 6 dB.
 */
const PRESENCE = { mid: 9, midFrequency: 1900 };
const KICK_CHANNEL = { sidechainSource: true, highpass: 30 };
const ARP_CHANNEL = {
  delay: 0.4,
  reverb: 0.25,
  sidechain: 0.35,
  highpass: 160,
  eq: PRESENCE,
  inserts: [{ type: 'phaser', rate: 0.13, stages: 6, frequency: 1300, depth: 1100, mix: 0.45 }]
};
const FLYING_CHANNEL = {
  delay: 0.65,
  longReverb: 0.35,
  sidechain: 0.3,
  highpass: 250,
  inserts: [{ type: 'autopan', rate: 0.37, depth: 0.8 }]
};

const PERCUSSION_CHANNEL = { pan: -0.3, delay: 0.25, reverb: 0.15, minIntensity: 0.3 };

const CHANNELS = {
  kick: { instrument: LEARNED_CLUB_KICK, volume: -8.5, ...KICK_CHANNEL },
  bass: { instrument: PSY_BASS, volume: -1.5, sidechain: 0.25, highpass: 45 },
  clap: { instrument: 'clap', volume: 0.5, reverb: 0.2 },
  openHat: { instrument: SIZZLING_HAT, volume: -2, pan: -0.1, reverb: 0.08, lowpass: 11000 },
  closedHat: { instrument: 'closedHat', volume: 8, pan: 0.3, lowpass: 12000, minIntensity: 0.3 },
  rim: { instrument: 'rim', volume: -4, ...PERCUSSION_CHANNEL },
  conga: { instrument: 'conga', volume: -5, ...PERCUSSION_CHANNEL },
  tambourine: { instrument: 'tambourine', volume: -2, ...PERCUSSION_CHANNEL },
  snare: { instrument: 'breakSnare', volume: -8, reverb: 0.3 },
  crash: { instrument: 'crash', volume: -7, reverb: 0.3, sidechain: 0.4 },
  arp: { instrument: 'arpSynth', volume: -0.5, pan: -0.15, ...ARP_CHANNEL },
  bellArp: { instrument: METAL_ARP, volume: -3.5, pan: -0.15, ...ARP_CHANNEL },
  zap: { instrument: flyingSound({ semitones: 26, seconds: 0.16 }), volume: -4, ...FLYING_CHANNEL },
  bubble: { instrument: flyingSound({ semitones: -22, seconds: 0.12 }), volume: -4, ...FLYING_CHANNEL },
  drone: {
    instrument: 'warmPad',
    volume: -6,
    reverb: 0.4,
    sidechain: 0.4,
    highpass: 130,
    inserts: [{ type: 'phaser', rate: 0.07, stages: 6, frequency: 900, depth: 780, mix: 0.5 }]
  },
  sawArp: { ...SAW_ARP_CHANNEL, volume: -5, sidechain: 0.35, eq: PRESENCE },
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
    tempos: TEMPOS,
    swing: random => drawSwing(random, RHYTHMS),
    form: learnedTranceForm(options, FORMS),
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
  const partsWithBeat = withBeat(sections);

  const middleRhythm = createMiddleRhythm(roundRandom('middle rhythm'), RHYTHMS, totalBars);
  addTranceDrums(builder, sections, {
    genreRhythms: RHYTHMS,
    middleRhythm,
    kick: 'kick',
    percussion: pickSound(PERCUSSION_CHANNELS),
    lateHatsChance: LATE_HATS_CHANCE,
    random: roundRandom('drums')
  });
  const bassStyle = {
    ...PSY_BASSLINE,
    rhythms: drawBassRhythms(roundRandom('bass rhythm'), RHYTHMS, { leaveOut: KICK_STEPS })
  };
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
  addEdgePads(builder, sections, chords);
  addLearnedArpeggio(builder, sections, chords, {
    channel: pickSound(ARP_CHANNELS),
    walks: ARP_WALKS,
    cutoffs: ARP_CUTOFFS,
    genreRhythms: RHYTHMS,
    middleRhythm,
    random: roundRandom('arpeggio')
  });
  addFlyingSounds(builder, totalBars, { key, random: roundRandom('flying sounds') });
  addTranceMelody(builder, sections, chords, {
    hook: createHook(roundRandom('hook'), { mood: HOOK_MOODS.hypnotic, isLegato: true }),
    leadChannel: LEAD_CHANNEL,
    leadFigure: roundRandom('lead figure').pick(LEARNED_ARPEGGIO_FIGURES),
    pluckFigure: roundRandom('pluck figure').pick(RINGING_FIGURES)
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
