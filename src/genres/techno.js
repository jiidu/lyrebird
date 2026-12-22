/*
 * Driving techno in the DJ-friendly form of 16- and 32-bar blocks:
 *   intro → groove → acid → breakdown → peak → groove 2 → outro
 * Minor or Phrygian, 128–134 bpm, harmony moving only every four bars. The interest comes from
 * evolving loops: a distorted kick with rumble underneath, polyrhythmic percussion, a snarling 303-style
 * acid line with dissonant slides that mutates a few steps every eight bars while its filter sweeps, a
 * distorted reese bass growling between the kicks, and dub chord stabs echoing through the delay.
 */

import { PROGRESSIONS, chordAt, chordTimeline, voiceTimeline } from '../compose/harmony.js';
import { addAcidLine } from '../compose/acid.js';
import { BREAKBEATS, addBreakbeat } from '../compose/breakbeats.js';
import { createGateMotion } from '../compose/gate.js';
import { INSTRUMENT_PRESETS } from '../instruments/presets.js';
import { parsePattern } from '../music/notation.js';
import {
  startGenreSong,
  sectionsNamed,
  addNotes,
  chordsIn,
  addRisingRoll,
  addRumble,
  rootInRange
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
/** The stabs join halfway through the groove. */
const STAB_ENTRY_SHARE = 0.5;
/** The sections where a chopped Amen-style break runs over the straight kick. */
const BREAK_SECTIONS = ['acid', 'peak'];
const BREAK_CHANNELS = { kick: 'breakKick', snare: 'breakSnare', hat: 'breakHat' };
/** Re-chopped every fourth bar and tuned up a little, as a sampled break sped up to the tempo would be. */
const BREAK_OPTIONS = { variation: BREAKBEATS.amenEdit, variationEvery: 4, pitch: 2 };
/** Loud open hats between the kicks, with a skip at the end of every second bar that pushes into the next. */
const OPEN_HATS = '..X...X...X...X. ..X...X...X..oXx';
/** How far each channel opens into the long reverb by the end of a bar. */
const REVERB_SWELLS = { acid: 0.45, stab: 0.7, breakSnare: 0.5, clap: 0.35 };
const REVERB_SWELL_CHANCE = 0.6;
/** The swell takes the bar's last beats and shuts on the next downbeat, leaving the tail to ring over a dry start. */
const REVERB_SWELL_LENGTHS = [1, 2, 3];
/** The pad's low-pass at the start and the end of an ambient moment, in Hz. */
const AMBIENT_PAD_CUTOFFS = [700, 6000];
/** The sections that end in a rising snare roll, and how many bars it takes. */
const RISING_ROLL_BARS = { acid: 1, ambient: 2, breakdown: 4 };
const CRASH_BARS = 4;
/** The pushed crash lands an off-beat and a beat early, against the kick. */
const CRASH_PUSH_BEATS = 1.5;
/** Dissonant steps per bar of the acid line. */
const ACID_TENSION = 2;

/** The 'acid' preset with an edge: accents open the filter further and there is a little more drive. */
const SNARLING_ACID = {
  ...INSTRUMENT_PRESETS.acid,
  filter: { ...INSTRUMENT_PRESETS.acid.filter, q: 14, velocity: 1.9 },
  glide: 0.09,
  body: { drive: 4.5 }
};

/** A reese with wide, slowly beating saws and some drive: a low growl. */
const GROWLING_REESE = {
  ...INSTRUMENT_PRESETS.reeseBass,
  oscillators: [
    { wave: 'sawtooth', unison: 3, spread: 44, width: 0.3 },
    { wave: 'square', octave: 1, detune: -13, gain: 0.25 }
  ],
  filter: { frequency: 520, q: 2, slope: 24, envelope: 1.2, decay: 0.2, sustain: 0.4, keyTrack: 0.3 },
  body: { drive: 3 }
};
/** The growl fills the gaps after each kick: [beat, length, filter opening], one bar long. */
const REESE_HITS = [
  [0.25, 0.7, 0.7],
  [2.25, 0.7, 0.8],
  [3.5, 0.45, 1.4]
];
/**
 * How far the growl's filter opens per section: [start, end]. It is there from the first bar but stays
 * dark until the acid line arrives.
 */
const REESE_OPENNESS = {
  intro: [0.45, 0.55],
  groove: [0.55, 1],
  acid: [1, 1.2],
  peak: [1.1, 1.5],
  groove2: [1.2, 0.7]
};
/** The last hit of every fourth bar leans on the flat second, pulling back to the root. */
const REESE_PHRASE_BARS = 4;

const FORM = [
  { name: 'intro', bars: 16 },
  { name: 'groove', bars: 32 },
  { name: 'acid', bars: 32 },
  { name: 'breakdown', bars: 16 },
  { name: 'peak', bars: 32 },
  { name: 'groove2', bars: 16 },
  { name: 'outro', bars: 16 }
];

/** 30 seconds at 128 bpm half at full force from the first bar, half ambient: for judging the sound, not the arrangement. */
const SHORT_FORM = [
  { name: 'acid', bars: 8 },
  { name: 'ambient', bars: 8 }
];

/** An open hat with body: it reaches down to 3.5 kHz, where the preset's thin top would drown under the kick. */
const SIZZLING_HAT = {
  ...INSTRUMENT_PRESETS.openHat,
  frequency: 7000,
  lowCut: 3500,
  decay: 0.26,
  noiseLevel: 0.6
};
/** The break's ride-like hats, cut short: eight long ride tails a bar would cost more than the rest of the drums. */
const BREAK_HAT = { ...INSTRUMENT_PRESETS.ride, decay: 0.14, noiseLevel: 0.4 };
/** A burst of white noise that opens an ambient moment and is left to echo away. */
const NOISE_HISS = {
  engine: 'synth',
  oscillators: [],
  noise: { gain: 1, filterType: 'highpass', frequency: 1800, q: 0.6, attack: 0.01, decay: 0.7, release: 0.2 },
  amp: { attack: 0.005, decay: 0.1, sustain: 1, release: 0.2 },
  gain: 0.3
};
/** Overdrive and a few lost bits: the break should sound like it came off a worn sampler. */
const BREAK_GRIT = [
  { type: 'saturation', drive: 6, mix: 0.6 },
  { type: 'crusher', bits: 6, mix: 0.3 }
];

const CHANNELS = {
  kick: { instrument: 'technoKick', volume: -3, sidechainSource: true, highpass: 28 },
  rumble: { instrument: 'subBass', volume: -11, sidechain: 0.9, lowpass: 180, reverb: 0.15 },
  clap: { instrument: 'clap', volume: -10, reverb: 0.35 },
  closedHat: { instrument: 'closedHat', volume: -16, pan: 0.15 },
  openHat: { instrument: SIZZLING_HAT, volume: 3, pan: -0.1, reverb: 0.08 },
  ride: { instrument: 'ride', volume: -19, pan: 0.25, minIntensity: 0.6 },
  shaker: { instrument: 'shaker', volume: -19, pan: -0.35, minIntensity: 0.3 },
  rim: { instrument: 'rim', volume: -15, pan: 0.35, delay: 0.25, minIntensity: 0.4 },
  tom: { instrument: 'tom', volume: -14, pan: -0.3, reverb: 0.2, minIntensity: 0.5 },
  // Thinned out below, so the straight kick keeps the low end to itself.
  breakKick: { instrument: 'breakKick', volume: -9, highpass: 110 },
  breakSnare: { instrument: 'breakSnare', volume: -6, highpass: 180, reverb: 0.12, inserts: BREAK_GRIT },
  breakHat: { instrument: BREAK_HAT, volume: -9, pan: 0.15, lowpass: 9000 },
  acid: {
    instrument: SNARLING_ACID,
    volume: -7,
    delay: 0.18,
    reverb: 0.1,
    sidechain: 0.2,
    highpass: 90,
    minIntensity: 0.4,
    inserts: [{ type: 'saturation', drive: 4, mix: 0.5 }]
  },
  // Kept low and out of the kick's and the acid's way: it should be felt more than heard.
  reese: { instrument: GROWLING_REESE, volume: -15, sidechain: 0.85, highpass: 110, lowpass: 1400, minIntensity: 0.3 },
  stab: { instrument: 'stab', volume: -14, delay: 0.5, reverb: 0.4, pan: -0.2, sidechain: 0.5, highpass: 300 },
  pad: { instrument: 'warmPad', volume: -6, reverb: 0.6, highpass: 150, inserts: [{ type: 'chorus', mix: 0.4 }] },
  hiss: { instrument: NOISE_HISS, volume: -5, delay: 0.75, reverb: 0.3, longReverb: 0.8 },
  snare: { instrument: 'snare', volume: -7, reverb: 0.3 },
  crash: { instrument: 'crash', volume: -7, reverb: 0.3 },
  riser: { instrument: 'riser', volume: -11, reverb: 0.3 },
  impact: { instrument: 'impact', volume: -7, reverb: 0.4 }
};

const STAB_RHYTHMS = ['..x.....x.......', '...x..x.......x.', 'x.....x.....x...', '..x..x....x..x..'];

/** Besides the common options, form: 'short' composes a 16-bar version that loops as a whole. */
export function generateTechno(options = {}) {
  const isShort = options.form === 'short';
  const { random, key, sections, totalBars, romans, timeline, builder, finish } = startGenreSong(options, {
    genre: 'techno',
    title: 'Techno',
    keys: ['A', 'F', 'G', 'D', 'E', 'C'],
    mode: ['minor', 'phrygian', 'minor'],
    tempos: [128, 130, 132, 134],
    form: isShort ? SHORT_FORM : FORM,
    progressions: PROGRESSIONS.techno,
    barsPerChord: BARS_PER_CHORD,
    channels: CHANNELS,
    reverb: 'plate',
    longReverb: 'cavern',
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
    random: random.fork('acid'),
    tension: ACID_TENSION,
    gateAt: createGateMotion(random.fork('acid gate'), totalBars)
  });
  addReese(builder, {
    sections: sectionsNamed(sections, ...Object.keys(REESE_OPENNESS)),
    timeline,
    gateAt: createGateMotion(random.fork('reese gate'), totalBars)
  });
  for (const section of sectionsNamed(sections, ...BREAK_SECTIONS)) {
    addBreakbeat(builder, BREAKBEATS.amen, BREAK_CHANNELS, section.startBar, section.bars, BREAK_OPTIONS);
  }
  addStabsAndPads(builder, sections, seventhTimeline, random.fork('stabs'));
  addReverbSwells(builder, totalBars, random.fork('reverb'));
  addAmbientPads(builder, sectionsNamed(sections, 'ambient'), seventhTimeline);
  addTransitions(builder, sections);
  return finish(isShort ? undefined : 'groove');
}

const beatOf = bar => bar * BEATS_PER_BAR;

function addDrums(builder, sections, random) {
  // Percussion loops of 3 and 5 sixteenths cross the 4/4 grid, so the groove keeps shifting against the kick.
  const rimPattern = random.pick(['x..x..x..x..x..x', 'x....x....x....x', '..x..x..x..x..x.']);
  const tomPattern = random.pick(['......x.......x.', '...x.......x..x.', '..........x..x..']);
  for (const section of sections) {
    if (section.name === 'ambient') {
      continue;
    }
    const start = beatOf(section.startBar);
    const bars = section.bars;
    if (section.name !== 'breakdown') {
      builder.pattern('kick', start, 'X...X...X...X...', { bars });
    }
    if (section.name === 'intro') {
      const hatBars = bars / 2;
      builder.pattern('closedHat', beatOf(section.endBar - hatBars), 'g.x.g.x.g.x.g.x.', { bars: hatBars });
      builder.pattern('openHat', beatOf(section.endBar - hatBars), OPEN_HATS, { bars: hatBars, velocity: 0.75 });
      continue;
    }
    if (section.name === 'breakdown') {
      builder.pattern('shaker', start, 'gogogogogogogogo', { bars: 8 });
      continue;
    }
    builder.pattern('closedHat', start, 'gox.gox.gox.goxo', { bars });
    builder.pattern('openHat', start, OPEN_HATS, { bars });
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

/** The rumble plays from the first bar through the first half of the outro: the song never starts as bare drums. */
function rumbleParts(sections) {
  return sectionsNamed(sections, 'intro', 'groove', 'acid', 'peak', 'groove2', 'outro').map(section => {
    return section.name === 'outro' ? { ...section, endBar: section.startBar + 8 } : section;
  });
}

/** The growling bass on the chord root, between the kicks. */
function addReese(builder, { sections, timeline, gateAt }) {
  for (const section of sections) {
    const [from, to] = REESE_OPENNESS[section.name];
    for (let bar = section.startBar; bar < section.endBar; bar++) {
      const openness = from + ((to - from) * (bar - section.startBar)) / section.bars;
      const root = rootInRange(chordAt(timeline, beatOf(bar)), RUMBLE_LOW);
      const endsPhrase = (bar + 1) % REESE_PHRASE_BARS === 0;
      REESE_HITS.forEach(([offset, duration, opening], index) => {
        const leans = endsPhrase && index === REESE_HITS.length - 1;
        const beat = beatOf(bar) + offset;
        builder.note('reese', beat, leans ? root + 1 : root, duration * gateAt(beat), 0.85, {
          cutoffScale: opening * openness
        });
      });
    }
  }
}

function addStabsAndPads(builder, sections, timeline, random) {
  const rhythm = random.pick(STAB_RHYTHMS);
  const voiced = voiceTimeline(timeline, { low: 55, high: 72, voices: 4 });
  for (const section of sectionsNamed(sections, 'groove', 'breakdown', 'peak', 'groove2')) {
    const startBar = section.name === 'groove' ? section.startBar + section.bars * STAB_ENTRY_SHARE : section.startBar;
    for (let bar = startBar; bar < section.endBar; bar++) {
      const entry = voiced.find(item => item.beat <= beatOf(bar) && item.beat + item.duration > beatOf(bar));
      for (const hit of parsePattern(rhythm)) {
        builder.chord('stab', beatOf(bar) + hit.step * STEP_BEATS, entry.notes, 0.3, 0.9 * hit.velocity);
      }
    }
  }
  const padVoicings = voiceTimeline(timeline, { low: 48, high: 67, voices: 4 });
  const pads = sectionsNamed(sections, 'breakdown').flatMap(breakdown => chordsIn(padVoicings, breakdown));
  for (const entry of pads) {
    addNotes(
      builder,
      'pad',
      entry.notes.map(midi => ({ beat: entry.beat, duration: entry.duration, midi, velocity: 0.7 }))
    );
  }
}

/** Bars that grow into a long reverb towards their end: the tail length keeps changing as the loop runs. */
function addReverbSwells(builder, totalBars, random) {
  for (let bar = 0; bar < totalBars; bar++) {
    for (const [channel, level] of Object.entries(REVERB_SWELLS)) {
      if (!random.chance(REVERB_SWELL_CHANCE)) {
        continue;
      }
      const beats = random.pick(REVERB_SWELL_LENGTHS);
      builder.automate(channel, beatOf(bar + 1) - beats, 'longReverb', level, beats * 0.9);
      if (bar + 1 < totalBars) {
        builder.automate(channel, beatOf(bar + 1), 'longReverb', 0);
      }
    }
  }
}

/** Crashes that keep the hard sections exploding: one every four bars, and a pushed one just before each. */
function addCrashes(builder, section) {
  for (let bar = section.startBar + CRASH_BARS; bar <= section.endBar; bar += CRASH_BARS) {
    builder.note('crash', beatOf(bar) - CRASH_PUSH_BEATS, 49, 1, 0.6);
    if (bar < section.endBar) {
      builder.note('crash', beatOf(bar), 49, 4, 0.8);
    }
  }
}

/**
 * A moment of pads without drums or bass: a hiss of noise echoing into the space, a low chord, a higher voicing joining halfway, and a filter that
 * slowly opens until the drums return.
 */
function addAmbientPads(builder, sections, timeline) {
  const lowVoicings = voiceTimeline(timeline, { low: 45, high: 64, voices: 4 });
  const highVoicings = voiceTimeline(timeline, { low: 62, high: 81, voices: 3 });
  for (const section of sections) {
    builder.note('hiss', beatOf(section.startBar), 60, 1.5, 0.9);
    const [closed, open] = AMBIENT_PAD_CUTOFFS;
    const sectionBeats = beatOf(section.bars);
    builder.automate('pad', beatOf(section.startBar), 'cutoff', closed);
    builder.automate('pad', beatOf(section.startBar) + 1, 'cutoff', open, sectionBeats - 1);
    for (const entry of chordsIn(lowVoicings, section)) {
      builder.chord('pad', entry.beat, entry.notes, entry.duration, 0.85);
    }
    for (const entry of chordsIn(highVoicings, section)) {
      const half = entry.duration / 2;
      builder.chord('pad', entry.beat + half, entry.notes, half, 0.6);
    }
  }
}

function addTransitions(builder, sections) {
  for (const breakdown of sectionsNamed(sections, 'breakdown')) {
    builder.note('riser', beatOf(breakdown.endBar - 8), 60, beatOf(8), 0.8);
  }
  for (const section of sectionsNamed(sections, ...Object.keys(RISING_ROLL_BARS))) {
    const bars = RISING_ROLL_BARS[section.name];
    addRisingRoll(builder, 'snare', beatOf(section.endBar - bars), beatOf(bars));
  }
  for (const section of sectionsNamed(sections, 'groove', 'acid', 'peak', 'groove2')) {
    builder.note('crash', beatOf(section.startBar), 49, 4, 0.8);
  }
  for (const section of sectionsNamed(sections, ...BREAK_SECTIONS)) {
    addCrashes(builder, section);
  }
  for (const peak of sectionsNamed(sections, 'peak')) {
    builder.note('impact', beatOf(peak.startBar), 36, 4, 0.9);
  }
}
