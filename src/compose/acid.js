/*
 * 303-style acid lines: a 2-bar pattern of notes, rests, accents and slides on a 16th grid that follows
 * the chords. Every few bars some steps mutate, so the line evolves over minutes without turning into
 * something else, while the synth's own resonant filter sweeps open and closed section by section.
 */

import { chordAt } from './harmony.js';
import { scaleIndexToMidi } from '../core/theory.js';

const BEATS_PER_BAR = 4;
const STEPS_PER_BAR = 16;
const STEP_BEATS = 0.25;
const PATTERN_BARS = 2;
const DEFAULT_MUTATION_BARS = 8;
/** The sweep turns over the first three quarters of a section and then holds. */
const SWEEP_SHARE = 0.75;
/** Scale steps above the chord root an acid line likes: root, octave, third, fifth, seventh, and the flat second of Phrygian. */
const ACID_DEGREES = [0, 0, 0, 7, 2, 4, 6, 1];
/** Two octaves below the middle register, in scale steps: the acid bass range. */
const REGISTER_OFFSET = -14;

/**
 * Writes an evolving acid line through the given sections.
 * @param {object} builder
 * @param {object} options
 * @param {string} options.channel
 * @param {Array<object>} options.sections The sections to play in, in order.
 * @param {Object<string, [number, number]>} options.sweeps Per section name: the filter's [start, end] as
 *   multiples of the preset cutoff.
 * @param {Object<string, number>} [options.entryBars] Per section name: bars to wait before entering.
 * @param {number} [options.mutationBars] How often a few steps change.
 */
export function addAcidLine(
  builder,
  { channel, sections, sweeps, entryBars = {}, timeline, key, random, mutationBars = DEFAULT_MUTATION_BARS }
) {
  let pattern = createAcidPattern(random);
  let firstBar = true;
  for (const section of sections) {
    const entryBar = section.startBar + (entryBars[section.name] ?? 0);
    const sweep = sweepFor(section, entryBar, sweeps[section.name]);
    for (let bar = entryBar; bar < section.endBar; bar += PATTERN_BARS) {
      if (!firstBar && (bar - entryBar) % mutationBars === 0) {
        pattern = mutateAcidPattern(random, pattern);
      }
      firstBar = false;
      addAcidBars(builder, { channel, pattern, startBeat: bar * BEATS_PER_BAR, timeline, key, sweep });
    }
  }
}

function createAcidPattern(random) {
  return Array.from({ length: STEPS_PER_BAR * PATTERN_BARS }, (_, step) => createAcidStep(random, step));
}

function createAcidStep(random, step) {
  const onBeat = step % 4 === 0;
  return {
    plays: random.chance(onBeat ? 0.8 : 0.55),
    degree: random.pick(ACID_DEGREES),
    accent: random.chance(0.25),
    slide: random.chance(0.15)
  };
}

function mutateAcidPattern(random, pattern) {
  const mutated = pattern.map(step => ({ ...step }));
  const changes = random.int(2, 4);
  for (let change = 0; change < changes; change++) {
    const step = random.int(0, mutated.length - 1);
    mutated[step] = createAcidStep(random, step);
  }
  return mutated;
}

/** The filter knob over a section: an exponential turn from start to end, since cutoff is heard in octaves. */
function sweepFor(section, entryBar, [from, to]) {
  const startBeat = entryBar * BEATS_PER_BAR;
  const sweepBeats = (section.endBar - entryBar) * BEATS_PER_BAR * SWEEP_SHARE;
  return beat => {
    const progress = Math.min(1, (beat - startBeat) / sweepBeats);
    return from * Math.pow(to / from, progress);
  };
}

function addAcidBars(builder, { channel, pattern, startBeat, timeline, key, sweep }) {
  let previousMidi = null;
  pattern.forEach((step, index) => {
    if (!step.plays) {
      previousMidi = null;
      return;
    }
    const beat = startBeat + index * STEP_BEATS;
    const chord = chordAt(timeline, beat);
    const midi = scaleIndexToMidi(key, chord.degree + step.degree + REGISTER_OFFSET);
    const next = pattern[index + 1];
    // A slide ties into the next note and glides to it, the signature 303 sound.
    const duration = step.slide && next?.plays ? STEP_BEATS * 1.05 : STEP_BEATS * 0.55;
    const extra = { cutoffScale: sweep(beat) };
    if (previousMidi !== null && pattern[index - 1]?.slide) {
      extra.glideFrom = previousMidi;
    }
    builder.note(channel, beat, midi, duration, step.accent ? 1 : 0.6, extra);
    previousMidi = midi;
  });
}
