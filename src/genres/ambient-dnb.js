/*
 * Ambient drum & bass in the style of mid-90s atmospheric jungle:
 *   intro (pads, sub, filtered break) → drop → flow (edited breaks, ride, theme) → float (beatless) → drop 2 → outro
 * 168–172 bpm, minor or Dorian, one chord every four bars, so the harmony moves slowly under fast drums.
 * An Amen-style break re-chopped every fourth bar with fills at phrase ends, a deep sub that holds the
 * roots, wide pads and strings in a long hall, rootless minor-ninth chords on electric piano and a sparse
 * bell theme in the delay. PS1 colouring by default: the 12-bit sound of the era.
 */

import { PROGRESSIONS, voiceTimeline, chordAt } from '../compose/harmony.js';
import { generateMelody, moveMelody } from '../compose/melody.js';
import { BREAKBEATS, addBreakbeat } from '../compose/breakbeats.js';
import { startGenreSong, rootInRange, addNotes, chordsIn, introBassPart } from '../compose/arrangement.js';

const BARS_PER_CHORD = 4;
const THEME_BARS = 8;
const SUB_LOW = 31;
/** The break enters the intro behind a closed low-pass this many bars before the drop. */
const INTRO_BREAK_BARS = 8;
const DRUM_CHANNELS = { kick: 'kick', snare: 'snare', hat: 'hat' };
/**
 * The open low-pass of each break channel. The intro's filter fade ends here rather than fully open, so
 * the breaks stay soft enough for the ambient pads (the hats and snare are what make a mix harsh).
 */
const DRUM_LOWPASS = { kick: 20000, snare: 4500, hat: 9000 };
/**
 * Sub-bass figures over two bars: [beat offset, length in beats, semitones above the root]. Long held
 * roots with a late second note, the "boom ... boom" that leaves room for the break.
 */
const SUB_FIGURE = [
  [0, 1.75, 0],
  [2.5, 1.25, 0],
  [4, 2.75, 0],
  [7, 0.9, 7]
];
const SUB_FIGURE_BEATS = 8;
const THEME_INSTRUMENTS = ['vibraphone', 'fmBell', 'celesta'];

const FORM = [
  { name: 'intro', bars: 16 },
  { name: 'drop', bars: 32 },
  { name: 'flow', bars: 32 },
  { name: 'float', bars: 16 },
  { name: 'drop2', bars: 32 },
  { name: 'outro', bars: 16 }
];

function ambientDnbChannels(random) {
  return {
    kick: { instrument: 'breakKick', volume: -4, highpass: 30, lowpass: DRUM_LOWPASS.kick, sidechainSource: true },
    snare: { instrument: 'breakSnare', volume: -10, reverb: 0.18, lowpass: DRUM_LOWPASS.snare },
    hat: { instrument: 'closedHat', volume: -22, pan: 0.2, lowpass: DRUM_LOWPASS.hat },
    ride: { instrument: 'ride', volume: -20, pan: -0.25, lowpass: 9000, minIntensity: 0.5 },
    shaker: { instrument: 'shaker', volume: -25, pan: 0.35, lowpass: 7000, minIntensity: 0.3 },
    sub: { instrument: 'subBass', volume: -5, sidechain: 0.2 },
    reese: { instrument: 'reeseBass', volume: -17, highpass: 140, lowpass: 2500, sidechain: 0.3, minIntensity: 0.6 },
    pad: { instrument: 'warmPad', volume: -10, reverb: 0.75, highpass: 120, sidechain: 0.15 },
    strings: { instrument: 'strings', volume: -15, reverb: 0.8, highpass: 250, lowpass: 5000 },
    choir: { instrument: 'choir', volume: -18, reverb: 0.85, highpass: 250 },
    keys: {
      instrument: 'electricPiano',
      volume: -12,
      reverb: 0.5,
      delay: 0.25,
      highpass: 160,
      lowpass: 5000,
      inserts: [{ type: 'chorus', mix: 0.5 }]
    },
    theme: { instrument: random.pick(THEME_INSTRUMENTS), volume: -11, reverb: 0.55, delay: 0.4, pan: 0.15 },
    crash: { instrument: 'crash', volume: -21, reverb: 0.4, lowpass: 8000 },
    swell: { instrument: 'reverseCymbal', volume: -15, reverb: 0.5 }
  };
}

