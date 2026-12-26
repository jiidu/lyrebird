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
/**
 * About a minute, for the demo. They differ in where the breakdown comes, and are equally long because the rounds of an
 * endless song take them in turn. A breakdown needs eight bars for its melody, and a climax a multiple of eight.
 */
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

/** The low-pass of the lead over the first half of a climax, in Hz. */
const CLIMAX_LEAD_CUTOFFS = [700, 9000];
const HOOK_ARP_CYCLE = 3;
/** Which notes of the chord come between those of the tune. */
const HOOK_ARP_PLACES = [ARP_PLACES.ROOT, ARP_PLACES.FIFTH, ARP_PLACES.ROOT, ARP_PLACES.SEVENTH];
/** They are taken from the octave that starts this many semitones below the tune. */
const HOOK_ARP_REACH = 8;
const HOOK_ARP_SOFTER = 0.7;
const HOOK_ARP_SWEEP_BEATS = 16;
const HOOK_ARP_SWEEP_OCTAVES = 1.1;

/** A lead's filter opens and closes once in this time, which is one round of the hook. */
const LEAD_SWELL_BEATS = 16;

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

const beatOf = bar => bar * BEATS_PER_BAR;

/** The sections of a song: the whole form, or a short one. The seed draws the first short one, and the rounds go on from it. */
export function tranceForm({ form, round = 0 }, random) {
  if (form !== 'short') {
    return FORM;
  }
  const first = random.int(0, SHORT_FORMS.length - 1);
  return SHORT_FORMS[(first + round) % SHORT_FORMS.length];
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

/**
 * The channels pad and pluck introduce the hook in the breakdowns, and the lead plays it in the climaxes.
 * @param {object} builder
 * @param {Array<object>} sections
 * @param {Array<object>} timeline Seventh chords.
 * @param {object} options
 * @param {object} options.hook
 * @param {string} options.leadChannel
 * @param {string|null} [options.arpChannel] If given, this sound takes over halfway through a climax and plays the hook
 *   broken into 16ths, after the lead's filter has opened over the first half.
 * @param {[number, number]|null} [options.swellCutoffs] If given, the lead's low-pass swells between these in the
 *   climaxes, in Hz: [closed, open].
 */
export function addTranceMelody(
  builder,
  sections,
  timeline,
  { hook, leadChannel, arpChannel = null, swellCutoffs = null }
) {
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
    const { startBar, endBar } = section;
    const heldUntil = arpChannel ? (startBar + endBar) / 2 : endBar;
    const melody = { hook, channel: leadChannel, placement: LEAD_PLACEMENT };
    addMelody(builder, { startBar, endBar: heldUntil }, timeline, melody);
    if (swellCutoffs) {
      addFilterSwells(builder, leadChannel, { start: beatOf(startBar), end: beatOf(heldUntil) }, swellCutoffs);
    }
    if (arpChannel) {
      const [closed, open] = CLIMAX_LEAD_CUTOFFS;
      builder.automate(leadChannel, beatOf(startBar), 'cutoff', closed);
      // The jump to the first cutoff takes a moment, and the sweep starts after it.
      const sweepStart = beatOf(startBar) + STEP_BEATS;
      builder.automate(leadChannel, sweepStart, 'cutoff', open, beatOf(heldUntil) - sweepStart);
      const arpeggiator = createHookArpeggiator(builder, timeline);
      addMelody(arpeggiator, { startBar: heldUntil, endBar }, timeline, { ...melody, channel: arpChannel });
    }
  }
}

function addFilterSwells(builder, channel, { start, end }, [closed, open]) {
  const rampBeats = LEAD_SWELL_BEATS / 2;
  builder.automate(channel, start, 'cutoff', closed);
  for (let beat = start; beat < end; beat += LEAD_SWELL_BEATS) {
    // The jump to the first cutoff takes a moment, and the sweep starts after it.
    builder.automate(channel, beat + STEP_BEATS, 'cutoff', open, rampBeats - STEP_BEATS);
    builder.automate(channel, beat + rampBeats, 'cutoff', closed, rampBeats);
  }
}

/**
 * Takes the place of the builder for a melody, and writes each of its notes as 16ths: the note itself on every third
 * one, so that the tune is still heard, and the other notes of the chord close around it in between.
 */
function createHookArpeggiator(builder, timeline) {
  return {
    note(channel, startBeat, midi, duration, velocity) {
      const steps = Math.floor(duration / STEP_BEATS);
      for (let step = 0; step < steps; step++) {
        const beat = startBeat + step * STEP_BEATS;
        const isTune = step % HOOK_ARP_CYCLE === 0;
        const { rootPc, intervals } = chordAt(timeline, beat);
        const place = HOOK_ARP_PLACES[step % HOOK_ARP_PLACES.length];
        const between = rootInRange({ rootPc: rootPc + intervals[place] }, midi - HOOK_ARP_REACH);
        builder.note(
          channel,
          beat,
          isTune ? midi : between,
          STEP_BEATS * ARP_SHARE,
          velocity * (isTune ? 1 : HOOK_ARP_SOFTER),
          { cutoffScale: hookArpOpenness(beat), arpRate: ARP_RATE }
        );
      }
    }
  };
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
