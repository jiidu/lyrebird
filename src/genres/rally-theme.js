/*
 * A late-90s rally game theme in the style of ambient breakbeat: atmosphere and loops rather than tunes,
 * the way the in-game and menu music of PlayStation rally games works.
 *   intro → groove → breakdown → groove 2 → outro, arranged in 8-bar phrases
 * 128–132 bpm, minor or Phrygian, four bars per chord. A breakbeat on a heavy kick with open hats on the
 * off-beats, run through a flanger, re-pitched between phrases and in places swapped for a chopped Amen,
 * as producers did with sampled breaks;
 * a rolling acid bass loop whose filter carries the song's movement; long phased pads and strings in a
 * hall. The elements take turns: a phrase may drop the drums, rest the acid or leave the pads out, so the
 * song breathes instead of everything playing at once. No lead melody and no stabs.
 */

import { PROGRESSIONS, voiceTimeline } from '../compose/harmony.js';
import { BREAKBEATS, addBreakbeat } from '../compose/breakbeats.js';
import { addAcidLine } from '../compose/acid.js';
import { startGenreSong, sectionsNamed, chordsIn, addSnareRoll } from '../compose/arrangement.js';

const BARS_PER_CHORD = 4;
const PHRASE_BARS = 8;
/** Breaks that sit under a rolling acid loop: heavy and straight enough not to fight it. */
const BREAKS = [BREAKBEATS.bigBeat, BREAKBEATS.funky];
const BREAK_CHANNELS = { kick: 'kick', snare: 'snare', hat: 'closedHat' };
/** Chopped phrases play the Amen with an edit in every other bar, the way jungle-era breaks were cut up. */
const CHOPPED_BREAK = { pattern: BREAKBEATS.amen, variation: BREAKBEATS.amenEdit, variationEvery: 2 };
/** How far a re-pitched phrase tunes the break, in semitones: a little up or down, as on a sampler. */
const BREAK_PITCHES = [2, 3, -2];
const OFF_BEAT_HATS = '..x...x...x...x.';
const FOUR_ON_THE_FLOOR = 'X...X...X...X...';
/** The acid enters this many bars into the first phrase, so the bass is there before the drums. */
const ACID_ENTRY_BAR = 4;

/**
 * Who plays in each 8-bar phrase of each section. drums: 'break', 'kick' (kick and open hats only),
 * 'hats' (open hats only) or 'none'. pitched: the break is re-tuned for this phrase. chopped: the Amen
 * break instead of the song's own, re-chopped every other bar.
 */
const PHRASES = {
  intro: [
    { drums: 'none', acid: true, pad: true },
    { drums: 'kick', acid: true, pad: true }
  ],
  groove: [
    { drums: 'break', acid: true, pad: false },
    { drums: 'break', acid: true, pad: true },
    { drums: 'break', acid: false, pad: true, strings: true, pitched: true },
    { drums: 'break', acid: true, pad: true, chopped: true }
  ],
  breakdown: [
    { drums: 'none', acid: false, pad: true, strings: true },
    { drums: 'hats', acid: true, pad: true }
  ],
  groove2: [
    { drums: 'break', acid: true, pad: true },
    { drums: 'kick', acid: true, pad: false, pitched: true },
    { drums: 'break', acid: true, pad: true, strings: true, pitched: true, chopped: true },
    { drums: 'break', acid: true, pad: true, strings: true }
  ],
  outro: [
    { drums: 'break', acid: true, pad: true },
    { drums: 'none', acid: false, pad: true }
  ]
};
const FORM = Object.entries(PHRASES).map(([name, phrases]) => ({ name, bars: phrases.length * PHRASE_BARS }));

/**
 * Acid filter sweeps per section as multiples of the preset cutoff: [start, end]. The intro opens from
 * almost shut, the breakdown closes it down again, and groove 2 opens it furthest.
 */
const ACID_SWEEPS = {
  intro: [0.35, 0.8],
  groove: [0.8, 2.5],
  breakdown: [1.2, 0.5],
  groove2: [0.8, 5],
  outro: [2, 0.4]
};

/** The flanger the break runs through: a slow jet sweep, mixed in so the hits keep their attack. */
const BREAK_FLANGER = { type: 'flanger', rate: 0.1, delay: 0.003, depth: 0.0025, feedback: 0.55, mix: 0.4 };

const CHANNELS = {
  kick: { instrument: 'technoKick', volume: -3, sidechainSource: true, highpass: 28 },
  snare: { instrument: 'breakSnare', volume: -9, reverb: 0.25, lowpass: 4500, inserts: [BREAK_FLANGER] },
  closedHat: { instrument: 'closedHat', volume: -19, pan: 0.2, lowpass: 9000, inserts: [BREAK_FLANGER] },
  openHat: {
    instrument: 'openHat',
    volume: -11,
    pan: -0.1,
    reverb: 0.15,
    lowpass: 11000,
    inserts: [{ type: 'phaser', rate: 0.15, stages: 4, frequency: 3000, depth: 2200, mix: 0.45 }]
  },
  shaker: { instrument: 'shaker', volume: -24, pan: 0.35, lowpass: 7000, minIntensity: 0.3 },
  rim: { instrument: 'rim', volume: -17, pan: 0.35, delay: 0.3, minIntensity: 0.5 },
  acid: {
    instrument: 'acid',
    volume: -7,
    delay: 0.15,
    reverb: 0.12,
    sidechain: 0.3,
    highpass: 35,
    inserts: [{ type: 'saturation', drive: 3, mix: 0.45 }]
  },
  pad: {
    instrument: 'warmPad',
    volume: -11,
    reverb: 0.7,
    highpass: 140,
    lowpass: 5000,
    sidechain: 0.35,
    inserts: [{ type: 'phaser', rate: 0.07, stages: 6, frequency: 1100, depth: 900, mix: 0.5 }]
  },
  strings: { instrument: 'strings', volume: -15, reverb: 0.75, highpass: 200, lowpass: 5000 },
  crash: { instrument: 'crash', volume: -18, reverb: 0.35, lowpass: 9000 },
  swell: { instrument: 'reverseCymbal', volume: -15, reverb: 0.4 }
};

