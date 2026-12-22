/*
 * Ambient for menus and calm exploration, in four slowly changing 16-bar movements:
 *   pads alone → a sparse piano melody joins → bells answer it → the texture thins out again
 * 60–75 bpm, major or Lydian, four bars per chord, long attacks and an 8-second reverb. Nothing
 * hits hard, so it can loop for a long time without drawing attention to itself.
 */

import { PROGRESSIONS, voiceTimeline, chordAt } from '../compose/harmony.js';
import { generateMelody, ornamentMelody, moveMelody } from '../compose/melody.js';
import { chordTonesInRange } from '../core/theory.js';
import { startGenreSong, rootInRange, addNotes } from '../compose/arrangement.js';

const BARS_PER_CHORD = 4;
const MELODY_BARS = 8;
const BELL_CHANCE_PER_BEAT = 0.3;

const FORM = [
  { name: 'drift', bars: 16 },
  { name: 'melody', bars: 16 },
  { name: 'bells', bars: 16 },
  { name: 'fade', bars: 16 }
];

const CHANNELS = {
  pad: { instrument: 'warmPad', volume: -9, reverb: 0.6, highpass: 90 },
  shimmer: {
    instrument: 'supersawPad',
    volume: -20,
    reverb: 0.8,
    highpass: 500,
    inserts: [{ type: 'autopan', rate: 0.07, depth: 0.5 }]
  },
  sub: { instrument: 'subBass', volume: -16, lowpass: 200 },
  piano: { instrument: 'piano', volume: -8, reverb: 0.6, delay: 0.25, humanize: 0.02 },
  bells: { instrument: 'celesta', volume: -15, reverb: 0.75, delay: 0.35, pan: 0.3, humanize: 0.03, minIntensity: 0.2 },
  kalimba: { instrument: 'kalimba', volume: -16, reverb: 0.6, delay: 0.3, pan: -0.3, minIntensity: 0.4 }
};

export function generateAmbient(options = {}) {
  const { random, key, sections, timeline, builder, beatOf, finish } = startGenreSong(options, {
    genre: 'ambient',
    title: 'Ambient',
    keys: ['C', 'D', 'Eb', 'F', 'G', 'A', 'Bb'],
    mode: ['major', 'lydian', 'major'],
    tempos: [60, 64, 68, 72],
    form: FORM,
    progressions: PROGRESSIONS.ambient,
    barsPerChord: BARS_PER_CHORD,
    channels: CHANNELS,
    reverb: 'ambient',
    delay: { beats: 1.5, feedback: 0.45 }
  });

  for (const entry of voiceTimeline(timeline, { low: 50, high: 69, voices: 4 })) {
    builder.chord('pad', entry.beat, entry.notes, entry.duration, 0.6);
    builder.chord(
      'shimmer',
      entry.beat,
      entry.notes.slice(-2).map(midi => midi + 12),
      entry.duration,
      0.5
    );
    builder.note('sub', entry.beat, rootInRange(entry.chord, 33), entry.duration * 0.95, 0.6);
  }

  const melody = generateMelody(random.fork('melody'), {
    key,
    timeline,
    startBeat: 0,
    bars: MELODY_BARS,
    style: 'ambient',
    range: { low: 62, high: 79 },
    velocity: 0.55
  });
  const variation = ornamentMelody(random.fork('variation'), melody, { key, timeline, amount: 0.25 });
  const [, melodySection, bellSection, fadeSection] = sections;
  addNotes(builder, 'piano', moveMelody(melody, { beats: beatOf(melodySection.startBar) }));
  addNotes(builder, 'piano', moveMelody(variation, { beats: beatOf(melodySection.startBar + MELODY_BARS) }));
  addNotes(
    builder,
    'piano',
    moveMelody(melody, { beats: beatOf(bellSection.startBar + MELODY_BARS), velocityScale: 0.85 })
  );
  addBells(builder, 'bells', timeline, beatOf(bellSection.startBar), beatOf(fadeSection.endBar), random.fork('bells'));
  addBells(
    builder,
    'kalimba',
    timeline,
    beatOf(fadeSection.startBar),
    beatOf(fadeSection.endBar),
    random.fork('kalimba')
  );

  return finish();
}

/** Sparse chord tones in a high register, scattered on the beat like wind chimes. */
function addBells(builder, channel, timeline, startBeat, endBeat, random) {
  for (let beat = startBeat; beat < endBeat; beat++) {
    if (!random.chance(BELL_CHANCE_PER_BEAT)) {
      continue;
    }
    const tones = chordTonesInRange(chordAt(timeline, beat), 72, 91);
    const offset = random.pick([0, 0, 0.5]);
    builder.note(channel, beat + offset, random.pick(tones), 2, random.float(0.4, 0.7));
  }
}
