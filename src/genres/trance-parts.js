/*
 * What trance and psychedelic trance have in common: the form of the song, the kick, the low sequence in 16ths, the
 * melody that the breakdown introduces and the climax brings back, and the way from one part to the next.
 */

import { addAnthemBreakdown, addMelody } from '../compose/anthem.js';
import { formByTurns, sectionsNamed, rootInRange } from '../compose/arrangement.js';
import { addBuildUp } from '../compose/build-ups.js';
import { RINGING_FIGURES, createFigurePlayer } from '../compose/figures.js';
import { chordAt } from '../compose/harmony.js';
import { PAD_MOTIONS } from '../compose/pad-motions.js';
import { INSTRUMENT_PRESETS } from '../instruments/presets.js';
import { SAW_LEAD } from './club-sounds.js';
import { parsePattern } from '../music/notation.js';

const BEATS_PER_BAR = 4;
const STEPS_PER_BAR = 16;
const STEP_BEATS = 0.25;
const SEMITONES_PER_OCTAVE = 12;

const FORM = [
  { name: 'intro', bars: 16 },
  { name: 'groove', bars: 32 },
  { name: 'breakdown', bars: 32 },
  { name: 'climax', bars: 32 },
  { name: 'groove 2', bars: 16 },
  { name: 'outro', bars: 16 }
];
/**
 * About a minute, for the demo. They differ in where the breakdown comes, and are equally long because the rounds of an
 * endless song take them in turn. A breakdown needs eight bars for its melody, and a climax a multiple of eight.
 */
export const SHORT_FORMS = [
  [
    { name: 'groove', bars: 8 },
    { name: 'breakdown', bars: 8 },
    { name: 'climax', bars: 16 }
  ],
  [
    { name: 'groove', bars: 16 },
    { name: 'breakdown', bars: 8 },
    { name: 'climax', bars: 8 }
  ],
  [
    { name: 'groove', bars: 4 },
    { name: 'breakdown', bars: 8 },
    { name: 'climax', bars: 16 },
    { name: 'groove 2', bars: 4 }
  ],
  [
    { name: 'groove', bars: 12 },
    { name: 'breakdown', bars: 8 },
    { name: 'climax', bars: 8 },
    { name: 'groove 2', bars: 4 }
  ]
];
export const GROOVES = ['groove', 'groove 2'];

/** The melody gathers around C4 and stays below F#4: high saws would make it an anthem. */
const LEAD_PLACEMENT = { center: 60, highest: 66 };
const APPROACH_CUTOFFS = [250, 4000];
/** How much of a breakdown goes by before the sequence is back: in some songs only the pads and the melody open it. */
const ARP_ENTRY_SHARES = [0, 0.5];
/** The melody of a breakdown goes from one figure to another and back. */
const PLUCK_FIGURES = 2;

/** The places among a seventh chord's intervals. The third, which would make the sequence sweet, is not used. */
export const ARP_PLACES = { ROOT: 0, FIFTH: 2, SEVENTH: 3, OCTAVE: 4 };
const { ROOT, FIFTH, SEVENTH, OCTAVE } = ARP_PLACES;
/** Sequences that keep returning to the root. Those that do not fill a bar shift against the beat. */
export const HYPNOTIC_WALKS = [
  [ROOT, ROOT, OCTAVE, ROOT, FIFTH, ROOT, SEVENTH, ROOT],
  [ROOT, OCTAVE, ROOT, ROOT, SEVENTH, ROOT],
  [ROOT, ROOT, FIFTH, ROOT, ROOT, OCTAVE, ROOT, FIFTH],
  [ROOT, FIFTH, ROOT, SEVENTH, ROOT, OCTAVE]
];
/** G2: the sequence belongs just above the bass. */
const ARP_LOW = 43;
/** 16ths with an accent that goes its own way over the beat. */
const ARP_RHYTHMS = ['XxxXxxXxxXxxXxXx', 'XxXxXxXxXxXxXxXx', 'XxxXxxXxXxxXxxXx'];
const ARP_SHARE = 0.7;
const ARP_RATE = 4;
/** It stays behind the melody, and in the breakdown behind the pads as well. */
const ARP_LEVELS = { climax: 0.8, breakdown: 0.6 };

