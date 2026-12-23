/*
 * Uplifting trance at about 138 bpm in 16- and 32-bar blocks:
 *   intro → groove → breakdown → climax → groove 2 → outro
 * A clean kick, an open hat halfway to the next one and a bass that only plays between the kicks. Over them runs an
 * arpeggio in 16ths whose filter opens slowly, and chords chopped by a gate. One melody holds the song together: the
 * breakdown introduces it without drums, and the climax plays it on wide, clean saws with everything else.
 */

import { PROGRESSIONS, chordAt, notesAt, voiceTimeline } from '../compose/harmony.js';
import { addAnthem, addAnthemBreakdown } from '../compose/anthem.js';
import { ROLLS, addBuildUp, createBuildUps } from '../compose/build-ups.js';
import { addEffectMoves } from '../compose/effect-moves.js';
import { HOOK_MOODS, createHook } from '../compose/lead.js';
import { INSTRUMENT_PRESETS } from '../instruments/presets.js';
import { parsePattern } from '../music/notation.js';
import { rootInRange, sectionsNamed, startGenreSong } from '../compose/arrangement.js';

const BEATS_PER_BAR = 4;
const STEPS_PER_BAR = 16;
const STEP_BEATS = 0.25;
const BARS_PER_CHORD = 2;
const SEMITONES_PER_OCTAVE = 12;

const FORM = [
  { name: 'intro', bars: 16 },
  { name: 'groove', bars: 32 },
  { name: 'breakdown', bars: 32 },
  { name: 'climax', bars: 32 },
  { name: 'groove 2', bars: 16 },
  { name: 'outro', bars: 16 }
];
/** About a minute, for the demo. The rounds of an endless song take these in turn. */
const SHORT_FORMS = [
  [
    { name: 'groove', bars: 8 },
    { name: 'breakdown', bars: 8 },
    { name: 'climax', bars: 16 }
  ],
  [
    { name: 'breakdown', bars: 8 },
    { name: 'climax', bars: 16 },
    { name: 'groove', bars: 8 }
  ],
  [
    { name: 'groove', bars: 16 },
    { name: 'breakdown', bars: 8 },
    { name: 'climax', bars: 16 }
  ]
];
const GROOVES = ['groove', 'groove 2'];

/** The round draws one of each of these. */
const KICK_CHANNELS = ['kick', 'softKick'];
const BASS_CHANNELS = ['bass', 'hollowBass'];
const ARP_CHANNELS = ['arp', 'pluckArp'];
const LEAD_CHANNELS = ['sawLead', 'airyLead'];
const BREAKDOWN_CHANNELS = ['keys', 'pluck'];

/** One bar of the bass, always clear of the kick: on the off-beat, galloping and rolling. X is an octave up. */
const BASS_RHYTHMS = ['..x...x...x...x.', '..xx..xx..xx..xx', '.xxx.xxx.xxx.xxx', '.xxX.xxX.xxX.xxX'];
/** E2: the basses add their own octave below. */
const BASS_LOW = 40;
const BASS_SHARE = 0.85;

/** The order of the arpeggio's notes: 0-2 are the chord from the bottom up, and 3 is the lowest one an octave higher. */
const ARP_WALKS = [
  [0, 1, 2, 3],
  [3, 2, 1, 0],
  [0, 2, 1, 3],
  [0, 1, 2, 3, 2, 1]
];
/** 16ths with an accent that goes its own way over the beat. */
const ARP_RHYTHMS = ['XxxXxxXxxXxxXxXx', 'XxXxXxXxXxXxXxXx', 'XxxXxxXxXxxXxxXx'];
const ARP_SHARE = 0.7;
const ARP_RATE = 4;
/** The low-pass of the arpeggio over a section, in Hz: [start, end]. */
const ARP_CUTOFFS = {
  intro: [300, 900],
  groove: [700, 6000],
  climax: [6000, 9000],
  'groove 2': [7000, 1500],
  outro: [1200, 400]
};
/** It stays behind the melody in the climax. */
const CLIMAX_ARP_LEVEL = 0.6;

/** The trance gate: a held chord that is only let through on these steps. */
const GATE_RHYTHMS = ['x.xx.xx.x.xx.xx.', 'xx.xx.xx.xx.x.x.', 'x..x..x.x..x..x.'];
const GATE_SHARE = 0.8;

