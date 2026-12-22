/*
 * Driving techno in the DJ-friendly form of 16- and 32-bar blocks:
 *   intro → groove → acid → breakdown → peak → groove 2 → outro
 * Minor or Phrygian, 128–134 bpm, harmony moving only every four bars. The interest comes from
 * evolving loops: a distorted kick with rumble underneath, polyrhythmic percussion, a 303-style acid
 * line that mutates a few steps every eight bars while its filter sweeps, and dub chord stabs echoing
 * through the delay.
 */

import { PROGRESSIONS, chordTimeline, voiceTimeline } from '../compose/harmony.js';
import { addAcidLine } from '../compose/acid.js';
import { parsePattern } from '../music/notation.js';
import {
  startGenreSong,
  sectionsNamed,
  addNotes,
  addSnareRoll,
  addRumble,
  introBassPart
} from '../compose/arrangement.js';

const BEATS_PER_BAR = 4;
const BARS_PER_CHORD = 4;
const STEP_BEATS = 0.25;
const RUMBLE_LOW = 31;
/**
 * Acid filter sweeps per section, as multiples of the preset's cutoff: [start, end]. Groove 2 closes the
 * filter again towards the outro. The acid line first enters in the second half of the groove, filter
 * almost shut.
 */
const ACID_SWEEPS = {
  groove: [0.45, 0.9],
  acid: [0.7, 3.5],
  breakdown: [1, 2.2],
  peak: [0.9, 6],
  groove2: [3, 0.8]
};
const ACID_ENTRY_BARS = { groove: 16 };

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
  addRumble(builder, 'rumble', rumbleParts(sections), timeline, RUMBLE_LOW);
  addAcidLine(builder, {
    channel: 'acid',
    sections: sectionsNamed(sections, ...Object.keys(ACID_SWEEPS)),
    sweeps: ACID_SWEEPS,
    entryBars: ACID_ENTRY_BARS,
    timeline,
    key,
    random: random.fork('acid')
  });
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

/** The rumble plays from the intro's fifth bar through the first half of the outro. */
function rumbleParts(sections) {
  return sectionsNamed(sections, 'intro', 'groove', 'acid', 'peak', 'groove2', 'outro').map(section => {
    if (section.name === 'intro') {
      return introBassPart(section);
    }
    return section.name === 'outro' ? { ...section, endBar: section.startBar + 8 } : section;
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