/** The low-pass of the lead over the first half of a climax, in Hz. */
const CLIMAX_LEAD_CUTOFFS = [700, 9000];
/** What the figures (see compose/figures.js) of a lead that plays the hook in 16ths have in common. */
const ARPEGGIO = {
  stepBeats: STEP_BEATS,
  reach: 8,
  share: ARP_SHARE,
  tuneLevel: 1,
  betweenLevel: 0.7,
  extraAt: beat => ({ cutoffScale: hookArpOpenness(beat), arpRate: ARP_RATE })
};
/** The same lead in every song would wear out, so it has several ways to break the hook. */
export const ARPEGGIO_FIGURES = [
  { ...ARPEGGIO, tuneEvery: 3, places: [ROOT, FIFTH, ROOT, SEVENTH] },
  { ...ARPEGGIO, tuneEvery: 4, places: [ROOT, ROOT, FIFTH, SEVENTH] },
  { ...ARPEGGIO, tuneEvery: 3, places: [FIFTH, SEVENTH, ROOT] },
  { ...ARPEGGIO, tuneEvery: 2, places: [ROOT, FIFTH, SEVENTH] }
];
const HOOK_ARP_SWEEP_BEATS = 16;
const HOOK_ARP_SWEEP_OCTAVES = 1.1;

const ROLL_BARS = 4;
const LONGEST_RISER_BARS = 8;

/** Long and firm, without the bright click of a 909. */
export const CLUB_KICK = { ...INSTRUMENT_PRESETS.punchKick, endFrequency: 47, decay: 0.34, click: 0.35, drive: 3 };

/**
 * The sound that introduces the melody over the pads. A plain pluck dies away long before the next of these slow notes
 * and leaves holes between them; this one keeps ringing under its soft pick and melts into the next note.
 */
const RINGING_PLUCK = {
  ...INSTRUMENT_PRESETS.pluck,
  oscillators: [
    { wave: 'sawtooth', unison: 4, spread: 22, width: 0.9 },
    { wave: 'triangle', octave: -1, gain: 0.5 }
  ],
  filter: { ...INSTRUMENT_PRESETS.pluck.filter, q: 1.2, envelope: 2.8, decay: 0.7, sustain: 0.25, release: 0.9 },
  amp: { attack: 0.02, decay: 1.2, sustain: 0.4, release: 1 }
};
/** In the same room and under the same kind of chorus as the pads, so that the melody grows out of the chords. */
export const PLUCK_CHANNEL = {
  instrument: RINGING_PLUCK,
  volume: -3,
  delay: 0.55,
  reverb: 0.75,
  longReverb: 0.3,
  highpass: 150,
  inserts: [
    { type: 'chorus', mix: 0.45 },
    { type: 'phaser', rate: 0.1, stages: 4, frequency: 1200, depth: 900, mix: 0 }
  ]
};
export const PLUCK_MOVES = { delay: 0.8, longReverb: 0.65, phaser: 0.5 };

/** A short saw with teeth: resonance that is heard when the filter moves, and an overdriven body. */
const PLUCKED_SAW = {
  ...SAW_LEAD,
  oscillators: [{ wave: 'sawtooth', unison: 2, spread: 24, width: 0.8 }],
  filter: { ...SAW_LEAD.filter, frequency: 1300, q: 3.5, slope: 24, envelope: 1.7, decay: 0.14, sustain: 0.15 },
  amp: { attack: 0.003, decay: 0.16, sustain: 0.35, release: 0.08 },
  body: { drive: 3 }
};

const SAW_INSERTS = [
  { type: 'distortion', drive: 14, lowCut: 250, tone: 7000, mix: 0.3 },
  { type: 'flanger', rate: 0.15, feedback: 0.55, mix: 0 }
];

/** The saw that plays the melody as an arpeggio. */
export const SAW_ARP_CHANNEL = {
  instrument: PLUCKED_SAW,
  volume: -2,
  delay: 0.35,
  reverb: 0.4,
  sidechain: 0.45,
  highpass: 220,
  inserts: SAW_INSERTS
};
export const SAW_ARP_MOVES = { flanger: 0.6, delay: 0.7, longReverb: 0.5 };

const beatOf = bar => bar * BEATS_PER_BAR;

/** The form for the options of a song: the whole one, or the short ones by turns. */
export function tranceForm({ form, round = 0 }) {
  return form === 'short' ? formByTurns(SHORT_FORMS, round) : FORM;
}

/**
 * How the breakdowns of a song are played. Listeners found them all alike and dull, so songs differ in how the pads move,
 * in the figures of the melody and in when the low sequence comes back, and a song does not repeat its own pads at once.
 * @returns {{padMotions:Function[], pluckFigures:object[], arpSections:(sections:object[]) => object[]}} arpSections gives
 *   the sections as the sequence plays them.
 */
export function drawBreakdownStyle(random) {
  const arpEntry = random.pick(ARP_ENTRY_SHARES);
  const enterLate = section => ({ ...section, startBar: section.startBar + section.bars * arpEntry });
  return {
    padMotions: random.shuffle(PAD_MOTIONS),
    pluckFigures: random.shuffle(RINGING_FIGURES).slice(0, PLUCK_FIGURES),
    arpSections: sections => sections.map(section => (section.name === 'breakdown' ? enterLate(section) : section))
  };
}