const EFFECT_MOVES = {
  arp: { delay: 0.6, phaser: 0.6 },
  pluckArp: { delay: 0.6, phaser: 0.6 },
  gatedChords: { phaser: 0.6, longReverb: 0.4 },
  keys: { delay: 0.6, longReverb: 0.5 },
  pluck: { delay: 0.7, longReverb: 0.5 }
};
const EFFECT_MOVE_CHANCE = 0.35;
const ROLL_BARS = 4;
const LONGEST_RISER_BARS = 8;
const BUILD_UPS = [
  { drum: 'snare', roll: ROLLS.rising, riser: 'riser' },
  { drum: 'snare', roll: ROLLS.halting, riser: 'reverseCymbal' },
  { drum: 'clap', roll: ROLLS.rising, riser: 'riser' },
  { drum: null, riser: 'riser' },
  { drum: null, riser: 'pulseRiser' }
];

/** Clean and round: in trance the kick keeps the time and leaves the attention to the melody. */
const TRANCE_KICK = { ...INSTRUMENT_PRESETS.punchKick, endFrequency: 50, decay: 0.26, click: 0.5, drive: 1.6 };
/** The octave below comes from the synth, so that every note has weight without another channel. */
const HOLLOW_BASS = {
  ...INSTRUMENT_PRESETS.rollingBass,
  oscillators: [
    { wave: 'square', gain: 0.8 },
    { wave: 'sine', octave: -1, gain: 0.7 }
  ]
};
/** Clean and wide, with a long release: the sound that a melody floats on. */
const SAW_LEAD = {
  ...INSTRUMENT_PRESETS.supersawLead,
  amp: { attack: 0.01, decay: 0.3, sustain: 0.85, release: 0.3 },
  vibrato: null
};
const AIRY_LEAD = {
  ...SAW_LEAD,
  oscillators: [
    { wave: 'sawtooth', unison: 7, spread: 30, width: 1 },
    { wave: 'triangle', octave: -1, gain: 0.5 }
  ],
  filter: { ...SAW_LEAD.filter, frequency: 2600 }
};
/** The chords under the melody. Four notes sound at a time, so three saws in each are wide enough and light to play. */
const CHORD_SAWS = {
  ...INSTRUMENT_PRESETS.supersawPad,
  oscillators: [{ wave: 'sawtooth', unison: 3, spread: 24, width: 1 }],
  filter: { frequency: 1800, q: 0.6, envelope: 0.5, decay: 0.4, sustain: 0.6, keyTrack: 0.3 },
  amp: { attack: 0.01, decay: 0.3, sustain: 0.85, release: 0.2 }
};
/** The same saws opening and closing at once, so that the gate is heard. */
const GATED_SAWS = {
  ...CHORD_SAWS,
  filter: { frequency: 2000, q: 0.6, envelope: 0.4, decay: 0.2, sustain: 0.7, keyTrack: 0.3 },
  amp: { attack: 0.004, decay: 0.1, sustain: 0.9, release: 0.04 }
};

const PHASER = { type: 'phaser', rate: 0.25, stages: 4, frequency: 1200, depth: 900, mix: 0 };
const KICK_CHANNEL = { sidechainSource: true, highpass: 30 };
const BASS_CHANNEL = { sidechain: 0.6, highpass: 32 };
/** Everything above the bass pumps with the kick. */
const ARP_CHANNEL = { delay: 0.35, reverb: 0.25, sidechain: 0.5, highpass: 250, inserts: [PHASER] };
const LEAD_CHANNEL = { delay: 0.35, reverb: 0.4, sidechain: 0.45, highpass: 220 };
const BREAKDOWN_CHANNEL = { delay: 0.4, reverb: 0.45, highpass: 150 };

