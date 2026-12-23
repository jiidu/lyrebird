/*
 * 303-style acid lines: a rolling loop of 16ths on the chord root that follows the chords. The notes stay
 * put like a programmed loop, so the line locks into the groove; what evolves is the accents and slides,
 * a few at a time, the rhythm the loop is played in, and the synth's own resonant filter sweeping open and closed
 * section by section.
 */

import { chordAt } from './harmony.js';
import { scaleIndexToMidi } from '../core/theory.js';
import { parsePattern } from '../music/notation.js';

const BEATS_PER_BAR = 4;
const STEPS_PER_BAR = 16;
const SEMITONES_PER_OCTAVE = 12;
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
/** From this glide time on, in seconds, every off-beat 16th slides too, so that the portamento is heard. */
const PORTAMENTO_SECONDS = 0.08;
/** Two octaves below the middle register, in scale steps: the acid bass range. */
const REGISTER_OFFSET = -14;

/**
 * Rhythms that the loop can be played in, two bars each: X is an accent, x a step that keeps its own. The notes come
 * from the loop, so a new rhythm sounds like the same line phrased another way.
 */
const ACID_RHYTHMS = {
  gallop: 'X.xx X.xx X.xx X.xx  X.xx X.xx X.xx Xxxx',
  /** The three 16ths between the kicks. */
  betweenKicks: '.xxX .xxX .xxX .xxX  .xxX .xxX .xXx XxXx',
  /** Every third 16th, running over the bar line. */
  threes: 'X..x ..X. .x.. X..x  ..X. .x.. X..x ..Xx',
  syncopated: 'X..x X..x ..X. x..x  X..x X..x ..X. xxXx',
  /** A busy first half, answered by silence and a run into the next pass. */
  question: 'Xxxx X.x. X... ....  ..xx X.x. X... XxXx',
  stutter: 'XX.. XX.. x.x. XXxx  XX.. XX.. XxXx X...',
  offBeat: 'x.X. .xX. ..X. .xX.  x.X. .xX. ..X. xxXx',
  halfTime: 'X... x.X. ..x. X.x.  X... x.X. ..xx Xxxx'
};
/** The loop as it was composed: a nearly unbroken roll of 16ths. */
const OWN_RHYTHM = null;
/** Rhythms that keep rolling carry a song; the others, with their holes and jolts, are heard against them. */
const MAIN_RHYTHMS = [OWN_RHYTHM, ACID_RHYTHMS.gallop, ACID_RHYTHMS.betweenKicks, ACID_RHYTHMS.syncopated];
const CONTRASTING_RHYTHMS = [
  ACID_RHYTHMS.threes,
  ACID_RHYTHMS.question,
  ACID_RHYTHMS.stutter,
  ACID_RHYTHMS.offBeat,
  ACID_RHYTHMS.halfTime
];
/** Main, main, contrast, main: the oldest way to make a repeating line make sense. */
const RHYTHM_FORM = ['main', 'main', 'contrast', 'main'];
const DEFAULT_RHYTHM_BARS = 4;
/** In a rhythm with rests, a slide holds its note over a rest of at most this many steps. */
const LONGEST_HELD_REST = 2;

/** Scale steps above the chord root that pull a line away from it: the seventh and, an octave up, the third. */
const COLOR_DEGREES = [6, 9];

/**
 * A main rhythm that keeps coming back and one that contrasts with it, both drawn from the seed.
 * @param {object} random
 * @param {number} [barsPerRhythm]
 * @returns {(bar:number) => string|null} The rhythmAt of addAcidLine.
 */