/**
 * A low sequence in 16ths whose filter opens or closes over each section.
 * @param {object} builder
 * @param {Array<object>} sections
 * @param {Array<object>} timeline Seventh chords.
 * @param {object} options
 * @param {string} options.channel
 * @param {number[][]} options.walks Sequences of ARP_PLACES; one is drawn.
 * @param {Object<string, [number, number]>} options.cutoffs The low-pass by the name of the section, in Hz: [start, end].
 * @param {object} options.random
 */
export function addArpeggio(builder, sections, timeline, { channel, walks, cutoffs, random }) {
  const walk = random.pick(walks);
  const accents = parsePattern(random.pick(ARP_RHYTHMS));
  for (const { name, startBar, endBar } of sections) {
    const start = beatOf(startBar);
    const level = ARP_LEVELS[name] ?? 1;
    for (let bar = startBar; bar < endBar; bar++) {
      for (const { step, velocity } of accents) {
        const beat = beatOf(bar) + step * STEP_BEATS;
        const chord = chordAt(timeline, beat);
        const intervals = [...chord.intervals, SEMITONES_PER_OCTAVE];
        const position = (bar - startBar) * STEPS_PER_BAR + step;
        const midi = rootInRange(chord, ARP_LOW) + intervals[walk[position % walk.length]];
        builder.note(channel, beat, midi, STEP_BEATS * ARP_SHARE, velocity * level, { arpRate: ARP_RATE });
      }
    }
    const [from, to] = cutoffs[name];
    builder.automate(channel, start, 'cutoff', from);
    // The jump to the first cutoff takes a moment, and the sweep starts after it.
    builder.automate(channel, start + STEP_BEATS, 'cutoff', to, beatOf(endBar) - start - STEP_BEATS);
  }
}

/**
 * The channels pad and pluck introduce the hook in the breakdowns, and the lead plays it in the climaxes.
 * @param {object} builder
 * @param {Array<object>} sections
 * @param {Array<object>} timeline Seventh chords.
 * @param {object} options
 * @param {object} options.hook
 * @param {string} options.leadChannel
 * @param {object} options.leadFigure One of ARPEGGIO_FIGURES: how the lead breaks the hook into 16ths. Its filter opens
 *   over the first half of a climax.
 * @param {object} options.breakdownStyle From drawBreakdownStyle.
 */
export function addTranceMelody(builder, sections, timeline, { hook, leadChannel, leadFigure, breakdownStyle }) {
  const { padMotions, pluckFigures } = breakdownStyle;
  const figures = { pluck: pluckFigures, [leadChannel]: leadFigure };
  const player = createFigurePlayer(builder, timeline, figures);
  for (const [index, section] of sectionsNamed(sections, 'breakdown').entries()) {
    addAnthemBreakdown(player, section, timeline, {
      hook,
      padChannel: 'pad',
      softChannel: 'pluck',
      leadChannel,
      approachCutoffs: APPROACH_CUTOFFS,
      placement: LEAD_PLACEMENT,
      padMotion: padMotions[index % padMotions.length]
    });
  }
  for (const section of sectionsNamed(sections, 'climax')) {
    const { startBar, endBar } = section;
    addMelody(player, section, timeline, { hook, channel: leadChannel, placement: LEAD_PLACEMENT });
    const [closed, open] = CLIMAX_LEAD_CUTOFFS;
    builder.automate(leadChannel, beatOf(startBar), 'cutoff', closed);
    // The jump to the first cutoff takes a moment, and the sweep starts after it.
    const sweepStart = beatOf(startBar) + STEP_BEATS;
    builder.automate(leadChannel, sweepStart, 'cutoff', open, beatOf((startBar + endBar) / 2) - sweepStart);
  }
}

/** The filter of the broken hook, opening and closing once in every phrase, as a multiple of the sound's own cutoff. */
function hookArpOpenness(beat) {
  return 2 ** (HOOK_ARP_SWEEP_OCTAVES * Math.sin((2 * Math.PI * beat) / HOOK_ARP_SWEEP_BEATS));
}

/** A build-up into every climax, and a crash where a part begins. Uses the channels crash and impact. */
export function addTransitions(builder, sections, nextBuildUp) {
  for (const section of sectionsNamed(sections, 'breakdown')) {
    addBuildUp(builder, nextBuildUp(), beatOf(section.endBar), {
      rollBeats: beatOf(ROLL_BARS),
      riserBeats: beatOf(Math.min(section.bars / 2, LONGEST_RISER_BARS))
    });
  }
  for (const section of sectionsNamed(sections, ...GROOVES, 'breakdown', 'climax')) {
    builder.note('crash', beatOf(section.startBar), 49, 4, 0.8);
  }
  for (const section of sectionsNamed(sections, 'climax')) {
    builder.note('impact', beatOf(section.startBar), 36, 4, 0.9);
  }
}
