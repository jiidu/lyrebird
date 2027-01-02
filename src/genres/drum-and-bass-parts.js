/*
 * The parts of a drum and bass song, each written into the song on its own: drums, chords, pads, the hook, and the way
 * from one section to the next. drum-and-bass.js and drum-and-bass-v2.js put them together.
 */

import { chordTimeline, notesAt, voiceTimeline } from '../compose/harmony.js';
import { addBuildUp } from '../compose/build-ups.js';
import { BREAKBEATS, addBreakbeat } from '../compose/breakbeats.js';
import { addHook } from '../compose/lead.js';
import { parsePattern } from '../music/notation.js';
import { repeatProgression, sectionsNamed } from '../compose/arrangement.js';
import {
  BARS_PER_CHORD,
  BEATLESS,
  BREAKDOWN_BARS_PER_CHORD,
  BREAKDOWN_HOOK_LEVEL,
  BREAK_CHANNELS,
  BREAK_ENTRY_SHARE,
  BREAK_OPTIONS,
  CHORDS_IN_PROGRESSION,
  CRASH_BARS,
  DARK_PAD_RANGE,
  DARK_PAD_VELOCITY,
  DARK_STAB_BEATS,
  DARK_STAB_RANGE,
  DROPS,
  DROP_PAD_VELOCITY,
  FILLS,
  FILL_BARS,
  GHOST_SNARES,
  GROOVE_BARS,
  HATS,
  HOOK_RANGE,
  KEYS_BARS,
  KEYS_BEATS,
  KEYS_RHYTHMS,
  KICKS,
  KICK_TURN_BARS,
  LAYER_GRID_BARS,
  LONGEST_RISER_BARS,
  LONGEST_ROLL_BARS,
  PAD_CUTOFFS,
  PAD_RANGE,
  RIDE,
  RIDE_ENTRY_SHARE,
  SHAKER,
  SNARE,
  SWELL_BEATS,
  SWELL_CUTOFFS,
  THIRD_PLACE
} from './drum-and-bass-sounds.js';

const BEATS_PER_BAR = 4;
const STEP_BEATS = 0.25;

export const beatOf = bar => bar * BEATS_PER_BAR;

export function swellingCutoff(beat) {
  const [closed, open] = SWELL_CUTOFFS;
  const openness = (1 - Math.cos((2 * Math.PI * beat) / SWELL_BEATS)) / 2;
  return closed + (open - closed) * openness;
}

/** The progression over the whole song, starting again in every section and moving faster where there is no beat. */
export function sectionChords(key, sections, romans) {
  const progression = romans.slice(0, CHORDS_IN_PROGRESSION);
  return sections.flatMap(section => {
    const barsPerChord = BEATLESS.includes(section.name) ? BREAKDOWN_BARS_PER_CHORD : BARS_PER_CHORD;
    return chordTimeline(key, repeatProgression(progression, section.bars, barsPerChord), {
      startBeat: beatOf(section.startBar),
      beatsPerChord: beatOf(barsPerChord)
    });
  });
}

/** kicks are the channels of the kick, the second one for the second drop. */
export function addDrums(builder, sections, random, [firstKick, secondKick]) {
  for (const section of sections) {
    const kick = section.name === 'drop 2' ? secondKick : firstKick;
    if (section.name === 'intro') {
      addIntroDrums(builder, section, random, kick);
    } else if (section.name === 'outro') {
      addBeat(builder, section, random, kick);
      addTops(builder, section, random);
    } else if (DROPS.includes(section.name)) {
      addBeat(builder, section, random, kick);
      addTops(builder, section, random);
      addBreakLayer(builder, laterPart(section, BREAK_ENTRY_SHARE));
      const ridePart = laterPart(section, RIDE_ENTRY_SHARE);
      builder.pattern('ride', beatOf(ridePart.startBar), RIDE, { bars: ridePart.bars });
    }
  }
}

/** For mixing: hats and the break alone, joined by the beat halfway. */
function addIntroDrums(builder, section, random, kick) {
  addTops(builder, section, random);
  addBreakLayer(builder, section);
  addBeat(builder, laterPart(section, 0.5), random, kick);
}

/** The end of a section from a share of its length on, starting on the four-bar grid. */
export function laterPart(section, share) {
  const wait = Math.round((section.bars * share) / LAYER_GRID_BARS) * LAYER_GRID_BARS;
  return { ...section, startBar: section.startBar + wait, bars: section.bars - wait };
}

/** Kick, snare and ghost notes: a groove for eight bars at a time, ending in a fill. */
function addBeat(builder, section, random, kick) {
  let kicks = null;
  let ghosts = null;
  for (let bar = 0; bar < section.bars; bar++) {
    const beat = beatOf(section.startBar + bar);
    if (bar % GROOVE_BARS === 0) {
      kicks = random.pick(KICKS);
      ghosts = random.pick(GHOST_SNARES);
    }
    if ((bar + 1) % FILL_BARS === 0) {
      const fill = random.pick(FILLS);
      builder.pattern(kick, beat, fill.kick);
      builder.pattern('snare', beat, fill.snare);
      continue;
    }
    builder.pattern(kick, beat, (bar + 1) % KICK_TURN_BARS === 0 ? kicks.turn : kicks.main);
    builder.pattern('snare', beat, SNARE);
    builder.pattern('ghostSnare', beat, ghosts);
  }
}

