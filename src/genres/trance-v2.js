/*
 * Club trance at 126 to 140 bpm, taught by real tracks (see tools/learn):
 *   opening → intro → groove → breakdown → climax → groove 2 → outro → ending
 * A steady kick, and a driven bass, hats, percussion and a low sequence whose rhythms are drawn from what is heard on each
 * 16th of the tracks. The sequence circles the root while its filter opens slowly, dub stabs echo in the grooves, and
 * chords are chopped by a gate in the climax. The kick is missing from the opening and the ending, where the sequence goes on
 * over pads. The harmony hardly leaves the minor tonic, the sequence has no thirds, and the melody is a few long, low notes
 * that the breakdown introduces without drums and the climax brings back.
 */

import { PROGRESSIONS, diatonicSevenths } from '../compose/harmony.js';
import { createBuildUps } from '../compose/build-ups.js';
import { addBassPhrases } from '../compose/bass-phrases.js';
import { createKnobMotion } from '../compose/gate.js';
import { addEffectMoves } from '../compose/effect-moves.js';
import { addEnvelopeMoves } from '../compose/envelope-moves.js';
import { HOOK_MOODS, createHook } from '../compose/lead.js';
import { STAB_RHYTHMS } from '../compose/stabs.js';
import { INSTRUMENT_PRESETS } from '../instruments/presets.js';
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
  SAW_ARP_CHANNEL,
  addTranceMelody,
  addTransitions,
  drawBreakdownStyle
} from './trance-parts.js';
import {
  ARP_CHANNELS,
  BUILD_UPS,
  EFFECT_MOVES,
  EFFECT_MOVE_CHANCE,
  ENVELOPE_MOVES,
  GATED_SAWS,
  GATE_RHYTHMS,
  KICK_CHANNEL,
  KICK_CHANNELS,
  LEAD_CHANNEL,
  PHASER,
  STAB_CHANNELS,
  addGatedChords,
  addGrooveStabs,
  beatOf
} from './trance.js';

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

const PERCUSSION_CHANNELS = ['rim', 'conga', 'tambourine'];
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
/** How likely each of them is, by where the middle of real trance is heard. */
const GATE_WEIGHTS = GATE_RHYTHMS.map(rhythm => likelihoodOf(rhythm, RHYTHMS, 'mid'));
const STAB_WEIGHTS = STAB_RHYTHMS.map(rhythm => likelihoodOf(rhythm, RHYTHMS, 'mid'));

/** The deep kick, tuned up to where the kicks of the tracks have their weight. */
const SOFT_KICK = { ...INSTRUMENT_PRESETS.deepKick, endFrequency: 58, decay: 0.42 };

/**
 * The levels, filters and ducking below follow what was measured in real trance (see tools/learn): the weight between 60 and
 * 120 Hz rather than below, a bass that is heard next to the kick, and more between 1 and 6 kHz.
 */
const PRESENCE = { mid: 9, midFrequency: 1900 };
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
export function generateTranceV2(options = {}) {
  const round = options.round ?? 0;
  const isShort = options.form === 'short';
  const { random, key, sections, totalBars, timeline, builder, finish } = startGenreSong(options, {
    genre: 'trance',
    title: 'Trance (v2)',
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
  const breakdownStyle = drawBreakdownStyle(roundRandom('breakdown style'));
  addLearnedArpeggio(builder, breakdownStyle.arpSections(sections), seventhTimeline, {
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
    breakdownStyle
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
