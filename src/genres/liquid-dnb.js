/*
 * Liquid drum & bass: fast, rolling breakbeats under slow, warm harmony.
 *   intro (pads, hats) → drop → roll (reese layer, ride) → break (beatless, theme) → drop 2 → outro
 * 172–175 bpm, minor ninth chords two bars each on electric piano with rootless voicings, a deep sub
 * bass gliding between roots, a two-step break with ghost snares and fills, and a floating 16-bar theme.
 */

import { PROGRESSIONS, voiceTimeline, chordAt } from '../compose/harmony.js';
import { generateMelody, ornamentMelody, moveMelody } from '../compose/melody.js';
import { BREAKBEATS, addBreakbeat } from '../compose/breakbeats.js';
import { startGenreSong, rootInRange, addNotes, chordsIn, introBassPart } from '../compose/arrangement.js';

const BARS_PER_CHORD = 2;
const THEME_BARS = 16;
const SUB_LOW = 31;
const DRUM_CHANNELS = { kick: 'kick', snare: 'snare', hat: 'closedHat' };
const THEME_INSTRUMENTS = ['piano', 'vibraphone', 'flute'];

const FORM = [
  { name: 'intro', bars: 16 },
  { name: 'drop', bars: 32 },
  { name: 'roll', bars: 32 },
  { name: 'break', bars: 16 },
  { name: 'drop2', bars: 32 },
  { name: 'outro', bars: 16 }
];

function liquidChannels(random) {
  const theme = random.pick(THEME_INSTRUMENTS);
  return {
    kick: { instrument: 'breakKick', volume: -4, sidechainSource: true, highpass: 30 },
    snare: { instrument: 'breakSnare', volume: -5, reverb: 0.18 },
    closedHat: { instrument: 'closedHat', volume: -16, pan: 0.2 },
    ride: { instrument: 'ride', volume: -18, pan: -0.25, minIntensity: 0.5 },
    shaker: { instrument: 'shaker', volume: -20, pan: 0.35, minIntensity: 0.3 },
    sub: { instrument: 'subBass', volume: -6, sidechain: 0.3 },
    reese: { instrument: 'reeseBass', volume: -15, highpass: 120, sidechain: 0.3, minIntensity: 0.6 },
    keys: {
      instrument: 'electricPiano',
      volume: -10,
      reverb: 0.4,
      delay: 0.15,
      highpass: 150,
      inserts: [{ type: 'chorus', mix: 0.5 }]
    },
    pad: { instrument: 'warmPad', volume: -12, reverb: 0.6, sidechain: 0.25, highpass: 150 },
    theme: { instrument: theme, volume: theme === 'piano' ? -8 : -9, reverb: 0.5, delay: 0.25, humanize: 0.01 },
    crash: { instrument: 'crash', volume: -15, reverb: 0.35 }
  };
}

export function generateLiquidDnb(options = {}) {
  const { random, key, sections, timeline, builder, beatOf, section, finish } = startGenreSong(options, {
    genre: 'liquidDnb',
    title: 'Liquid',
    keys: ['F', 'G', 'A', 'C', 'D', 'Eb', 'Bb'],
    mode: ['minor', 'dorian'],
    tempos: [172, 174, 175],
    form: FORM,
    progressions: PROGRESSIONS.liquid,
    barsPerChord: BARS_PER_CHORD,
    channels: liquidChannels,
    reverb: 'hall',
    delay: { beats: 0.75, feedback: 0.4 },
    era: 'ps2'
  });
  const keysVoiced = voiceTimeline(timeline, { low: 55, high: 76, voices: 4, rootlessVoicings: true });
  const padVoiced = voiceTimeline(timeline, { low: 48, high: 69, voices: 4 });
  const theme = generateMelody(random.fork('theme'), {
    key,
    timeline,
    startBeat: 0,
    bars: THEME_BARS,
    style: 'liquid',
    range: { low: 67, high: 86 },
    velocity: 0.7
  });
  const varied = ornamentMelody(random.fork('variation'), theme, { key, timeline });

  for (const part of sections) {
    const start = beatOf(part.startBar);
    const hasBeat = ['drop', 'roll', 'drop2', 'outro'].includes(part.name);
    if (part.name === 'intro') {
      addSub(builder, timeline, introBassPart(part), beatOf);
    }
    if (hasBeat) {
      const pattern = part.name === 'roll' ? BREAKBEATS.rolling : BREAKBEATS.twoStep;
      addBreakbeat(builder, pattern, DRUM_CHANNELS, part.startBar, part.bars);
      builder.pattern('shaker', start, 'gogogogogogogogo', { bars: part.bars });
      builder.note('crash', start, 49, 4, 0.8);
      addSub(builder, timeline, part, beatOf);
    } else if (part.name === 'intro') {
      builder.pattern('closedHat', beatOf(part.startBar + 8), 'x.ox.ox.x.ox.ox.', { bars: 8 });
    }
    if (part.name === 'roll' || part.name === 'drop2') {
      builder.pattern('ride', start, 'x.o.x.o.x.o.x.o.', { bars: part.bars });
    }
    if (part.name === 'roll') {
      for (const entry of chordsIn(padVoiced, part)) {
        builder.note('reese', entry.beat, rootInRange(entry.chord, SUB_LOW + 12), entry.duration * 0.95, 0.7);
      }
    }
    for (const entry of chordsIn(keysVoiced, part)) {
      // Long chords with a soft restrike before the change: the floating feel of liquid.
      builder.chord('keys', entry.beat, entry.notes, 3.5, 0.6, { strum: 0.02 });
      builder.chord('keys', entry.beat + 5.5, entry.notes, 2.3, 0.45, { strum: 0.02 });
    }
    for (const entry of chordsIn(padVoiced, part)) {
      builder.chord('pad', entry.beat, entry.notes, entry.duration, hasBeat ? 0.5 : 0.7);
    }
  }
  const [drop, breakSection, drop2] = [section('drop'), section('break'), section('drop2')];
  addNotes(builder, 'theme', moveMelody(theme, { beats: beatOf(drop.startBar + 16) }));
  addNotes(builder, 'theme', moveMelody(varied, { beats: beatOf(breakSection.startBar), velocityScale: 0.85 }));
  addNotes(builder, 'theme', moveMelody(theme, { beats: beatOf(drop2.startBar) }));
  addNotes(
    builder,
    'theme',
    moveMelody(varied, { beats: beatOf(drop2.startBar + THEME_BARS), octaves: 1, velocityScale: 0.8 })
  );
  return finish('drop');
}

/** The sub holds each chord root and glides into the next one: smooth, deep and supportive. */
function addSub(builder, timeline, part, beatOf) {
  let previous = null;
  for (let bar = part.startBar; bar < part.endBar; bar++) {
    const root = rootInRange(chordAt(timeline, beatOf(bar)), SUB_LOW);
    const extra = previous !== null && previous !== root ? { glideFrom: previous } : {};
    builder.note('sub', beatOf(bar), root, 2.4, 0.85, extra);
    builder.note('sub', beatOf(bar) + 2.75, root, 1.1, 0.7);
    previous = root;
  }
}