const CHANNELS = {
  kick: { instrument: TRANCE_KICK, volume: -6, ...KICK_CHANNEL },
  softKick: { instrument: 'deepKick', volume: -9, ...KICK_CHANNEL },
  bass: { instrument: 'rollingBass', volume: -5, ...BASS_CHANNEL },
  hollowBass: { instrument: HOLLOW_BASS, volume: -7, ...BASS_CHANNEL },
  clap: { instrument: 'clap', volume: -4, reverb: 0.25 },
  openHat: { instrument: 'openHat', volume: 0, pan: -0.1 },
  closedHat: { instrument: 'closedHat', volume: -6, pan: 0.15, minIntensity: 0.3 },
  shaker: { instrument: 'shaker', volume: -13, pan: -0.3, minIntensity: 0.3 },
  ride: { instrument: 'ride', volume: -8, pan: 0.2, minIntensity: 0.5 },
  snare: { instrument: 'breakSnare', volume: -8, reverb: 0.3 },
  crash: { instrument: 'crash', volume: -7, reverb: 0.3, sidechain: 0.4 },
  arp: { instrument: 'arpSynth', volume: -9, pan: -0.1, ...ARP_CHANNEL },
  pluckArp: { instrument: 'pluck', volume: -8, pan: 0.1, ...ARP_CHANNEL },
  gatedChords: {
    instrument: GATED_SAWS,
    volume: -5,
    reverb: 0.3,
    sidechain: 0.6,
    highpass: 220,
    minIntensity: 0.4,
    inserts: [PHASER]
  },
  chords: { instrument: CHORD_SAWS, volume: -6, reverb: 0.4, sidechain: 0.7, highpass: 200 },
  sawLead: { instrument: SAW_LEAD, volume: 0, ...LEAD_CHANNEL },
  airyLead: { instrument: AIRY_LEAD, volume: -1, ...LEAD_CHANNEL },
  pad: { instrument: 'warmPad', volume: -6, reverb: 0.6, highpass: 150, inserts: [{ type: 'chorus', mix: 0.4 }] },
  keys: { instrument: 'electricPiano', volume: -6, ...BREAKDOWN_CHANNEL },
  pluck: { instrument: 'pluck', volume: -3, ...BREAKDOWN_CHANNEL },
  riser: { instrument: 'riser', volume: -4, reverb: 0.3 },
  pulseRiser: { instrument: 'pulseRiser', volume: -3, reverb: 0.3 },
  reverseCymbal: { instrument: 'reverseCymbal', volume: -7, reverb: 0.3 },
  impact: { instrument: 'impact', volume: -8, reverb: 0.4 }
};

/** Takes the common options, form: 'short' for a one-minute version, and round, as the other genres do. */
export function generateTrance(options = {}) {
  const round = options.round ?? 0;
  const isShort = options.form === 'short';
  const { random, sections, totalBars, timeline, builder, finish } = startGenreSong(options, {
    genre: 'trance',
    title: 'Trance',
    keys: ['F#', 'A', 'G', 'E', 'F', 'D'],
    mode: 'minor',
    tempos: [136, 138, 138, 140],
    form: isShort ? SHORT_FORMS[round % SHORT_FORMS.length] : FORM,
    progressions: PROGRESSIONS.trance,
    round,
    barsPerChord: BARS_PER_CHORD,
    channels: CHANNELS,
    reverb: 'hall',
    longReverb: 'cavern',
    delay: { beats: 0.75, feedback: 0.45 }
  });
  const roundRandom = part => random.fork(round === 0 ? part : `${part} round ${round}`);
  const pickSound = channels => roundRandom(`sound of ${channels[0]}`).pick(channels);
  const hook = createHook(roundRandom('hook'), { mood: HOOK_MOODS.anthem, isLegato: true });
  const leadChannel = pickSound(LEAD_CHANNELS);
  const softChannel = pickSound(BREAKDOWN_CHANNELS);

  const partsWithBeat = sections.filter(({ name }) => name !== 'breakdown');
  addDrums(builder, partsWithBeat, pickSound(KICK_CHANNELS));
  addBass(builder, partsWithBeat, timeline, {
    channel: pickSound(BASS_CHANNELS),
    rhythm: roundRandom('bass').pick(BASS_RHYTHMS)
  });
  addArpeggio(builder, partsWithBeat, timeline, { channel: pickSound(ARP_CHANNELS), random: roundRandom('arpeggio') });
  addGatedChords(builder, sectionsNamed(sections, ...GROOVES), timeline, roundRandom('gate').pick(GATE_RHYTHMS));
  for (const section of sectionsNamed(sections, 'breakdown')) {
    addAnthemBreakdown(builder, section, timeline, { hook, padChannel: 'pad', softChannel, leadChannel });
  }
  for (const section of sectionsNamed(sections, 'climax')) {
    addAnthem(builder, section, timeline, { hook, leadChannel, chordChannel: 'chords' });
  }
  addEffectMoves(builder, {
    moves: EFFECT_MOVES,
    totalBars,
    random: roundRandom('effects'),
    chance: EFFECT_MOVE_CHANCE
  });
  addTransitions(builder, sections, createBuildUps(roundRandom('build-ups'), BUILD_UPS));
  return finish(isShort ? undefined : 'groove');
}

