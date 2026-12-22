/*
 * Breakbeat / big beat in the style of late-90s action and racing soundtracks:
 *   intro (filtered break) → verse (reese bass, riff) → break (pads, riser) → drop (lead hook, stabs) → verse 2 → outro
 * 128–135 bpm, minor, a syncopated funk break with ghost snares, a growling reese bass, a two-bar synth
 * riff that mutates every eight bars, and an 8-bar hook. PS1 colouring by default.
 */

import { PROGRESSIONS, voiceTimeline, chordAt } from '../compose/harmony.js';
import { generateMelody, ornamentMelody, moveMelody } from '../compose/melody.js';
import { scaleIndexToMidi } from '../core/theory.js';
import { BREAKBEATS, addBreakbeat } from '../compose/breakbeats.js';
import {
  startGenreSong,
  rootInRange,
  addNotes,
  chordsIn,
  addSnareRoll,
  introBassPart
} from '../compose/arrangement.js';

const BARS_PER_CHORD = 2;
const HOOK_BARS = 8;
const STEP_BEATS = 0.25;
const BASS_LOW = 31;
const RIFF_STEPS = 32;
const RIFF_MUTATION_BARS = 8;
/** Scale steps above the chord root a riff draws on: root-heavy, with fifths, sevenths and octaves. */
const RIFF_DEGREES = [0, 0, 7, 4, 6, 2, 9];
const BASS_RHYTHM = [
  [0, 1.5],
  [1.75, 0.5],
  [2.5, 1],
  [3.5, 0.5]
];
const DRUM_CHANNELS = { kick: 'kick', snare: 'snare', hat: 'closedHat' };

const FORM = [
  { name: 'intro', bars: 16 },
  { name: 'verse', bars: 32 },
  { name: 'break', bars: 16 },
  { name: 'drop', bars: 32 },
  { name: 'verse2', bars: 16 },
  { name: 'outro', bars: 16 }
];

const CHANNELS = {
  kick: { instrument: 'breakKick', volume: -3, highpass: 30 },
  snare: { instrument: 'breakSnare', volume: -5, reverb: 0.15 },
  closedHat: { instrument: 'closedHat', volume: -14, pan: 0.2 },
  openHat: { instrument: 'openHat', volume: -13, pan: -0.15 },
  ride: { instrument: 'ride', volume: -18, pan: 0.3, minIntensity: 0.6 },
  rim: { instrument: 'rim', volume: -15, pan: -0.3, delay: 0.2, minIntensity: 0.4 },
  bass: { instrument: 'reeseBass', volume: -6, highpass: 30 },
  riff: { instrument: 'arpSynth', volume: -11, delay: 0.25, reverb: 0.15, highpass: 200, minIntensity: 0.3 },
  stab: { instrument: 'stab', volume: -12, delay: 0.3, reverb: 0.3, highpass: 250 },
  lead: { instrument: 'supersawLead', volume: -9, delay: 0.2, reverb: 0.3, highpass: 200, minIntensity: 0.5 },
  pad: { instrument: 'warmPad', volume: -13, reverb: 0.6, highpass: 150 },
  crash: { instrument: 'crash', volume: -13, reverb: 0.3 },
  riser: { instrument: 'riser', volume: -11, reverb: 0.3 },
  impact: { instrument: 'impact', volume: -7, reverb: 0.4 }
};

