/*
 * 303-style acid lines: a rolling loop of 16ths on the chord root that follows the chords. The notes stay
 * put like a programmed loop, so the line locks into the groove; what evolves is the accents and slides,
 * a few at a time, and the synth's own resonant filter sweeping open and closed section by section.
 */

import { chordAt } from './harmony.js';
import { scaleIndexToMidi } from '../core/theory.js';

const BEATS_PER_BAR = 4;
const STEPS_PER_BAR = 16;
const STEP_BEATS = 0.25;
const PATTERN_BARS = 2;
/** The second bar repeats the first except for its last beat, which answers it: a loop, not a riff. */
const ANSWER_STEPS = 4;
const DEFAULT_MUTATION_BARS = 8;
/** The sweep turns over the first three quarters of a section and then holds. */
const SWEEP_SHARE = 0.75;
/**
 * Scale steps above the chord root, weighted towards the root: root, octave and fifth hold the line
 * together, an occasional third colours it. Wider choices made the line sound scattered.
 */
const ACID_DEGREES = [0, 0, 0, 0, 0, 7, 7, 4, 4, 2];
/** How likely a step plays: every beat always plays, and a 16th between beats usually does, so the line rolls. */
const ON_BEAT_CHANCE = 1;
const OFF_BEAT_CHANCE = 0.8;
const ACCENT_CHANCE = 0.3;
const SLIDE_CHANCE = 0.25;
/** Gate lengths in steps: a played note is held most of its step, a slide ties over into the next. */
const NOTE_GATE = 0.8;
const SLIDE_GATE = 1.05;
/** Two octaves below the middle register, in scale steps: the acid bass range. */
const REGISTER_OFFSET = -14;

/** Semitones above the chord root that make a line sound threatening: the flat second and the tritone. */
const FLAT_SECOND = 1;
const TRITONE = 6;
/** What each bent step becomes, in turn: the flat second grinds most, so it comes first and returns. */
const TENSION_SEMITONES = [FLAT_SECOND, TRITONE, FLAT_SECOND + 12];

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
 * @param {(bar:number) => boolean} [options.playsAt] Whether the line plays in a bar: an arrangement can
 *   rest it for a while without restarting its sweeps or its pattern.
 * @param {number} [options.tension] How many off-beat steps per bar are bent to the flat second or the tritone,
 *   accented and slid out of. 0 keeps the line inside the key.
 * @param {(beat:number) => number} [options.gateAt] Scales the length of the notes at a beat; slides stay tied.
 */
export function addAcidLine(
  builder,
  {
    channel,
    sections,
    sweeps,
    entryBars = {},
    timeline,
    key,
    random,
    mutationBars = DEFAULT_MUTATION_BARS,
    tension = 0,
    gateAt = null,
    playsAt = () => true
  }
) {
  let pattern = addTension(createAcidPattern(random), tension, random.fork('tension'));
  let firstBar = true;
  for (const section of sections) {
    const entryBar = section.startBar + (entryBars[section.name] ?? 0);
    const sweep = sweepFor(section, entryBar, sweeps[section.name]);
    for (let bar = entryBar; bar < section.endBar; bar += PATTERN_BARS) {
      if (!firstBar && (bar - entryBar) % mutationBars === 0) {
        pattern = mutateAcidPattern(random, pattern);
      }
      firstBar = false;
      const steps = pattern.map((step, index) =>
        playsAt(bar + Math.floor(index / STEPS_PER_BAR)) ? step : { ...step, plays: false }
      );
      addAcidBars(builder, { channel, steps, startBeat: bar * BEATS_PER_BAR, timeline, key, sweep, gateAt });
    }
  }
}

function createAcidPattern(random) {
  const bar = Array.from({ length: STEPS_PER_BAR }, (_, step) => createAcidStep(random, step));
  const answer = bar.map((step, index) =>
    index < STEPS_PER_BAR - ANSWER_STEPS ? { ...step } : createAcidStep(random, index)
  );
  return [...bar, ...answer];
}

function createAcidStep(random, step) {
  const onBeat = step % 4 === 0;
  return {
    plays: random.chance(onBeat ? ON_BEAT_CHANCE : OFF_BEAT_CHANCE),
    degree: random.pick(ACID_DEGREES),
    accent: random.chance(ACCENT_CHANCE),
    slide: random.chance(SLIDE_CHANCE)
  };
}

/**
 * Bends off-beat steps to dissonant notes, the same steps in both bars so they belong to the loop. The
 * beats keep their notes: the dissonance needs something steady to rub against.
 */
function addTension(pattern, count, random) {
  const candidates = pattern
    .slice(0, STEPS_PER_BAR - ANSWER_STEPS)
    .map((step, index) => ({ step, index }))
    .filter(({ step, index }) => step.plays && index % 4 !== 0)
    .map(({ index }) => index);
  const bent = new Map();
  while (bent.size < count && candidates.length > 0) {
    const [index] = candidates.splice(random.int(0, candidates.length - 1), 1);
    bent.set(index, TENSION_SEMITONES[bent.size % TENSION_SEMITONES.length]);
  }
  return pattern.map((step, index) => {
    const semitones = bent.get(index % STEPS_PER_BAR);
    return semitones === undefined ? step : { ...step, semitones, accent: true, slide: true };
  });
}

/** Moves one or two accents or slides: the notes stay, so the loop keeps its identity. */
function mutateAcidPattern(random, pattern) {
  const mutated = pattern.map(step => ({ ...step }));
  const changes = random.int(1, 2);
  for (let change = 0; change < changes; change++) {
    const step = mutated[random.int(0, mutated.length - 1)];
    if (random.chance(0.5)) {
      step.accent = !step.accent;
    } else {
      step.slide = !step.slide;
    }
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

function addAcidBars(builder, { channel, steps, startBeat, timeline, key, sweep, gateAt }) {
  let previousMidi = null;
  steps.forEach((step, index) => {
    if (!step.plays) {
      previousMidi = null;
      return;
    }
    const beat = startBeat + index * STEP_BEATS;
    const chord = chordAt(timeline, beat);
    const midi =
      step.semitones === undefined
        ? scaleIndexToMidi(key, chord.degree + step.degree + REGISTER_OFFSET)
        : scaleIndexToMidi(key, chord.degree + REGISTER_OFFSET) + step.semitones;
    const next = steps[index + 1];
    // A slide ties into the next note and glides to it, the signature 303 sound.
    const isTied = step.slide && next?.plays;
    const gate = isTied || !gateAt ? 1 : gateAt(beat);
    const duration = STEP_BEATS * (isTied ? SLIDE_GATE : NOTE_GATE * gate);
    const extra = { cutoffScale: sweep(beat) };
    if (gateAt) {
      extra.gate = gate;
    }
    if (previousMidi !== null && steps[index - 1]?.slide) {
      extra.glideFrom = previousMidi;
    }
    builder.note(channel, beat, midi, duration, step.accent ? 1 : 0.6, extra);
    previousMidi = midi;
  });
}
