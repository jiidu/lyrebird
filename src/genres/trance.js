/*
 * Club trance at 126 to 140 bpm, taught by real tracks (see tools/learn):
 *   opening → intro → groove → breakdown → climax → groove 2 → outro → ending
 * A steady kick, and a driven bass, hats, percussion and a low sequence whose rhythms are drawn from what is heard on each
 * 16th of the tracks. The sequence circles the root while its filter opens slowly, dub stabs echo in the grooves, and
 * chords are chopped by a gate in the climax. The kick is missing from the opening and the ending, where the sequence goes on
 * over pads. The harmony hardly leaves the minor tonic, the sequence has no thirds, and the melody is a few long, low notes
 * that the breakdown introduces without drums and the climax brings back.
 */

import { PROGRESSIONS, diatonicSevenths, notesAt, voiceTimeline } from '../compose/harmony.js';
import { ROLLS, createBuildUps } from '../compose/build-ups.js';
import { addBassPhrases } from '../compose/bass-phrases.js';
import { RINGING_FIGURES } from '../compose/figures.js';
import { createKnobMotion } from '../compose/gate.js';
import { addEffectMoves } from '../compose/effect-moves.js';
import { addEnvelopeMoves } from '../compose/envelope-moves.js';
import { HOOK_MOODS, createHook } from '../compose/lead.js';
import { STAB_RHYTHMS, addStabs } from '../compose/stabs.js';
import { INSTRUMENT_PRESETS } from '../instruments/presets.js';
import { parsePattern } from '../music/notation.js';
import { drawBassRhythms, drawSwing, likelihoodOf } from '../compose/learned-beats.js';
import { TRANCE_RHYTHMS } from '../learned/trance-rhythms.js';
import { sectionsNamed, startGenreSong } from '../compose/arrangement.js';
import { BASS_LOW, BASS_STYLES, DRIVING_BASS, NOISE_HISS, SIZZLING_HAT, bassOpenness } from './club-sounds.js';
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
  GROOVES,
  HYPNOTIC_WALKS,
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

const RHYTHMS = withEveryKick(TRANCE_RHYTHMS.trance);
/** The 16ths of the kick, which the bass leaves to it. */
const KICK_STEPS = [0, 4, 8, 12];
/** As common as in the tracks: half of them are between 127 and 138, and their median is 132. */
const TEMPOS = [126, 128, 130, 132, 132, 135, 137, 138, 140];
/** In a quarter of the tracks the hats stay away when the kick comes back. */
const LATE_HATS_CHANCE = 0.25;

/**
 * Whole songs, built as the measured tracks are (see tools/learn/audio/analyse_form.py). Tracks from netlabels have
 * about 200 bars and mostly begin with the kick; those of Ektoplazm have about 270, after 5 to 16 bars without it. Nearly
 * all end without the kick. One to three breaks take 3 to 15 % of a track; most last 8 or 16 bars, some 32, and the longest
 * one comes just before the middle.
 */
const FORMS = [
  [
    { name: 'intro', bars: 32 },
    { name: 'groove', bars: 48 },
    { name: 'breakdown', bars: 16 },
    { name: 'climax', bars: 64 },
    { name: 'groove 2', bars: 24 },
    { name: 'outro', bars: 16 },
    { name: 'ending', bars: 8 }
  ],
  [
    { name: 'opening', bars: 8 },
    { name: 'intro', bars: 24 },
    { name: 'groove', bars: 56 },
    { name: 'breakdown', bars: 8 },
    { name: 'groove', bars: 24 },
    { name: 'breakdown', bars: 16 },
    { name: 'climax', bars: 64 },
    { name: 'outro', bars: 16 },
    { name: 'ending', bars: 8 }
  ],
  [
    { name: 'intro', bars: 24 },
    { name: 'groove', bars: 72 },
    { name: 'breakdown', bars: 32 },
    { name: 'climax', bars: 72 },
    { name: 'groove 2', bars: 24 },
    { name: 'outro', bars: 16 },
    { name: 'ending', bars: 8 }
  ],
  [
    { name: 'opening', bars: 16 },
    { name: 'intro', bars: 32 },
    { name: 'groove', bars: 48 },
    { name: 'breakdown', bars: 8 },
    { name: 'groove', bars: 32 },
    { name: 'breakdown', bars: 16 },
    { name: 'climax', bars: 64 },
    { name: 'groove 2', bars: 16 },
    { name: 'outro', bars: 24 },
    { name: 'ending', bars: 8 }
  ]
];

