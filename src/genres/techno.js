/*
 * Driving techno in the DJ-friendly form of 16- and 32-bar blocks:
 *   intro → groove → acid → breakdown → peak → groove 2 → outro
 * Minor or Phrygian, 128–134 bpm, harmony moving only every four bars. The interest comes from
 * evolving loops: a distorted kick with rumble underneath, polyrhythmic percussion, a 303-style acid
 * line that mutates a few steps every eight bars while its filter sweeps, and dub chord stabs echoing
 * through the delay.
 */

import { PROGRESSIONS, chordTimeline, chordAt, voiceTimeline } from '../compose/harmony.js';
import { scaleIndexToMidi } from '../core/theory.js';
import { parsePattern } from '../music/notation.js';
import {
  startGenreSong,
  sectionsNamed,
  rootInRange,
  addNotes,
  addSnareRoll,
  INTRO_BASS_BAR
} from '../compose/arrangement.js';

const BEATS_PER_BAR = 4;
const BARS_PER_CHORD = 4;
const STEPS_PER_BAR = 16;
const STEP_BEATS = 0.25;
const ACID_PATTERN_BARS = 2;
const ACID_MUTATION_BARS = 8;
const RUMBLE_LOW = 31;
/**
 * Acid filter sweeps per section, as multiples of the preset's cutoff: [start, end]. The sweep covers
 * the first three quarters of a section and holds; groove 2 closes the filter again towards the outro.
 * The acid line first enters in the second half of the groove, filter almost shut.
 */
const ACID_SWEEPS = {
  groove: [0.45, 0.9],
  acid: [0.7, 3.5],
  breakdown: [1, 2.2],
  peak: [0.9, 6],
  groove2: [3, 0.8]
};
const ACID_GROOVE_ENTRY_BAR = 16;
const SWEEP_SHARE = 0.75;

const FORM = [
  { name: 'intro', bars: 16 },
  { name: 'groove', bars: 32 },
  { name: 'acid', bars: 32 },
  { name: 'breakdown', bars: 16 },
  { name: 'peak', bars: 32 },
  { name: 'groove2', bars: 16 },
  { name: 'outro', bars: 16 }
];

const CHANNELS = {
  kick: { instrument: 'technoKick', volume: -3, sidechainSource: true, highpass: 28 },
  rumble: { instrument: 'subBass', volume: -11, sidechain: 0.9, lowpass: 180, reverb: 0.15 },
  clap: { instrument: 'clap', volume: -10, reverb: 0.35 },
  closedHat: { instrument: 'closedHat', volume: -16, pan: 0.15 },
  openHat: { instrument: 'openHat', volume: -12, pan: -0.1 },
  ride: { instrument: 'ride', volume: -19, pan: 0.25, minIntensity: 0.6 },
  shaker: { instrument: 'shaker', volume: -19, pan: -0.35, minIntensity: 0.3 },
  rim: { instrument: 'rim', volume: -15, pan: 0.35, delay: 0.25, minIntensity: 0.4 },
  tom: { instrument: 'tom', volume: -14, pan: -0.3, reverb: 0.2, minIntensity: 0.5 },
  acid: {
    instrument: 'acid',
    volume: -8,
    delay: 0.18,
    reverb: 0.1,
    sidechain: 0.2,
    highpass: 45,
    minIntensity: 0.4,
    inserts: [{ type: 'saturation', drive: 3, mix: 0.45 }]
  },
  stab: { instrument: 'stab', volume: -14, delay: 0.5, reverb: 0.4, pan: -0.2, sidechain: 0.5, highpass: 300 },
  pad: { instrument: 'warmPad', volume: -13, reverb: 0.6, highpass: 150 },
  snare: { instrument: 'snare', volume: -13, reverb: 0.3 },
  crash: { instrument: 'crash', volume: -14, reverb: 0.3 },
  riser: { instrument: 'riser', volume: -11, reverb: 0.3 },
  impact: { instrument: 'impact', volume: -7, reverb: 0.4 }
};

const STAB_RHYTHMS = ['..x.....x.......', '...x..x.......x.', 'x.....x.....x...', '..x..x....x..x..'];
/** Scale steps above the chord root an acid line likes: root, octave, third, fifth, seventh, and the flat second of Phrygian. */
const ACID_DEGREES = [0, 0, 0, 7, 2, 4, 6, 1];