export function generateRallyTheme(options = {}) {
  const { random, key, sections, timeline, builder, beatOf, finish } = startGenreSong(options, {
    genre: 'rallyTheme',
    title: 'Rally theme',
    keys: ['A', 'E', 'D', 'G', 'C', 'F'],
    mode: ['minor', 'minor', 'phrygian'],
    tempos: [128, 130, 132],
    form: FORM,
    progressions: PROGRESSIONS.rallyTheme,
    barsPerChord: BARS_PER_CHORD,
    channels: CHANNELS,
    reverb: 'hall',
    delay: { beats: 0.75, feedback: 0.45 },
    era: 'ps1'
  });
  const breakPattern = random.pick(BREAKS);
  const phrases = phrasesOf(sections, random.fork('pitch'));
  const phraseAt = bar => phrases.find(phrase => bar >= phrase.startBar && bar < phrase.endBar);

  for (const phrase of phrases) {
    addPhraseDrums(builder, phrase, breakPattern, beatOf);
  }
  addAcidLine(builder, {
    channel: 'acid',
    sections,
    sweeps: ACID_SWEEPS,
    entryBars: { intro: ACID_ENTRY_BAR },
    timeline,
    key,
    random: random.fork('acid'),
    playsAt: bar => phraseAt(bar).acid
  });
  addAtmosphere(builder, phrases, voiceTimeline(timeline, { low: 52, high: 72, voices: 4 }));
  addTransitions(builder, sections, beatOf);
  return finish('groove');
}

/** Every 8-bar phrase of the song with its bar range and plan; re-pitched phrases get their tuning. */
function phrasesOf(sections, random) {
  return sections.flatMap(section =>
    PHRASES[section.name].map((plan, index) => {
      const startBar = section.startBar + index * PHRASE_BARS;
      const pitch = plan.pitched ? random.pick(BREAK_PITCHES) : 0;
      return { ...plan, section: section.name, startBar, endBar: startBar + PHRASE_BARS, pitch };
    })
  );
}

function addPhraseDrums(builder, phrase, breakPattern, beatOf) {
  const start = beatOf(phrase.startBar);
  if (phrase.drums === 'none') {
    return;
  }
  builder.pattern('openHat', start, OFF_BEAT_HATS, { bars: PHRASE_BARS });
  if (phrase.drums === 'kick') {
    builder.pattern('kick', start, FOUR_ON_THE_FLOOR, { bars: PHRASE_BARS });
  }
  if (phrase.drums !== 'break') {
    return;
  }
  if (phrase.chopped) {
    const { pattern, variation, variationEvery } = CHOPPED_BREAK;
    addBreakbeat(builder, pattern, BREAK_CHANNELS, phrase.startBar, PHRASE_BARS, {
      variation,
      variationEvery,
      pitch: phrase.pitch
    });
  } else {
    addBreakbeat(builder, breakPattern, BREAK_CHANNELS, phrase.startBar, PHRASE_BARS, { pitch: phrase.pitch });
  }
  if (phrase.section === 'groove' || phrase.section === 'groove2') {
    builder.pattern('shaker', start, 'gogogogogogogogo', { bars: PHRASE_BARS });
  }
  if (phrase.section === 'groove2') {
    builder.pattern('rim', start, 'x..x..x..x..x..x', { bars: PHRASE_BARS });
  }
}

/** Long pads and strings where the phrase plan wants them: the atmosphere the loops sit in. */
function addAtmosphere(builder, phrases, voiced) {
  for (const phrase of phrases) {
    for (const entry of chordsIn(voiced, phrase)) {
      if (phrase.pad) {
        builder.chord('pad', entry.beat, entry.notes, entry.duration, phrase.drums === 'none' ? 0.75 : 0.6);
      }
      if (phrase.strings) {
        builder.chord('strings', entry.beat, entry.notes.slice(1), entry.duration, 0.5);
      }
    }
  }
}

function addTransitions(builder, sections, beatOf) {
  for (const part of sectionsNamed(sections, 'groove', 'groove2')) {
    builder.note('crash', beatOf(part.startBar), 49, 4, 0.7);
    builder.note('swell', beatOf(part.startBar - 2), 60, beatOf(2), 0.7);
  }
  const breakdown = sectionsNamed(sections, 'breakdown')[0];
  addSnareRoll(builder, 'snare', beatOf(breakdown.endBar - 2), 2);
}