/** The round draws one of each of these. */
const KICK_CHANNELS = ['kick', 'softKick'];
const PERCUSSION_CHANNELS = ['rim', 'conga', 'tambourine'];
const ARP_CHANNELS = ['arp', 'pluckArp'];
/** Plays the melody as an arpeggio: the long notes of the saw and the square were dull. */
const LEAD_CHANNEL = 'sawArp';
const STAB_CHANNELS = ['stab', 'keysStab'];
/** The low-pass of the arpeggio over a section, in Hz: [start, end]. */
const ARP_CUTOFFS = {
  opening: [250, 900],
  intro: [250, 500],
  groove: [600, 4000],
  breakdown: [300, 1800],
  climax: [2800, 4500],
  'groove 2': [3500, 900],
  outro: [900, 600],
  ending: [600, 250]
};
/** The trance gate: a held chord that is only let through on these steps. */
const GATE_RHYTHMS = ['x.xx.xx.x.xx.xx.', 'xx.xx.xx.xx.x.x.', 'x..x..x.x..x..x.'];
/** How likely each of them is, by where the middle of real trance is heard. */
const GATE_WEIGHTS = GATE_RHYTHMS.map(rhythm => likelihoodOf(rhythm, RHYTHMS, 'mid'));
const STAB_WEIGHTS = STAB_RHYTHMS.map(rhythm => likelihoodOf(rhythm, RHYTHMS, 'mid'));
const GATE_SHARE = 0.8;

const EFFECT_MOVES = {
  arp: { delay: 0.6, phaser: 0.6 },
  pluckArp: { delay: 0.6, phaser: 0.6 },
  gatedChords: { phaser: 0.6, longReverb: 0.4 },
  pluck: PLUCK_MOVES,
  stab: { delay: 0.85, longReverb: 0.7, phaser: 0.6 },
  keysStab: { delay: 0.8, longReverb: 0.6 },
  sawArp: SAW_ARP_MOVES
};
const EFFECT_MOVE_CHANCE = 0.35;
/** Attack and release in seconds. The attacks stay short, so that the rhythm is still heard. */
const ENVELOPE_MOVES = {
  arp: { attack: [0.003, 0.03], release: [0.12, 0.6] },
  pluckArp: { attack: [0.003, 0.03], release: [0.25, 0.8] },
  gatedChords: { attack: [0.004, 0.05], release: [0.04, 0.3] },
  stab: { attack: [0.003, 0.05], release: [0.25, 0.9] },
  keysStab: { release: [0.5, 1.2] },
  sawArp: { release: [0.08, 0.4] }
};
const BUILD_UPS = [
  { drum: 'snare', roll: ROLLS.rising, riser: 'riser' },
  { drum: 'snare', roll: ROLLS.halting, riser: 'reverseCymbal' },
  { drum: 'clap', roll: ROLLS.rising, riser: 'riser' },
  { drum: null, riser: 'riser' },
  { drum: null, riser: 'pulseRiser' }
];

/**
 * The gated chords: they open and close at once, so that the gate is heard. Four notes sound at a time, so three saws
 * in each are wide enough and light to play.
 */
const GATED_SAWS = {
  ...INSTRUMENT_PRESETS.supersawPad,
  oscillators: [{ wave: 'sawtooth', unison: 3, spread: 24, width: 1 }],
  filter: { frequency: 900, q: 0.6, envelope: 0.4, decay: 0.2, sustain: 0.7, keyTrack: 0.3 },
  amp: { attack: 0.004, decay: 0.1, sustain: 0.9, release: 0.04 }
};

/** The deep kick, tuned up to where the kicks of the tracks have their weight. */
const SOFT_KICK = { ...INSTRUMENT_PRESETS.deepKick, endFrequency: 58, decay: 0.42 };

const PHASER = { type: 'phaser', rate: 0.25, stages: 4, frequency: 1200, depth: 900, mix: 0 };
/**
 * The levels, filters and ducking below follow what was measured in real trance (see tools/learn): the weight between 60 and
 * 120 Hz rather than below, a bass that is heard next to the kick, and more between 1 and 6 kHz.
 */