export function generateAmbientDnb(options = {}) {
  const { random, key, sections, timeline, builder, beatOf, section, finish } = startGenreSong(options, {
    genre: 'ambientDnb',
    title: 'Ambient drum & bass',
    keys: ['F', 'G', 'A', 'C', 'D', 'E', 'Bb'],
    mode: ['minor', 'dorian', 'minor'],
    tempos: [168, 170, 172],
    form: FORM,
    progressions: PROGRESSIONS.ambientDnb,
    barsPerChord: BARS_PER_CHORD,
    channels: ambientDnbChannels,
    reverb: 'cathedral',
    delay: { beats: 0.75, feedback: 0.45 },
    era: 'ps1'
  });
  const padVoiced = voiceTimeline(timeline, { low: 48, high: 69, voices: 4 });
  const keysVoiced = voiceTimeline(timeline, { low: 57, high: 76, voices: 4, rootlessVoicings: true });
  const theme = generateMelody(random.fork('theme'), {
    key,
    timeline,
    startBeat: 0,
    bars: THEME_BARS,
    style: 'liquid',
    range: { low: 69, high: 84 },
    velocity: 0.62
  });

  addDrums(builder, sections, beatOf);
  for (const part of sections) {
    addHarmony(builder, part, { padVoiced, keysVoiced });
    if (part.name === 'intro') {
      addSub(builder, timeline, introBassPart(part), beatOf);
    } else if (part.name !== 'float') {
      addSub(builder, timeline, part, beatOf);
    }
    if (part.name === 'flow') {
      for (const entry of chordsIn(padVoiced, part)) {
        builder.note('reese', entry.beat, rootInRange(entry.chord, SUB_LOW + 12), entry.duration * 0.95, 0.65);
      }
    }
  }
  addThemes(builder, { theme, section, beatOf });
  return finish('drop');
}

function addDrums(builder, sections, beatOf) {
  for (const part of sections) {
    const start = beatOf(part.startBar);
    if (part.name === 'intro') {
      // The break fades up through a closed filter, so the drop arrives with the full kit.
      const breakStart = part.endBar - INTRO_BREAK_BARS;
      addBreakbeat(builder, BREAKBEATS.amen, DRUM_CHANNELS, breakStart, INTRO_BREAK_BARS, { fillEvery: 0 });
      for (const channel of Object.values(DRUM_CHANNELS)) {
        builder.automate(channel, beatOf(breakStart), 'cutoff', 500);
        builder.automate(channel, beatOf(breakStart), 'cutoff', DRUM_LOWPASS[channel], beatOf(INTRO_BREAK_BARS));
      }
      builder.note('swell', beatOf(part.endBar - 2), 60, beatOf(2), 0.7);
      continue;
    }
    if (part.name === 'float') {
      builder.note('swell', beatOf(part.endBar - 2), 60, beatOf(2), 0.7);
      continue;
    }
    const isOutroTail = part.name === 'outro';
    const bars = isOutroTail ? part.bars / 2 : part.bars;
    addBreakbeat(builder, BREAKBEATS.amen, DRUM_CHANNELS, part.startBar, bars, {
      variation: BREAKBEATS.amenEdit,
      variationEvery: part.name === 'flow' ? 2 : 4
    });
    builder.pattern('shaker', start, 'gogogogogogogogo', { bars });
    if (part.name === 'flow' || part.name === 'drop2') {
      builder.pattern('ride', start, 'x...x...x...x...', { bars });
    }
    builder.note('crash', start, 49, 4, 0.7);
  }
}

function addHarmony(builder, part, { padVoiced, keysVoiced }) {
  const isBeatless = part.name === 'float' || part.name === 'intro';
  for (const entry of chordsIn(padVoiced, part)) {
    builder.chord('pad', entry.beat, entry.notes, entry.duration, isBeatless ? 0.75 : 0.6);
    builder.chord(
      'strings',
      entry.beat,
      entry.notes.slice(1).map(midi => midi + 12),
      entry.duration,
      0.5
    );
    if (part.name === 'float') {
      builder.chord('choir', entry.beat, entry.notes.slice(1), entry.duration, 0.55);
    }
  }
  if (part.name === 'intro') {
    return;
  }
  for (const entry of chordsIn(keysVoiced, part)) {
    // Two soft strikes per chord: on the downbeat and a pushed answer in the second bar.
    builder.chord('keys', entry.beat, entry.notes, 3.5, 0.55, { strum: 0.02 });
    builder.chord('keys', entry.beat + 6.5, entry.notes, 2.5, 0.42, { strum: 0.02 });
  }
}

/** The sub holds the chord root and glides into each new chord, deep and steady under the break. */
function addSub(builder, timeline, part, beatOf) {
  let previous = null;
  for (let beat = beatOf(part.startBar); beat < beatOf(part.endBar); beat += SUB_FIGURE_BEATS) {
    const root = rootInRange(chordAt(timeline, beat), SUB_LOW);
    for (const [offset, length, interval] of SUB_FIGURE) {
      const midi = root + interval;
      const extra = offset === 0 && previous !== null && previous !== root ? { glideFrom: previous } : {};
      builder.note('sub', beat + offset, midi, length, offset === 0 ? 0.9 : 0.72, extra);
    }
    previous = root;
  }
}

function addThemes(builder, { theme, section, beatOf }) {
  const [flow, float, drop2] = [section('flow'), section('float'), section('drop2')];
  addNotes(builder, 'theme', moveMelody(theme, { beats: beatOf(flow.startBar + 16) }));
  addNotes(builder, 'theme', moveMelody(theme, { beats: beatOf(flow.startBar + 24) }));
  addNotes(builder, 'theme', moveMelody(theme, { beats: beatOf(float.startBar), velocityScale: 0.85 }));
  addNotes(builder, 'theme', moveMelody(theme, { beats: beatOf(drop2.startBar + 8) }));
  addNotes(builder, 'theme', moveMelody(theme, { beats: beatOf(drop2.startBar + 24), octaves: 1, velocityScale: 0.7 }));
}