function addTops(builder, section, random) {
  for (let bar = 0; bar < section.bars; bar += GROOVE_BARS) {
    const start = beatOf(section.startBar + bar);
    const bars = Math.min(GROOVE_BARS, section.bars - bar);
    builder.pattern('closedHat', start, random.pick(HATS), { bars });
    builder.pattern('shaker', start, SHAKER, { bars });
  }
}

export function addBreakLayer(builder, { startBar, bars }) {
  addBreakbeat(builder, BREAKBEATS.amen, BREAK_CHANNELS, startBar, bars, BREAK_OPTIONS);
}

/** The chords of a liquid drop: electric piano stabs that echo, over a quiet pad. */
export function addDropChords(builder, section, timeline, random, padChannel) {
  const voiced = voiceTimeline(timeline, { low: 55, high: 74, voices: 4 });
  const hits = parsePattern(random.pick(KEYS_RHYTHMS));
  for (let bar = section.startBar; bar < section.endBar; bar += KEYS_BARS) {
    for (const { step, velocity } of hits) {
      const beat = beatOf(bar) + step * STEP_BEATS;
      builder.chord('keys', beat, notesAt(voiced, beat), KEYS_BEATS, velocity);
    }
  }
  addPads(builder, section, timeline, DROP_PAD_VELOCITY, padChannel);
}

/** The harmony of a plain drop: low held chords that tie the beat and the bass together, and a stab now and then. */
export function addDarkChords(builder, section, timeline, rhythm) {
  addPads(builder, section, timeline, DARK_PAD_VELOCITY, 'darkPad', DARK_PAD_RANGE);
  const voiced = voiceTimeline(withoutThird(timeline), DARK_STAB_RANGE);
  const hits = parsePattern(rhythm);
  for (let bar = section.startBar; bar < section.endBar; bar += KEYS_BARS) {
    for (const { step, velocity } of hits) {
      const beat = beatOf(bar) + step * STEP_BEATS;
      builder.chord('darkStab', beat, notesAt(voiced, beat), DARK_STAB_BEATS, velocity);
    }
  }
}

const withoutThird = timeline =>
  timeline.map(entry => {
    const intervals = entry.chord.intervals.filter((_, place) => place !== THIRD_PLACE);
    return { ...entry, chord: { ...entry.chord, intervals } };
  });

function addPads(builder, section, timeline, velocity, channel = 'pad', range = PAD_RANGE) {
  const voiced = voiceTimeline(timeline, { ...range, voices: 4 });
  const start = beatOf(section.startBar);
  const end = beatOf(section.endBar);
  for (const { beat, duration, notes } of voiced.filter(entry => entry.beat >= start && entry.beat < end)) {
    builder.chord(channel, beat, notes, duration, velocity);
  }
}

export function addIntroAndOutroPads(builder, sections, timeline) {
  for (const section of sectionsNamed(sections, 'intro', 'outro')) {
    addPads(builder, section, timeline, DROP_PAD_VELOCITY);
  }
}

export function addOpeningPads(builder, sections, timeline) {
  for (const section of sections) {
    const start = beatOf(section.startBar);
    const beats = beatOf(section.bars);
    const [closed, open] = PAD_CUTOFFS;
    builder.automate('pad', start, 'cutoff', closed);
    builder.automate('pad', start + 1, 'cutoff', open, beats - 1);
    builder.automate('pad', start + beats, 'cutoff', builder.channelSetting('pad', 'cutoff'));
    addPads(builder, section, timeline, 0.8);
  }
}

/** An electric piano plays the hook, broken into short notes, at the end of the sections, so that it is known when a drop brings it back. */
export function introduceHook(builder, sections, timeline, hook) {
  for (const section of sections) {
    const startBar = section.endBar - hook.bars;
    addHook(builder, { hook, channel: 'keys', startBar, timeline, level: BREAKDOWN_HOOK_LEVEL, range: HOOK_RANGE });
  }
}

export function addTransitions(builder, sections, nextBuildUp) {
  for (const section of sectionsNamed(sections, ...BEATLESS)) {
    const riserBars = Math.min(LONGEST_RISER_BARS, section.bars / 2);
    const rollBars = Math.min(LONGEST_ROLL_BARS, section.bars / 4);
    addBuildUp(builder, nextBuildUp(), beatOf(section.endBar), {
      rollBeats: beatOf(rollBars),
      riserBeats: beatOf(riserBars)
    });
  }
  for (const section of sectionsNamed(sections, ...DROPS)) {
    builder.note('impact', beatOf(section.startBar), 36, 4, 0.9);
    for (let bar = section.startBar; bar < section.endBar; bar += CRASH_BARS) {
      builder.note('crash', beatOf(bar), 49, 4, 0.8);
    }
  }
}