const PRESENCE = { mid: 9, midFrequency: 1900 };
const KICK_CHANNEL = { sidechainSource: true, highpass: 30 };
const BASS_CHANNEL = { sidechain: 0.2, highpass: 45, minIntensity: 0.4 };
/** Everything above the bass pumps with the kick. */
const ARP_CHANNEL = { delay: 0.3, reverb: 0.2, sidechain: 0.5, highpass: 120, eq: PRESENCE, inserts: [PHASER] };
const STAB_CHANNEL = {
  delay: 0.5,
  reverb: 0.4,
  pan: -0.2,
  sidechain: 0.5,
  highpass: 300,
  eq: PRESENCE,
  inserts: [PHASER]
};
const PERCUSSION_CHANNEL = { pan: -0.3, delay: 0.2, reverb: 0.15, minIntensity: 0.3 };
const CHANNELS = {
  kick: { instrument: LEARNED_CLUB_KICK, volume: -8, ...KICK_CHANNEL },
  softKick: { instrument: SOFT_KICK, volume: -10, ...KICK_CHANNEL },
  rollingBass: { instrument: 'rollingBass', volume: 1.5, ...BASS_CHANNEL },
  drivingBass: { instrument: DRIVING_BASS, volume: -3.5, ...BASS_CHANNEL },
  metalBass: { instrument: 'fmBass', volume: 0.5, ...BASS_CHANNEL },
  clap: { instrument: 'clap', volume: 0.5, reverb: 0.25 },
  openHat: { instrument: SIZZLING_HAT, volume: -1, pan: -0.1, reverb: 0.08, lowpass: 11000 },
  closedHat: { instrument: 'closedHat', volume: 4, pan: 0.15, lowpass: 12000, minIntensity: 0.3 },
  rim: { instrument: 'rim', volume: -11, ...PERCUSSION_CHANNEL },
  conga: { instrument: 'conga', volume: -12, ...PERCUSSION_CHANNEL },
  tambourine: { instrument: 'tambourine', volume: -8, ...PERCUSSION_CHANNEL },
  snare: { instrument: 'breakSnare', volume: -8, reverb: 0.3 },
  crash: { instrument: 'crash', volume: -7, reverb: 0.3, sidechain: 0.4 },
  arp: { instrument: 'arpSynth', volume: -9, pan: -0.1, ...ARP_CHANNEL },
  pluckArp: { instrument: 'pluck', volume: -8, pan: 0.1, ...ARP_CHANNEL },
  gatedChords: {
    instrument: GATED_SAWS,
    volume: -5,
    reverb: 0.3,
    sidechain: 0.5,
    highpass: 220,
    eq: PRESENCE,
    minIntensity: 0.4,
    inserts: [PHASER]
  },
  stab: { instrument: 'stab', volume: -12, ...STAB_CHANNEL },
  keysStab: { instrument: 'electricPiano', volume: -13, ...STAB_CHANNEL },
  sawArp: { ...SAW_ARP_CHANNEL, eq: PRESENCE },
  pad: { instrument: 'warmPad', volume: -6, reverb: 0.6, highpass: 150, inserts: [{ type: 'chorus', mix: 0.4 }] },
  pluck: PLUCK_CHANNEL,
  hiss: { instrument: NOISE_HISS, volume: -5, delay: 0.75, reverb: 0.3, longReverb: 0.8 },
  riser: { instrument: 'riser', volume: -4, reverb: 0.3 },
  pulseRiser: { instrument: 'pulseRiser', volume: -3, reverb: 0.3 },
  reverseCymbal: { instrument: 'reverseCymbal', volume: -7, reverb: 0.3 },
  impact: { instrument: 'impact', volume: -8, reverb: 0.4 }
};