export function createAcidRhythms(random, barsPerRhythm = DEFAULT_RHYTHM_BARS) {
  const rhythms = { main: random.pick(MAIN_RHYTHMS), contrast: random.pick(CONTRASTING_RHYTHMS) };
  return bar => rhythms[RHYTHM_FORM[Math.floor(bar / barsPerRhythm) % RHYTHM_FORM.length]];
}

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
 * @param {(bar:number) => string|null} [options.rhythmAt] The two-bar rhythm from a bar on, or null for the loop's
 *   own; see createAcidRhythms.
 * @param {number} [options.tension] How many off-beat steps per bar jump to the chord's seventh or high third,
 *   accented and slid out of. Every note of the line belongs to the chord and the key.
 * @param {number} [options.highest] Notes above this one are played an octave lower.
 * @param {(beat:number) => number} [options.gateAt] Scales the length of the notes at a beat; slides stay tied.
 * @param {(beat:number) => number} [options.glideAt] How long a slide takes at a beat, in seconds.
 * @param {(beat:number) => {wave?:string, decayScale?:number, cutoff?:number, octave?:number}} [options.voiceAt]
 *   The sound at a beat: the synth's wave, its filter decay and cutoff as multiples of the preset's, and how
 *   many octaves the line moves.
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
    highest = Infinity,
    gateAt = null,
    glideAt = null,
    voiceAt = null,
    rhythmAt = () => OWN_RHYTHM,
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
      const steps = inRhythm(pattern, rhythmAt(bar)).map((step, index) =>
        playsAt(bar + Math.floor(index / STEPS_PER_BAR)) ? step : { ...step, plays: false }
      );
      addAcidBars(builder, {
        channel,
        steps,
        startBeat: bar * BEATS_PER_BAR,
        timeline,
        key,
        sweep,
        highest,
        gateAt,
        glideAt,
        voiceAt
      });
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
 * Moves off-beat steps to the chord's more colourful notes, the same steps in both bars so they belong to the
 * loop. The beats keep their notes: the colour needs something steady to pull against.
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
    bent.set(index, COLOR_DEGREES[bent.size % COLOR_DEGREES.length]);
  }
  return pattern.map((step, index) => {
    const degree = bent.get(index % STEPS_PER_BAR);
    return degree === undefined ? step : { ...step, degree, accent: true, slide: true };
  });
}

/** The loop's notes on the steps of a rhythm. */
function inRhythm(pattern, rhythm) {
  if (rhythm === OWN_RHYTHM) {
    return pattern;
  }
  const velocities = new Map(parsePattern(rhythm).map(({ step, velocity }) => [step, velocity]));
  return pattern.map((step, index) => ({
    ...step,
    plays: velocities.has(index),
    accent: step.accent || velocities.get(index) === 1,
    holdsOverRests: true
  }));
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

/** Ties the off-beat 16ths into the notes after them wherever the glide is long. */
function withPortamento(pattern, startBeat, glideAt) {
  return pattern.map((step, index) => {
    const isLong = glideAt(startBeat + index * STEP_BEATS) >= PORTAMENTO_SECONDS;
    return isLong && index % 2 === 1 ? { ...step, slide: true } : step;
  });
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

function addAcidBars(
  builder,
  { channel, steps: pattern, startBeat, timeline, key, sweep, highest, gateAt, glideAt, voiceAt }
) {
  const steps = glideAt ? withPortamento(pattern, startBeat, glideAt) : pattern;
  let slideFrom = null;
  steps.forEach((step, index) => {
    if (!step.plays) {
      return;
    }
    const beat = startBeat + index * STEP_BEATS;
    const chord = chordAt(timeline, beat);
    const { octave = 0, cutoff = 1, ...sound } = voiceAt?.(beat) ?? {};
    const played = scaleIndexToMidi(key, chord.degree + step.degree + REGISTER_OFFSET) + octave * SEMITONES_PER_OCTAVE;
    const midi = played > highest ? played - SEMITONES_PER_OCTAVE : played;
    // A slide ties into the next note and glides to it, the signature 303 sound.
    const restSteps = restAfter(steps, index);
    const isTied = step.slide && restSteps <= (step.holdsOverRests ? LONGEST_HELD_REST : 0);
    const gate = isTied || !gateAt ? 1 : gateAt(beat);
    const duration = STEP_BEATS * (isTied ? restSteps + SLIDE_GATE : NOTE_GATE * gate);
    const extra = { cutoffScale: sweep(beat) * cutoff, ...sound };
    if (gateAt) {
      extra.gate = gate;
    }
    if (slideFrom !== null) {
      extra.glideFrom = slideFrom;
      if (glideAt) {
        extra.glide = glideAt(beat);
      }
    }
    builder.note(channel, beat, midi, duration, step.accent ? 1 : 0.6, extra);
    slideFrom = isTied ? midi : null;
  });
}

/** How many steps are silent between a step and the next note: Infinity when no note follows. */
function restAfter(steps, index) {
  const next = steps.findIndex((step, candidate) => candidate > index && step.plays);
  return next === -1 ? Infinity : next - index - 1;
}