export function generateBreakbeat(options = {}) {
  const { random, key, sections, timeline, builder, beatOf, section, finish } = startGenreSong(options, {
    genre: 'breakbeat',
    title: 'Breakbeat',
    keys: ['E', 'A', 'D', 'G', 'F', 'C'],
    mode: ['minor', 'dorian', 'phrygian'],
    tempos: [128, 132, 135],
    form: FORM,
    progressions: PROGRESSIONS.breakbeat,
    barsPerChord: BARS_PER_CHORD,
    channels: CHANNELS,
    reverb: 'plate',
    delay: { beats: 0.75, feedback: 0.4 },
    era: 'ps1'
  });
  const breakbeat = random.pick([BREAKBEATS.bigBeat, BREAKBEATS.nuSkool, BREAKBEATS.funky]);
  const voiced = voiceTimeline(timeline, { low: 52, high: 72, voices: 4 });
  const hook = generateMelody(random.fork('hook'), {
    key,
    timeline,
    startBeat: 0,
    bars: HOOK_BARS,
    style: 'trance',
    range: { low: 64, high: 84 },
    velocity: 0.85
  });
  const variedHook = ornamentMelody(random.fork('variation'), hook, { key, timeline });
  let riff = createRiff(random.fork('riff'));

  for (const part of sections) {
    const start = beatOf(part.startBar);
    if (part.name !== 'break') {
      addBreakbeat(builder, breakbeat, DRUM_CHANNELS, part.startBar, part.bars);
    }
    if (part.name === 'intro') {
      addBass(builder, timeline, introBassPart(part), beatOf);
    }
    if (part.name === 'drop' || part.name.startsWith('verse')) {
      builder.pattern('openHat', start, '..x.......x.....', { bars: part.bars });
      builder.pattern('rim', start, 'x..x..x..x..x...', { bars: part.bars });
      addBass(builder, timeline, part, beatOf);
      for (let bar = part.startBar; bar < part.endBar; bar += 2) {
        if ((bar - part.startBar) % RIFF_MUTATION_BARS === 0 && bar !== part.startBar) {
          riff = mutateRiff(random, riff);
        }
        addRiff(builder, riff, beatOf(bar), timeline, key);
      }
      builder.note('crash', start, 49, 4, 0.8);
    }
    if (part.name === 'drop') {
      builder.pattern('ride', start, 'x.o.x.o.x.o.x.o.', { bars: part.bars });
      for (const entry of chordsIn(voiced, part)) {
        builder.chord('stab', entry.beat, entry.notes, 0.4, 0.8);
        builder.chord('stab', entry.beat + 1.5, entry.notes, 0.3, 0.6);
      }
    }
    if (part.name === 'break') {
      for (const entry of chordsIn(voiced, part)) {
        builder.chord('pad', entry.beat, entry.notes, entry.duration, 0.7);
      }
    }
  }
  addArrangementMoves(builder, { hook, variedHook, section, beatOf });
  return finish('verse');
}

function createRiff(random) {
  return Array.from({ length: RIFF_STEPS }, (_, step) => createRiffStep(random, step));
}

function createRiffStep(random, step) {
  return {
    plays: random.chance(step % 4 === 0 ? 0.85 : 0.45),
    degree: random.pick(RIFF_DEGREES),
    accent: random.chance(0.3)
  };
}

function mutateRiff(random, riff) {
  const mutated = riff.map(step => ({ ...step }));
  for (let change = 0; change < 3; change++) {
    const step = random.int(0, mutated.length - 1);
    mutated[step] = createRiffStep(random, step);
  }
  return mutated;
}

function addRiff(builder, riff, startBeat, timeline, key) {
  riff.forEach((step, index) => {
    if (step.plays) {
      const beat = startBeat + index * STEP_BEATS;
      const chord = chordAt(timeline, beat);
      builder.note(
        'riff',
        beat,
        scaleIndexToMidi(key, chord.degree + step.degree - 7),
        STEP_BEATS * 0.7,
        step.accent ? 0.9 : 0.6
      );
    }
  });
}

function addBass(builder, timeline, part, beatOf) {
  for (let bar = part.startBar; bar < part.endBar; bar++) {
    const root = rootInRange(chordAt(timeline, beatOf(bar)), BASS_LOW);
    for (const [offset, length] of BASS_RHYTHM) {
      builder.note('bass', beatOf(bar) + offset, root, length * 0.95, offset === 0 ? 0.9 : 0.75);
    }
  }
}

function addArrangementMoves(builder, { hook, variedHook, section, beatOf }) {
  const [intro, breakSection, drop] = [section('intro'), section('break'), section('drop')];
  // The intro's break comes in through a low-pass filter that opens over 16 bars.
  for (const channel of Object.values(DRUM_CHANNELS)) {
    builder.automate(channel, beatOf(intro.startBar), 'cutoff', 700);
    builder.automate(channel, beatOf(intro.startBar), 'cutoff', 18000, beatOf(intro.bars));
  }
  addNotes(builder, 'lead', moveMelody(hook, { beats: beatOf(breakSection.startBar + 8), velocityScale: 0.8 }));
  builder.automate('lead', beatOf(breakSection.startBar + 8), 'cutoff', 500);
  builder.automate('lead', beatOf(breakSection.startBar + 8), 'cutoff', 14000, beatOf(8));
  addSnareRoll(builder, 'snare', beatOf(breakSection.startBar + 12), 4);
  builder.note('riser', beatOf(breakSection.startBar + 8), 60, beatOf(8), 0.8);
  builder.note('impact', beatOf(drop.startBar), 36, 4, 0.9);
  builder.automate('lead', beatOf(drop.startBar), 'cutoff', 20000);
  for (let bar = drop.startBar; bar < drop.endBar; bar += HOOK_BARS) {
    addNotes(builder, 'lead', moveMelody((bar - drop.startBar) % 16 === 0 ? hook : variedHook, { beats: beatOf(bar) }));
  }
}