/** Takes the common options, form: 'short' for a one-minute version, and round, as the other genres do. */
export function generateTrance(options = {}) {
  const round = options.round ?? 0;
  const isShort = options.form === 'short';
  const { random, key, sections, totalBars, timeline, builder, finish } = startGenreSong(options, {
    genre: 'trance',
    title: 'Trance',
    keys: ['F#', 'A', 'G', 'E', 'F', 'D'],
    mode: ['minor', 'minor', 'phrygian'],
    tempos: TEMPOS,
    swing: random => drawSwing(random, RHYTHMS),
    form: learnedTranceForm(options, FORMS),
    progressions: PROGRESSIONS.trance,
    round,
    barsPerChord: BARS_PER_CHORD,
    channels: CHANNELS,
    reverb: 'hall',
    longReverb: 'cavern',
    delay: { beats: 0.75, feedback: 0.45 }
  });
  const roundRandom = part => random.fork(round === 0 ? part : `${part} round ${round}`);
  const pickSound = channels => roundRandom(`sound of ${channels[0]}`).pick(channels);
  const seventhTimeline = diatonicSevenths(timeline, key);
  const hook = createHook(roundRandom('hook'), { mood: HOOK_MOODS.hypnotic, isLegato: true });

  const middleRhythm = createMiddleRhythm(roundRandom('middle rhythm'), RHYTHMS, totalBars);
  addTranceDrums(builder, sections, {
    genreRhythms: RHYTHMS,
    middleRhythm,
    kick: pickSound(KICK_CHANNELS),
    percussion: pickSound(PERCUSSION_CHANNELS),
    lateHatsChance: LATE_HATS_CHANCE,
    random: roundRandom('drums')
  });
  const bassStyle = {
    ...roundRandom('bass').pick(BASS_STYLES),
    rhythms: drawBassRhythms(roundRandom('bass rhythm'), RHYTHMS, { leaveOut: KICK_STEPS })
  };
  for (const section of withBeat(sections)) {
    addBassPhrases(builder, {
      section,
      timeline: seventhTimeline,
      low: BASS_LOW,
      // The same draws every time, so that every section has the same phrase.
      random: roundRandom('bass phrases'),
      cutoffAt: bassOpenness(section),
      style: bassStyle
    });
  }
  addEdgePads(builder, sections, seventhTimeline);
  addLearnedArpeggio(builder, sections, seventhTimeline, {
    channel: pickSound(ARP_CHANNELS),
    walks: HYPNOTIC_WALKS,
    cutoffs: ARP_CUTOFFS,
    genreRhythms: RHYTHMS,
    middleRhythm,
    random: roundRandom('arpeggio')
  });
  addGrooveStabs(builder, sectionsNamed(sections, ...GROOVES), seventhTimeline, {
    channel: pickSound(STAB_CHANNELS),
    rhythm: STAB_RHYTHMS[roundRandom('stabs').weighted(STAB_WEIGHTS)],
    gateAt: createKnobMotion(random.fork('stab gate'), totalBars)
  });
  const gateRhythm = GATE_RHYTHMS[roundRandom('gate').weighted(GATE_WEIGHTS)];
  addGatedChords(builder, sectionsNamed(sections, 'climax'), seventhTimeline, gateRhythm);
  for (const section of sectionsNamed(sections, 'breakdown')) {
    builder.note('hiss', beatOf(section.startBar), 60, 1.5, 0.9);
  }
  addTranceMelody(builder, sections, seventhTimeline, {
    hook,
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
  return finish(isShort ? undefined : 'groove');
}

const beatOf = bar => bar * BEATS_PER_BAR;

function addGrooveStabs(builder, sections, timeline, { channel, rhythm, gateAt }) {
  const voiced = voiceTimeline(timeline, { low: 55, high: 72, voices: 4 });
  const chordNotesAt = beat => notesAt(voiced, beat);
  for (const { startBar, bars } of sections) {
    addStabs(builder, { channel, startBar, bars, rhythm, chordNotesAt, gateAt });
  }
}

function addGatedChords(builder, sections, timeline, rhythm) {
  const voiced = voiceTimeline(timeline, { low: 48, high: 65, voices: 4 });
  const steps = parsePattern(rhythm);
  for (const { startBar, endBar } of sections) {
    for (let bar = startBar; bar < endBar; bar++) {
      for (const { step, velocity } of steps) {
        const beat = beatOf(bar) + step * STEP_BEATS;
        builder.chord('gatedChords', beat, notesAt(voiced, beat), STEP_BEATS * GATE_SHARE, velocity);
      }
    }
  }
}