export function generateTechno(options = {}) {
  const { random, key, sections, romans, timeline, builder, finish } = startGenreSong(options, {
    genre: 'techno',
    title: 'Techno',
    keys: ['A', 'F', 'G', 'D', 'E', 'C'],
    mode: ['minor', 'phrygian', 'minor'],
    tempos: [128, 130, 132, 134],
    form: FORM,
    progressions: PROGRESSIONS.techno,
    barsPerChord: BARS_PER_CHORD,
    channels: CHANNELS,
    reverb: 'plate',
    delay: { beats: 0.75, feedback: 0.5 }
  });
  // Dub stabs are minor-seventh chords: add a seventh to every plain triad.
  const seventhTimeline = chordTimeline(
    key,
    romans.map(roman => (/\d/.test(roman) ? roman : `${roman}7`)),
    {
      beatsPerChord: BARS_PER_CHORD * BEATS_PER_BAR
    }
  );

  addDrums(builder, sections, random.fork('drums'));
  addRumble(builder, sections, timeline);
  addAcid(builder, sections, timeline, key, random.fork('acid'));
  addStabsAndPads(builder, sections, seventhTimeline, random.fork('stabs'));
  addTransitions(builder, sections);
  return finish('groove');
}

const beatOf = bar => bar * BEATS_PER_BAR;

function addDrums(builder, sections, random) {
  // Percussion loops of 3 and 5 sixteenths cross the 4/4 grid, so the groove keeps shifting against the kick.
  const rimPattern = random.pick(['x..x..x..x..x..x', 'x....x....x....x', '..x..x..x..x..x.']);
  const tomPattern = random.pick(['......x.......x.', '...x.......x..x.', '..........x..x..']);
  for (const section of sections) {
    const start = beatOf(section.startBar);
    const bars = section.bars;
    if (section.name !== 'breakdown') {
      builder.pattern('kick', start, 'X...X...X...X...', { bars });
    }
    if (section.name === 'intro') {
      builder.pattern('closedHat', beatOf(section.startBar + 8), 'g.x.g.x.g.x.g.x.', { bars: 8 });
      continue;
    }
    if (section.name === 'breakdown') {
      builder.pattern('shaker', start, 'gogogogogogogogo', { bars: 8 });
      continue;
    }
    builder.pattern('closedHat', start, 'gox.gox.gox.goxo', { bars });
    builder.pattern('openHat', start, '..x...x...x...x.', { bars });
    builder.pattern('shaker', start, 'gogogogogogogogo', { bars });
    const clapBars = section.name === 'outro' ? 8 : bars;
    builder.pattern('clap', start, '....x.......x...', { bars: clapBars });
    if (section.name !== 'outro') {
      builder.pattern('rim', start, rimPattern, { bars });
    }
    if (section.name === 'acid' || section.name === 'peak') {
      builder.pattern('tom', start, tomPattern, { bars, note: 43 });
    }
    if (section.name === 'peak') {
      builder.pattern('ride', start, 'x.o.x.o.x.o.x.o.', { bars });
    }
  }
}

/** The rumble: low sub notes on the off-16ths, ducked hard by the kick so it breathes around it. */
function addRumble(builder, sections, timeline) {
  for (const section of sectionsNamed(sections, 'intro', 'groove', 'acid', 'peak', 'groove2', 'outro')) {
    const startBar = section.name === 'intro' ? section.startBar + INTRO_BASS_BAR : section.startBar;
    const endBar = section.name === 'outro' ? section.startBar + 8 : section.endBar;
    for (let beat = beatOf(startBar); beat < beatOf(endBar); beat++) {
      const root = rootInRange(chordAt(timeline, beat), RUMBLE_LOW);
      [0.25, 0.5, 0.75].forEach((offset, index) =>
        builder.note('rumble', beat + offset, root, 0.24, [0.6, 0.8, 0.7][index])
      );
    }
  }
}

/**
 * A 2-bar acid pattern: notes, rests, accents and slides on a 16th grid. Every 8 bars a few steps
 * mutate, so the line evolves over minutes without ever turning into something else.
 */
