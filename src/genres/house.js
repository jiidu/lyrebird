/*
 * Deep/classic house in 16- and 32-bar blocks:
 *   intro → verse → break (piano chords, filtered hook) → drop (full hook) → verse 2 → outro
 * 120–125 bpm with a light swing, seventh and ninth chords (ii–V–I movement in major, i9–iv9 vamps in
 * minor) played as syncopated stabs, an octave-bouncing bassline, shuffled hats and shaker, and an
 * 8-bar hook that answers itself.
 */

import { PROGRESSIONS, chordAt, voiceTimeline } from '../compose/harmony.js';
import { generateMelody, ornamentMelody, moveMelody } from '../compose/melody.js';
import { parsePattern } from '../music/notation.js';
import {
  startGenreSong,
  sectionsNamed,
  rootInRange,
  addNotes,
  notesBetween,
  INTRO_BASS_BAR
} from '../compose/arrangement.js';

const BEATS_PER_BAR = 4;
const BARS_PER_CHORD = 1;
const STEP_BEATS = 0.25;
const HOOK_BARS = 8;
const BASS_LOW = 36;

const FORM = [
  { name: 'intro', bars: 16 },
  { name: 'verse', bars: 32 },
  { name: 'break', bars: 16 },
  { name: 'drop', bars: 32 },
  { name: 'verse2', bars: 16 },
  { name: 'outro', bars: 16 }
];

/** House chord stab rhythms, one bar of 16ths each. */
const CHORD_RHYTHMS = ['x..x..x...x..x..', '..x...x...x...x.', 'x.....x...x.....', '...x..x....x..x.'];

/** Bassline patterns: [16th step, semitones above the root, length in beats]. 12 is the octave bounce. */
const BASS_PATTERNS = [
  [
    [0, 0, 0.5],
    [3, 0, 0.25],
    [6, 12, 0.25],
    [8, 0, 0.5],
    [11, 0, 0.25],
    [14, 12, 0.25]
  ],
  [
    [0, 0, 0.75],
    [3, 0, 0.25],
    [7, 0, 0.25],
    [10, 0, 0.5],
    [14, 7, 0.25]
  ],
  [
    [2, 0, 0.25],
    [3, 0, 0.5],
    [6, 0, 0.25],
    [10, 0, 0.25],
    [11, 0, 0.5],
    [14, 12, 0.25]
  ],
  [
    [0, 0, 0.25],
    [2, 12, 0.25],
    [4, 0, 0.5],
    [7, 0, 0.25],
    [10, 12, 0.25],
    [12, 0, 0.5]
  ]
];

const CHORD_INSTRUMENTS = ['electricPiano', 'organ', 'piano'];

export function generateHouse(options = {}) {
  const { random, key, sections, timeline, builder, finish } = startGenreSong(options, {
    genre: 'house',
    title: 'House',
    keys: ['A', 'F', 'G', 'D', 'C', 'E', 'Bb'],
    mode: ['minor', 'major', 'minor'],
    tempos: [120, 122, 124, 125],
    form: FORM,
    progressions: key => (key.mode === 'major' ? PROGRESSIONS.houseMajor : PROGRESSIONS.houseMinor),
    barsPerChord: BARS_PER_CHORD,
    channels: houseChannels,
    swing: 0.3,
    reverb: 'room',
    delay: { beats: 0.75, feedback: 0.35 }
  });

  const hook = generateMelody(random.fork('hook'), {
    key,
    timeline,
    startBeat: 0,
    bars: HOOK_BARS,
    style: 'house',
    range: { low: 67, high: 84 },
    velocity: 0.8
  });
  const variedHook = ornamentMelody(random.fork('variation'), hook, { key, timeline });

  addDrums(builder, sections);
  addBass(builder, sections, timeline, random.pick(BASS_PATTERNS));
  addChords(builder, sections, timeline, random.pick(CHORD_RHYTHMS));
  addHooks(builder, sections, hook, variedHook);
  return finish('verse');
}

/** The chord instrument is chosen per song: electric piano, organ or piano. */
function houseChannels(random) {
  const chordInstrument = random.pick(CHORD_INSTRUMENTS);
  return {
    kick: { instrument: 'kick', volume: -3, sidechainSource: true, highpass: 30, straight: true },
    clap: { instrument: 'clap', volume: -8, reverb: 0.25 },
    closedHat: { instrument: 'closedHat', volume: -17, pan: 0.2 },
    openHat: { instrument: 'openHat', volume: -11, pan: -0.1 },
    shaker: { instrument: 'shaker', volume: -18, pan: -0.3, minIntensity: 0.3 },
    rim: { instrument: 'rim', volume: -16, pan: 0.3, minIntensity: 0.4 },
    bass: { instrument: 'houseBass', volume: -6, sidechain: 0.5, highpass: 35 },
    chords: {
      instrument: chordInstrument,
      volume: chordInstrument === 'piano' ? -8 : -9,
      reverb: 0.25,
      sidechain: 0.4,
      highpass: 150,
      inserts: chordInstrument === 'piano' ? [] : [{ type: 'chorus', mix: 0.4 }]
    },
    pad: { instrument: 'warmPad', volume: -15, reverb: 0.5, sidechain: 0.5, highpass: 200 },
    hook: {
      instrument: 'pluck',
      volume: -10,
      delay: 0.3,
      reverb: 0.25,
      sidechain: 0.3,
      highpass: 250,
      minIntensity: 0.5
    },
    piano: { instrument: 'piano', volume: -8, reverb: 0.4 },
    crash: { instrument: 'crash', volume: -15, reverb: 0.3 },
    riser: { instrument: 'riser', volume: -12, reverb: 0.3 }
  };
}

