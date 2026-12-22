/*
 * Ambient house, the late-90s chill-out sound of console menus and loading screens:
 *   intro → groove → float (beatless, choir and bells) → groove 2 → outro
 * 116–122 bpm, soft four-on-the-floor, congas and shaker, major-ninth chords on a chorused electric
 * piano, a round sub bass and a sparse bell melody echoing through a long delay. PS1 colouring by default.
 */

import { PROGRESSIONS, voiceTimeline, chordAt } from '../compose/harmony.js';
import { generateMelody, ornamentMelody, moveMelody } from '../compose/melody.js';
import { startGenreSong, rootInRange, addNotes, chordsIn, introBassPart } from '../compose/arrangement.js';

const BARS_PER_CHORD = 2;
const MELODY_BARS = 8;
const BASS_LOW = 33;
/** A syncopated bass figure: [beat offset in the bar, length in beats]. */
const BASS_RHYTHM = [
  [0, 1.25],
  [1.5, 0.5],
  [2.5, 0.75],
  [3.5, 0.5]
];

const FORM = [
  { name: 'intro', bars: 16 },
  { name: 'groove', bars: 32 },
  { name: 'float', bars: 16 },
  { name: 'groove2', bars: 32 },
  { name: 'outro', bars: 16 }
];

const CHANNELS = {
  kick: { instrument: 'kick', volume: -5, sidechainSource: true, highpass: 30 },
  clap: { instrument: 'clap', volume: -15, reverb: 0.45 },
  closedHat: { instrument: 'closedHat', volume: -19, pan: 0.2 },
  openHat: { instrument: 'openHat', volume: -16, pan: -0.15 },
  shaker: { instrument: 'shaker', volume: -20, pan: -0.35, minIntensity: 0.3 },
  conga: { instrument: 'conga', volume: -16, pan: 0.35, reverb: 0.2, minIntensity: 0.4 },
  bass: { instrument: 'subBass', volume: -9, sidechain: 0.35 },
  keys: {
    instrument: 'electricPiano',
    volume: -11,
    reverb: 0.5,
    delay: 0.2,
    sidechain: 0.3,
    highpass: 150,
    inserts: [{ type: 'chorus', mix: 0.5 }]
  },
  pad: { instrument: 'warmPad', volume: -12, reverb: 0.7, sidechain: 0.4, highpass: 120 },
  bells: { instrument: 'celesta', volume: -14, reverb: 0.6, delay: 0.45, pan: 0.2, minIntensity: 0.2 },
  choir: { instrument: 'choir', volume: -17, reverb: 0.8, highpass: 200 }
};

export function generateAmbientHouse(options = {}) {
  const { random, key, sections, timeline, builder, beatOf, section, finish } = startGenreSong(options, {
    genre: 'ambientHouse',
    title: 'Ambient house',
    keys: ['C', 'D', 'Eb', 'F', 'G', 'A', 'Bb'],
    mode: ['major', 'lydian'],
    tempos: [116, 118, 120, 122],
    form: FORM,
    progressions: PROGRESSIONS.ambientHouse,
    barsPerChord: BARS_PER_CHORD,
    channels: CHANNELS,
    swing: 0.2,
    reverb: 'hall',
    delay: { beats: 0.75, feedback: 0.45 },
    era: 'ps1'
  });
  const voiced = voiceTimeline(timeline, { low: 55, high: 74, voices: 4 });
  const melody = generateMelody(random.fork('melody'), {
    key,
    timeline,
    startBeat: 0,
    bars: MELODY_BARS,
    style: 'liquid',
    range: { low: 72, high: 88 },
    velocity: 0.6
  });
  const variation = ornamentMelody(random.fork('variation'), melody, { key, timeline });

  for (const part of sections) {
    const start = beatOf(part.startBar);
    const isGroove = part.name.startsWith('groove');
    if (part.name !== 'float') {
      builder.pattern('kick', start, 'x...x...x...x...', { bars: part.bars });
      builder.pattern('closedHat', start, 'g.o.g.o.g.o.g.o.', { bars: part.bars });
    }
    if (part.name === 'intro') {
      addBass(builder, timeline, introBassPart(part), beatOf);
    }
    if (isGroove) {
      builder.pattern('openHat', start, '..o...o...o...o.', { bars: part.bars });
      builder.pattern('clap', start, '....o.......o...', { bars: part.bars });
      builder.pattern('shaker', start, 'gogogogogogogogo', { bars: part.bars });
      builder.pattern('conga', start, '...o..x....o.x..', { bars: part.bars, note: 62 });
      addBass(builder, timeline, part, beatOf);
    }
    for (const entry of chordsIn(voiced, part)) {
      builder.chord('pad', entry.beat, entry.notes, entry.duration, part.name === 'float' ? 0.75 : 0.55);
      if (part.name !== 'intro') {
        // The electric piano restrikes the chord on the "and" of beat two: a gentle push.
        builder.chord('keys', entry.beat, entry.notes, 1.4, 0.6, { strum: 0.015 });
        builder.chord('keys', entry.beat + 2.5, entry.notes, 1.2, 0.45, { strum: 0.015 });
        builder.chord('keys', entry.beat + 4, entry.notes, 1.4, 0.55, { strum: 0.015 });
      }
      if (part.name === 'float') {
        builder.chord('choir', entry.beat, entry.notes.slice(1), entry.duration, 0.6);
      }
    }
  }
  const [groove, float, groove2] = [section('groove'), section('float'), section('groove2')];
  addNotes(builder, 'bells', moveMelody(melody, { beats: beatOf(groove.startBar + 16) }));
  addNotes(builder, 'bells', moveMelody(variation, { beats: beatOf(float.startBar), velocityScale: 0.9 }));
  addNotes(builder, 'bells', moveMelody(melody, { beats: beatOf(groove2.startBar + 8) }));
  addNotes(builder, 'bells', moveMelody(variation, { beats: beatOf(groove2.startBar + 16) }));
  return finish('groove');
}

function addBass(builder, timeline, part, beatOf) {
  for (let bar = part.startBar; bar < part.endBar; bar++) {
    const root = rootInRange(chordAt(timeline, beatOf(bar)), BASS_LOW);
    for (const [offset, length] of BASS_RHYTHM) {
      builder.note('bass', beatOf(bar) + offset, root, length * 0.9, offset === 0 ? 0.85 : 0.7);
    }
  }
}