const beatOf = bar => bar * BEATS_PER_BAR;

/** The intro and the outro are for mixing and leave out the clap; only the climax has the ride. */
function addDrums(builder, sections, kickChannel) {
  for (const { name, startBar, bars } of sections) {
    const start = beatOf(startBar);
    builder.pattern(kickChannel, start, 'X...X...X...X...', { bars });
    builder.pattern('openHat', start, '..x...x...x...x.', { bars });
    builder.pattern('shaker', start, 'gogogogogogogogo', { bars });
    if (name !== 'intro' && name !== 'outro') {
      builder.pattern('clap', start, '....x.......x...', { bars });
      builder.pattern('closedHat', start, 'g..og..og..og..o', { bars });
    }
    if (name === 'climax') {
      builder.pattern('ride', start, 'x...x...x...x...', { bars });
    }
  }
}

/** The root of every chord between the kicks, one bar after another in the same rhythm. */
function addBass(builder, sections, timeline, { channel, rhythm }) {
  const hits = [...rhythm].flatMap((symbol, step) => (symbol === '.' ? [] : [{ step, isHigh: symbol === 'X' }]));
  for (const { startBar, endBar } of sections) {
    for (let bar = startBar; bar < endBar; bar++) {
      for (const { step, isHigh } of hits) {
        const beat = beatOf(bar) + step * STEP_BEATS;
        const midi = rootInRange(chordAt(timeline, beat), BASS_LOW) + (isHigh ? SEMITONES_PER_OCTAVE : 0);
        builder.note(channel, beat, midi, STEP_BEATS * BASS_SHARE, 0.9);
      }
    }
  }
}

function addArpeggio(builder, sections, timeline, { channel, random }) {
  const walk = random.pick(ARP_WALKS);
  const accents = parsePattern(random.pick(ARP_RHYTHMS));
  const voiced = voiceTimeline(timeline, { low: 57, high: 74, voices: 3 });
  for (const { name, startBar, endBar } of sections) {
    const start = beatOf(startBar);
    const level = name === 'climax' ? CLIMAX_ARP_LEVEL : 1;
    for (let bar = startBar; bar < endBar; bar++) {
      for (const { step, velocity } of accents) {
        const beat = beatOf(bar) + step * STEP_BEATS;
        const [low, middle, high] = notesAt(voiced, beat);
        const notes = [low, middle, high, low + SEMITONES_PER_OCTAVE];
        const position = (bar - startBar) * STEPS_PER_BAR + step;
        const midi = notes[walk[position % walk.length]];
        builder.note(channel, beat, midi, STEP_BEATS * ARP_SHARE, velocity * level, { arpRate: ARP_RATE });
      }
    }
    const [from, to] = ARP_CUTOFFS[name];
    builder.automate(channel, start, 'cutoff', from);
    // The jump to the first cutoff takes a moment, and the sweep starts after it.
    builder.automate(channel, start + STEP_BEATS, 'cutoff', to, beatOf(endBar) - start - STEP_BEATS);
  }
}

function addGatedChords(builder, sections, timeline, rhythm) {
  const voiced = voiceTimeline(timeline, { low: 52, high: 71, voices: 4 });
  const steps = parsePattern(rhythm);
  for (const { startBar, endBar } of sections) {
    for (let bar = startBar; bar < endBar; bar++) {
      for (const { step, velocity } of steps) {
        const beat = beatOf(bar) + step * STEP_BEATS;
        builder.chord('gatedChords', beat, notesAt(voiced, beat), STEP_BEATS * GATE_SHARE, velocity);
      }
    }
  }
}

function addTransitions(builder, sections, nextBuildUp) {
  for (const section of sectionsNamed(sections, 'breakdown')) {
    addBuildUp(builder, nextBuildUp(), beatOf(section.endBar), {
      rollBeats: beatOf(ROLL_BARS),
      riserBeats: beatOf(Math.min(section.bars / 2, LONGEST_RISER_BARS))
    });
  }
  for (const section of sectionsNamed(sections, ...GROOVES, 'breakdown', 'climax')) {
    builder.note('crash', beatOf(section.startBar), 49, 4, 0.8);
  }
  for (const section of sectionsNamed(sections, 'climax')) {
    builder.note('impact', beatOf(section.startBar), 36, 4, 0.9);
  }
}