const beatOf = bar => bar * BEATS_PER_BAR;

function addDrums(builder, sections) {
  for (const section of sections) {
    const start = beatOf(section.startBar);
    const bars = section.bars;
    if (section.name !== 'break') {
      builder.pattern('kick', start, 'X...X...X...X...', { bars });
    }
    builder.pattern('closedHat', start, 'g.o.g.o.g.o.g.og', { bars });
    if (section.name === 'intro') {
      continue;
    }
    builder.pattern('openHat', start, '..x...x...x...x.', { bars });
    builder.pattern('shaker', start, 'gogxgogxgogxgogx', { bars });
    if (section.name !== 'break') {
      builder.pattern('clap', start, '....x.......x...', { bars });
      builder.pattern('rim', start, '.......x..x.....', { bars });
      builder.note('crash', start, 49, 4, 0.7);
    }
  }
}

function addBass(builder, sections, timeline, pattern) {
  for (const section of sectionsNamed(sections, 'intro', 'verse', 'drop', 'verse2', 'outro')) {
    const startBar = section.name === 'intro' ? section.startBar + INTRO_BASS_BAR : section.startBar;
    const endBar = section.name === 'outro' ? section.startBar + 8 : section.endBar;
    for (let bar = startBar; bar < endBar; bar++) {
      const root = rootInRange(chordAt(timeline, beatOf(bar)), BASS_LOW);
      for (const [step, interval, duration] of pattern) {
        builder.note(
          'bass',
          beatOf(bar) + step * STEP_BEATS,
          root + interval,
          duration * 0.9,
          step % 4 === 0 ? 0.9 : 0.75
        );
      }
    }
  }
}

function addChords(builder, sections, timeline, rhythm) {
  const voiced = voiceTimeline(timeline, { low: 55, high: 74, voices: 4 });
  const hits = parsePattern(rhythm);
  for (const section of sectionsNamed(sections, 'verse', 'drop', 'verse2')) {
    for (const entry of voiced.filter(
      item => item.beat >= beatOf(section.startBar) && item.beat < beatOf(section.endBar)
    )) {
      for (const hit of hits) {
        builder.chord('chords', entry.beat + hit.step * STEP_BEATS, entry.notes, 0.4, 0.75 * hit.velocity + 0.1);
      }
    }
  }
  // Pads and piano carry the break, where the drums drop out.
  for (const section of sectionsNamed(sections, 'break', 'drop')) {
    for (const entry of voiced.filter(
      item => item.beat >= beatOf(section.startBar) && item.beat < beatOf(section.endBar)
    )) {
      builder.chord('pad', entry.beat, entry.notes, entry.duration, 0.6);
      if (section.name === 'break') {
        builder.chord('piano', entry.beat, entry.notes, entry.duration * 0.95, 0.55, { strum: 0.02 });
        builder.note('piano', entry.beat, rootInRange(entry.chord, BASS_LOW), entry.duration * 0.95, 0.5);
      }
    }
  }
}

function addHooks(builder, sections, hook, variedHook) {
  const [breakSection, drop, verse2] = sectionsNamed(sections, 'break', 'drop', 'verse2');
  // In the break the hook sits behind a closed filter that opens as the drop approaches.
  addNotes(builder, 'hook', moveMelody(hook, { beats: beatOf(breakSection.startBar + 8), velocityScale: 0.8 }));
  builder.automate('hook', beatOf(breakSection.startBar + 8), 'cutoff', 500);
  builder.automate('hook', beatOf(breakSection.startBar + 8), 'cutoff', 12000, beatOf(8));
  builder.note('riser', beatOf(breakSection.startBar + 8), 60, beatOf(8), 0.7);
  builder.automate('hook', beatOf(drop.startBar), 'cutoff', 20000);
  for (let bar = drop.startBar; bar < drop.endBar; bar += HOOK_BARS) {
    const melody = (bar - drop.startBar) % (HOOK_BARS * 2) === 0 ? hook : variedHook;
    addNotes(builder, 'hook', moveMelody(melody, { beats: beatOf(bar) }));
  }
  addNotes(
    builder,
    'hook',
    moveMelody(notesBetween(variedHook, 0, beatOf(HOOK_BARS)), {
      beats: beatOf(verse2.startBar + 8),
      velocityScale: 0.85
    })
  );
}
