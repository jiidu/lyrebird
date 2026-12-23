/*
 * What trance and psychedelic trance have in common: the form of the song, the kick, the low sequence in 16ths, the
 * melody that the breakdown introduces and the climax brings back, and the way from one part to the next.
 */

import { addAnthemBreakdown, addMelody } from '../compose/anthem.js';
import { sectionsNamed, rootInRange } from '../compose/arrangement.js';
import { addBuildUp } from '../compose/build-ups.js';
import { chordAt } from '../compose/harmony.js';
import { INSTRUMENT_PRESETS } from '../instruments/presets.js';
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
/** About a minute, for the demo. The rounds of an endless song take these in turn. */
const SHORT_FORMS = [
  [
    { name: 'groove', bars: 8 },
    { name: 'breakdown', bars: 8 },
    { name: 'climax', bars: 16 }
  ],
  [
    { name: 'breakdown', bars: 8 },
    { name: 'climax', bars: 16 },
    { name: 'groove', bars: 8 }
  ],
  [
    { name: 'groove', bars: 16 },
    { name: 'breakdown', bars: 8 },
    { name: 'climax', bars: 16 }
  ]
];
export const GROOVES = ['groove', 'groove 2'];

/** The melody gathers around C4 and stays below F#4: high saws would make it an anthem. */
const LEAD_PLACEMENT = { center: 60, highest: 66 };
const APPROACH_CUTOFFS = [250, 4000];

/** The places among a seventh chord's intervals. The third, which would make the sequence sweet, is not used. */
export const ARP_PLACES = { ROOT: 0, FIFTH: 2, SEVENTH: 3, OCTAVE: 4 };
/** G2: the sequence belongs just above the bass. */
const ARP_LOW = 43;
/** 16ths with an accent that goes its own way over the beat. */
const ARP_RHYTHMS = ['XxxXxxXxxXxxXxXx', 'XxXxXxXxXxXxXxXx', 'XxxXxxXxXxxXxxXx'];
const ARP_SHARE = 0.7;
const ARP_RATE = 4;
/** It stays behind the melody in the climax. */
const CLIMAX_ARP_LEVEL = 0.8;

const ROLL_BARS = 4;
const LONGEST_RISER_BARS = 8;

/** Long and firm, without the bright click of a 909. */
export const CLUB_KICK = { ...INSTRUMENT_PRESETS.punchKick, endFrequency: 47, decay: 0.34, click: 0.35, drive: 3 };

const beatOf = bar => bar * BEATS_PER_BAR;

/** The sections for the options of a song: the whole form, or the round's own short one. */
export function tranceForm({ form, round = 0 }) {
  return form === 'short' ? SHORT_FORMS[round % SHORT_FORMS.length] : FORM;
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
    const level = name === 'climax' ? CLIMAX_ARP_LEVEL : 1;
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

/** The channels pad and pluck introduce the hook in the breakdowns, and the lead plays it in the climaxes. */
export function addTranceMelody(builder, sections, timeline, { hook, leadChannel }) {
  for (const section of sectionsNamed(sections, 'breakdown')) {
    addAnthemBreakdown(builder, section, timeline, {
      hook,
      padChannel: 'pad',
      softChannel: 'pluck',
      leadChannel,
      approachCutoffs: APPROACH_CUTOFFS,
      placement: LEAD_PLACEMENT
    });
  }
  for (const section of sectionsNamed(sections, 'climax')) {
    addMelody(builder, section, timeline, { hook, channel: leadChannel, placement: LEAD_PLACEMENT });
  }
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
