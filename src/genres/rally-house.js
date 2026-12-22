/*
 * Rally house: the driving house of late-90s PlayStation rally games, where a four-on-the-floor kick
 * pushes a breakbeat snare layer, organ stabs, a muted funk guitar and brass hits.
 *   intro → drive → break → push (hook) → breakdown (pads, riser) → final (hook, low double) → outro
 * 126–130 bpm, mostly minor. The sound follows the darker balance of the trance and techno generators:
 * cymbals and percussion are low-passed and sparse, and the lead is a filtered supersaw in a middle
 * register, so the energy comes from the groove rather than from treble. PS1 colouring by default.
 */

import { PROGRESSIONS, voiceTimeline, chordAt } from '../compose/harmony.js';
import { generateMelody, ornamentMelody, moveMelody } from '../compose/melody.js';
import { BREAKBEATS, addBreakbeat } from '../compose/breakbeats.js';
import { parsePattern } from '../music/notation.js';
import {
  startGenreSong,
  rootInRange,
  addNotes,
  chordsIn,
  addSnareRoll,
  introBassPart
} from '../compose/arrangement.js';

const BARS_PER_CHORD = 1;
const HOOK_BARS = 8;
const STEP_BEATS = 0.25;
const BASS_LOW = 36;
const ORGAN_RHYTHMS = ['..x..x....x..x..', 'x..x..x...x.....', '..x...x...x...x.'];
/** Funk guitar: muted 16th "chicken scratch" with the accents on the off-beats. */
const GUITAR_RHYTHM = 'g.xg.gx.g.xg.gxg';
/** [16th step, semitones above the root, length in beats]: rooted and rolling, one octave pop per bar. */
const BASS_PATTERN = [
  [0, 0, 0.5],
  [3, 0, 0.25],
  [6, 0, 0.25],
  [8, 0, 0.5],
  [10, 12, 0.25],
  [11, 0, 0.25],
  [14, 7, 0.25]
];
const LEAD_RANGE = { low: 60, high: 79 };
/** The lead's fully open filter: bright enough to cut through, dark enough to stay out of the cymbals. */
const LEAD_CUTOFF = 6000;

const FORM = [
  { name: 'intro', bars: 8 },
  { name: 'drive', bars: 32 },
  { name: 'break', bars: 8 },
  { name: 'push', bars: 32 },
  { name: 'breakdown', bars: 16 },
  { name: 'final', bars: 32 },
  { name: 'outro', bars: 8 }
];

const CHANNELS = {
  kick: { instrument: 'kick', volume: -3, sidechainSource: true, highpass: 30, straight: true },
  breakKick: { instrument: 'breakKick', volume: -14, highpass: 60 },
  snare: { instrument: 'breakSnare', volume: -12, reverb: 0.15, lowpass: 4500 },
  clap: { instrument: 'clap', volume: -12, reverb: 0.2, lowpass: 6000 },
  closedHat: { instrument: 'closedHat', volume: -18, pan: 0.2, lowpass: 9000 },
  openHat: { instrument: 'openHat', volume: -15, pan: -0.15, lowpass: 9000 },
  conga: { instrument: 'conga', volume: -15, pan: -0.35, minIntensity: 0.4 },
  bass: { instrument: 'houseBass', volume: -6, sidechain: 0.45, highpass: 35 },
  organ: {
    instrument: 'organ',
    volume: -13,
    sidechain: 0.35,
    highpass: 160,
    lowpass: 4500,
    reverb: 0.15,
    inserts: [{ type: 'chorus', mix: 0.35 }]
  },
  guitar: { instrument: 'funkGuitar', volume: -15, pan: 0.3, delay: 0.1, lowpass: 3500, minIntensity: 0.4 },
  brass: { instrument: 'brass', volume: -12, reverb: 0.25, highpass: 150, lowpass: 5000 },
  lead: {
    instrument: 'supersawLead',
    volume: -9,
    delay: 0.25,
    reverb: 0.3,
    sidechain: 0.3,
    highpass: 200,
    lowpass: LEAD_CUTOFF,
    minIntensity: 0.5
  },
  leadLow: {
    instrument: 'supersawLead',
    volume: -16,
    reverb: 0.3,
    sidechain: 0.3,
    highpass: 150,
    lowpass: 3000,
    minIntensity: 0.7
  },
  pad: { instrument: 'supersawPad', volume: -14, reverb: 0.5, sidechain: 0.5, highpass: 180 },
  crash: { instrument: 'crash', volume: -17, reverb: 0.3, lowpass: 10000 },
  riser: { instrument: 'riser', volume: -11, reverb: 0.3 }
};