function createAcidPattern(random) {
  return Array.from({ length: STEPS_PER_BAR * ACID_PATTERN_BARS }, (_, step) => createAcidStep(random, step));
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

function addAcid(builder, sections, timeline, key, random) {
  let pattern = createAcidPattern(random);
  const acidSections = sectionsNamed(sections, ...Object.keys(ACID_SWEEPS));
  for (const section of acidSections) {
    const entryBar = section.name === 'groove' ? section.startBar + ACID_GROOVE_ENTRY_BAR : section.startBar;
    const sweep = sweepFor(section, entryBar);
    for (let bar = entryBar; bar < section.endBar; bar += ACID_PATTERN_BARS) {
      if ((bar - entryBar) % ACID_MUTATION_BARS === 0 && bar !== acidSections[0].startBar + ACID_GROOVE_ENTRY_BAR) {
        pattern = mutateAcidPattern(random, pattern);
      }
      addAcidBars(builder, pattern, beatOf(bar), timeline, key, sweep);
    }
  }
}

/** The filter knob over a section: an exponential turn from start to end, since cutoff is heard in octaves. */
function sweepFor(section, entryBar) {
  const [from, to] = ACID_SWEEPS[section.name];
  const startBeat = beatOf(entryBar);
  const sweepBeats = beatOf(section.endBar - entryBar) * SWEEP_SHARE;
  return beat => {
    const progress = Math.min(1, (beat - startBeat) / sweepBeats);
    return from * Math.pow(to / from, progress);
  };
}

function addAcidBars(builder, pattern, startBeat, timeline, key, sweep) {
  let previousMidi = null;
  pattern.forEach((step, index) => {
    if (!step.plays) {
      previousMidi = null;
      return;
    }
    const beat = startBeat + index * STEP_BEATS;
    const chord = chordAt(timeline, beat);
    // Low register: the chord's root degree two octaves below middle, plus the step's scale degree.
    const midi = scaleIndexToMidi(key, chord.degree + step.degree - 14);
    const next = pattern[index + 1];
    // A slide ties into the next note and glides to it, the signature 303 sound.
    const duration = step.slide && next?.plays ? STEP_BEATS * 1.05 : STEP_BEATS * 0.55;
    const extra = { cutoffScale: sweep(beat) };
    if (previousMidi !== null && pattern[index - 1]?.slide) {
      extra.glideFrom = previousMidi;
    }
    builder.note('acid', beat, midi, duration, step.accent ? 1 : 0.6, extra);
    previousMidi = midi;
  });
}

function addStabsAndPads(builder, sections, timeline, random) {
  const rhythm = random.pick(STAB_RHYTHMS);
  const voiced = voiceTimeline(timeline, { low: 55, high: 72, voices: 4 });
  for (const section of sectionsNamed(sections, 'groove', 'breakdown', 'peak', 'groove2')) {
    const startBar = section.name === 'groove' ? section.startBar + 16 : section.startBar;
    for (let bar = startBar; bar < section.endBar; bar++) {
      const entry = voiced.find(item => item.beat <= beatOf(bar) && item.beat + item.duration > beatOf(bar));
      for (const hit of parsePattern(rhythm)) {
        builder.chord('stab', beatOf(bar) + hit.step * STEP_BEATS, entry.notes, 0.3, 0.9 * hit.velocity);
      }
    }
  }
  const breakdown = sectionsNamed(sections, 'breakdown')[0];
  const pads = voiceTimeline(timeline, { low: 48, high: 67, voices: 4 }).filter(
    entry => entry.beat >= beatOf(breakdown.startBar) && entry.beat < beatOf(breakdown.endBar)
  );
  for (const entry of pads) {
    addNotes(
      builder,
      'pad',
      entry.notes.map(midi => ({ beat: entry.beat, duration: entry.duration, midi, velocity: 0.7 }))
    );
  }
}

function addTransitions(builder, sections) {
  const breakdown = sectionsNamed(sections, 'breakdown')[0];
  const riseStart = breakdown.endBar - 8;
  builder.note('riser', beatOf(riseStart), 60, beatOf(8), 0.8);
  addSnareRoll(builder, 'snare', beatOf(breakdown.endBar - 4), 4);
  for (const section of sectionsNamed(sections, 'groove', 'acid', 'peak', 'groove2')) {
    builder.note('crash', beatOf(section.startBar), 49, 4, 0.8);
  }
  builder.note('impact', beatOf(sectionsNamed(sections, 'peak')[0].startBar), 36, 4, 0.9);
}
