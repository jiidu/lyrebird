/*
 * A late-90s rally game theme: atmosphere and loops rather than tunes, the way the in-game and menu
 * music of PlayStation rally games works.
 *   intro (kick and open hats, pad, acid fading in) → groove (break, acid) → breakdown (pads, acid low)
 *   → groove 2 (break, acid wide open, percussion) → outro
 * 128–132 bpm, minor or Phrygian, four bars per chord. A breakbeat on the techno kick with open hats on
 * the off-beats, a rolling acid bass loop whose filter carries the song's movement, and long pads and
 * strings in a big reverb. No lead melody, no stabs: the loops and the atmosphere are the music.
 */

import { PROGRESSIONS, voiceTimeline } from '../compose/harmony.js';
import { BREAKBEATS, addBreakbeat } from '../compose/breakbeats.js';
import { addAcidLine } from '../compose/acid.js';
import { startGenreSong, sectionsNamed, chordsIn, addSnareRoll, INTRO_BASS_BAR } from '../compose/arrangement.js';

const BARS_PER_CHORD = 4;
/** Breaks that sit under a rolling acid loop: heavy and straight enough not to fight it. */
const BREAKS = [BREAKBEATS.bigBeat, BREAKBEATS.funky];
const BREAK_CHANNELS = { kick: 'kick', snare: 'snare', hat: 'closedHat' };
/** The intro's drums: kick and off-beat open hats first, the full break from this bar. */
const INTRO_BREAK_BAR = 8;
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
const ACID_ENTRY_BARS = { intro: INTRO_BASS_BAR };

const FORM = [
  { name: 'intro', bars: 16 },
  { name: 'groove', bars: 32 },
  { name: 'breakdown', bars: 16 },
  { name: 'groove2', bars: 32 },
  { name: 'outro', bars: 16 }
];

const CHANNELS = {
  kick: { instrument: 'technoKick', volume: -3, sidechainSource: true, highpass: 28 },
  snare: { instrument: 'breakSnare', volume: -9, reverb: 0.25, lowpass: 4500 },
  closedHat: { instrument: 'closedHat', volume: -19, pan: 0.2, lowpass: 9000 },
  openHat: { instrument: 'openHat', volume: -11, pan: -0.1, reverb: 0.15, lowpass: 11000 },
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
  pad: { instrument: 'warmPad', volume: -11, reverb: 0.7, highpass: 140, lowpass: 5000, sidechain: 0.35 },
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

  addDrums(builder, sections, breakPattern, beatOf);
  addAcidLine(builder, {
    channel: 'acid',
    sections,
    sweeps: ACID_SWEEPS,
    entryBars: ACID_ENTRY_BARS,
    timeline,
    key,
    random: random.fork('acid')
  });
  addAtmosphere(builder, sections, voiceTimeline(timeline, { low: 52, high: 72, voices: 4 }));
  addTransitions(builder, sections, beatOf);
  return finish('groove');
}

function addDrums(builder, sections, breakPattern, beatOf) {
  for (const part of sections) {
    const start = beatOf(part.startBar);
    if (part.name === 'breakdown') {
      builder.pattern('openHat', beatOf(part.endBar - 8), '..x...x...x...x.', { bars: 8 });
      continue;
    }
    const isIntro = part.name === 'intro';
    const breakStartBar = isIntro ? part.startBar + INTRO_BREAK_BAR : part.startBar;
    const breakEndBar = part.name === 'outro' ? part.startBar + part.bars / 2 : part.endBar;
    if (isIntro) {
      builder.pattern('kick', start, 'X...X...X...X...', { bars: INTRO_BREAK_BAR });
    }
    addBreakbeat(builder, breakPattern, BREAK_CHANNELS, breakStartBar, breakEndBar - breakStartBar);
    // Open hats on the off-beats carry the drive, from the very first bar.
    builder.pattern('openHat', start, '..x...x...x...x.', { bars: breakEndBar - part.startBar });
    if (part.name === 'groove' || part.name === 'groove2') {
      builder.pattern('shaker', start, 'gogogogogogogogo', { bars: part.bars });
    }
    if (part.name === 'groove2') {
      builder.pattern('rim', start, 'x..x..x..x..x..x', { bars: part.bars });
    }
  }
}

/** Long pads all through, strings over them where the song opens up: the atmosphere the loops sit in. */
function addAtmosphere(builder, sections, voiced) {
  for (const part of sections) {
    const withStrings = part.name === 'breakdown' || part.name === 'groove2';
    for (const entry of chordsIn(voiced, part)) {
      builder.chord('pad', entry.beat, entry.notes, entry.duration, part.name === 'breakdown' ? 0.75 : 0.6);
      if (withStrings) {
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