export function generateRallyHouse(options = {}) {
  const { random, key, sections, timeline, builder, beatOf, section, finish } = startGenreSong(options, {
    genre: 'rallyHouse',
    title: 'Rally house',
    keys: ['A', 'G', 'E', 'D', 'C', 'F'],
    mode: ['minor', 'minor', 'dorian'],
    tempos: [126, 128, 130],
    form: FORM,
    progressions: PROGRESSIONS.rallyHouse,
    barsPerChord: BARS_PER_CHORD,
    channels: CHANNELS,
    reverb: 'room',
    delay: { beats: 0.75, feedback: 0.3 },
    era: 'ps1'
  });
  const voiced = voiceTimeline(timeline, { low: 55, high: 74, voices: 4 });
  const hook = generateMelody(random.fork('hook'), {
    key,
    timeline,
    startBeat: 0,
    bars: HOOK_BARS,
    style: 'trance',
    range: LEAD_RANGE,
    velocity: 0.85
  });
  const variedHook = ornamentMelody(random.fork('variation'), hook, { key, timeline, amount: 0.5 });
  const organRhythm = parsePattern(random.pick(ORGAN_RHYTHMS));
  const guitarRhythm = parsePattern(GUITAR_RHYTHM);
  const breakbeat = random.pick([BREAKBEATS.funky, BREAKBEATS.bigBeat]);

  for (const part of sections) {
    const start = beatOf(part.startBar);
    const full = ['drive', 'push', 'final'].includes(part.name);
    if (part.name !== 'breakdown') {
      builder.pattern('kick', start, 'X...X...X...X...', { bars: part.bars });
      builder.pattern('closedHat', start, 'gox.gox.gox.goxo', { bars: part.bars });
    }
    if (full || part.name === 'break') {
      // The break layer under the straight kick gives the rally swagger.
      addBreakbeat(builder, breakbeat, { kick: 'breakKick', snare: 'snare' }, part.startBar, part.bars);
      builder.pattern('openHat', start, '..x...x...x...x.', { bars: part.bars });
    }
    if (part.name === 'intro') {
      addBass(builder, timeline, introBassPart(part), beatOf);
    }
    if (full) {
      builder.pattern('clap', start, '....x.......x...', { bars: part.bars });
      builder.pattern('conga', start, 'x..o..x...o.x...', { bars: part.bars, note: 60 });
      addBass(builder, timeline, part, beatOf);
      for (const entry of chordsIn(voiced, part)) {
        organRhythm.forEach(hit =>
          builder.chord('organ', entry.beat + hit.step * STEP_BEATS, entry.notes, 0.3, 0.7 * hit.velocity + 0.15)
        );
        guitarRhythm.forEach(hit =>
          builder.chord('guitar', entry.beat + hit.step * STEP_BEATS, entry.notes.slice(-2), 0.12, 0.8 * hit.velocity)
        );
      }
      // Brass hits on the first beat of every 8-bar phrase, with a pickup before it; one crash per section.
      for (let bar = part.startBar; bar < part.endBar; bar += 8) {
        const entry = voiced.find(item => item.beat === beatOf(bar));
        builder.chord('brass', beatOf(bar) - 0.5, entry.notes, 0.25, 0.6);
        builder.chord('brass', beatOf(bar), entry.notes, 0.75, 0.8);
      }
      builder.note('crash', start, 49, 4, 0.7);
    }
    if (part.name === 'breakdown' || part.name === 'break') {
      for (const entry of chordsIn(voiced, part)) {
        builder.chord('pad', entry.beat, entry.notes, entry.duration, 0.7);
      }
    }
  }
  addHooks(builder, { hook, variedHook, section, beatOf });
  return finish('drive');
}

function addBass(builder, timeline, part, beatOf) {
  for (let bar = part.startBar; bar < part.endBar; bar++) {
    const root = rootInRange(chordAt(timeline, beatOf(bar)), BASS_LOW);
    for (const [step, interval, length] of BASS_PATTERN) {
      builder.note('bass', beatOf(bar) + step * STEP_BEATS, root + interval, length * 0.9, step % 4 === 0 ? 0.9 : 0.72);
    }
  }
}

function addHooks(builder, { hook, variedHook, section, beatOf }) {
  const [push, breakdown, final] = [section('push'), section('breakdown'), section('final')];
  for (let bar = push.startBar; bar < push.endBar; bar += HOOK_BARS) {
    addNotes(builder, 'lead', moveMelody((bar - push.startBar) % 16 === 0 ? hook : variedHook, { beats: beatOf(bar) }));
  }
  // The breakdown teases the hook behind a closing filter, with a snare roll and riser into the final.
  addNotes(builder, 'lead', moveMelody(hook, { beats: beatOf(breakdown.startBar + 8), velocityScale: 0.8 }));
  builder.automate('lead', beatOf(breakdown.startBar + 8), 'cutoff', 600);
  builder.automate('lead', beatOf(breakdown.startBar + 8), 'cutoff', LEAD_CUTOFF, beatOf(8));
  addSnareRoll(builder, 'snare', beatOf(breakdown.startBar + 8), 8);
  builder.note('riser', beatOf(breakdown.startBar + 8), 60, beatOf(8), 0.8);
  builder.automate('lead', beatOf(final.startBar), 'cutoff', LEAD_CUTOFF);
  for (let bar = final.startBar; bar < final.endBar; bar += HOOK_BARS) {
    const melody = (bar - final.startBar) % 16 === 0 ? variedHook : hook;
    addNotes(builder, 'lead', moveMelody(melody, { beats: beatOf(bar) }));
    addNotes(builder, 'leadLow', moveMelody(melody, { beats: beatOf(bar), octaves: -1, velocityScale: 0.8 }));
  }
}
