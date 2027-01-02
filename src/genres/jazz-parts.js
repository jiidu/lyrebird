/*
 * What each player of the band does: the drummer, the bass, the comping, the theme and the solos. jazz.js and jazz-v2.js
 * put them together.
 */

import { chordAt, notesAt, voiceTimeline } from '../compose/harmony.js';
import { HOOK_MOODS, createHook } from '../compose/lead.js';
import { mod } from '../core/units.js';
import { parsePattern } from '../music/notation.js';
import { chordsIn, rootInRange } from '../compose/arrangement.js';
import {
  APPROACHES,
  BASS_RANGE,
  BREAKDOWN_CHORD_VELOCITY,
  BRUSHES,
  COMPING,
  COMP_BEATS,
  FEATHERED_KICK,
  HAT_FOOT,
  HEAD_PLACEMENT,
  HORNS,
  LONGEST_HORN_ENDING_BEATS,
  LONGEST_SOLO_BEATS,
  LONGEST_TIED_BEATS,
  OFFBEAT,
  PICKUP_FROM_BEATS,
  PICKUP_VELOCITY,
  RIDES,
  SLUR_GAP_BEATS,
  SLUR_SECONDS,
  SNARE_COMMENTS,
  SOLO_PEAKS,
  SOLO_RANGE,
  SOLO_REST_CHANCE,
  SOLO_RHYTHMS,
  SOLO_RHYTHM_BARS,
  SOLO_STEPS,
  STRUM_BEATS,
  TURN_CHANCE,
  WALK_SHARE
} from './jazz-sounds.js';

const BEATS_PER_BAR = 4;
const SEMITONES_PER_OCTAVE = 12;
const SECONDS_PER_MINUTE = 60;
/** The widest interval that is heard as a step, in semitones. */
const WIDEST_STEP = 2;
/** What it costs a pickup to repeat a note, as the square of a step: more than to move by a third. */
const REPEAT_COST = 16;
/** After a longer rest than this the next note begins something new, and no pickup leads to it. */
const LONGEST_REST_IN_TUNE_BEATS = 2;

export const beatOf = bar => bar * BEATS_PER_BAR;

/** The beat of a swung eighth, counted from the start of its pattern. */
const swungBeat = eighth => Math.floor(eighth / 2) + (eighth % 2) * OFFBEAT;

/** Two hooks in a row: the second begins like the first and goes on with a new idea, so that the theme develops. */
export function createTheme(random) {
  const [first, other] = [0, 1].map(() => createHook(random, { mood: HOOK_MOODS.lyrical }));
  const middle = beatOf(first.bars) / 2;
  const second = [
    ...first.notes.filter(({ offset }) => offset < middle),
    ...other.notes.filter(({ offset }) => offset >= middle)
  ];
  const shifted = second.map(note => ({ ...note, offset: note.offset + beatOf(first.bars) }));
  return { ...first, bars: 2 * first.bars, notes: [...first.notes, ...shifted] };
}

/** A hook is written in 16ths; every note off the beat moves to the swung eighth. */
export function swungHook(hook) {
  const swung = hook.notes.map(({ offset }) => Math.floor(offset) + (Number.isInteger(offset) ? 0 : OFFBEAT));
  const notes = hook.notes.map((note, index) => {
    const untilNext = (swung[index + 1] ?? beatOf(hook.bars)) - swung[index];
    return { ...note, offset: swung[index], duration: Math.min(note.duration, untilNext) };
  });
  return { ...hook, notes };
}

/** Every note lasts until the next one, as long as the breath does. */
export function tiedHook(hook) {
  const notes = hook.notes.map((note, index) => {
    const next = hook.notes[index + 1]?.offset ?? beatOf(hook.bars);
    return { ...note, duration: Math.min(next - note.offset, LONGEST_TIED_BEATS) };
  });
  return { ...hook, notes };
}

/**
 * Takes the place of the builder for the horns: slurs the notes of one breath together, and ends the long notes of a
 * tune in a pickup that leads on to the next. That note has to be known first, so a long note waits for it: call
 * finishTune when the tune is over.
 */
export function createHornPlayer(builder, { timeline, key, touchOfHorn = slide => slide }) {
  const player = Object.create(builder);
  let previous = null;
  let waiting = null;
  const slur = ({ channel, beat, midi, duration, velocity }) => {
    const isSameBreath = previous?.channel === channel && beat >= previous.beat && beat - previous.end < SLUR_GAP_BEATS;
    const slide = isSameBreath && previous.midi !== midi ? { glideFrom: previous.midi, glide: SLUR_SECONDS } : {};
    const seconds = (duration * SECONDS_PER_MINUTE) / builder.song.bpm;
    builder.note(channel, beat, midi, duration, velocity, touchOfHorn(slide, seconds));
    previous = { channel, beat, midi, end: beat + duration };
  };
  /** Plays the long note that waits, with a pickup if the tune goes on soon after it. */
  const playWaiting = next => {
    if (!waiting) {
      return;
    }
    const long = waiting;
    waiting = null;
    const rest = next ? next.beat - (long.beat + long.duration) : Infinity;
    const isNext = next?.channel === long.channel && rest > -SLUR_GAP_BEATS && rest < LONGEST_REST_IN_TUNE_BEATS;
    (isNext ? withPickup(long, next.midi, { timeline, key }) : [long]).forEach(slur);
  };
  player.note = (channel, beat, midi, duration, velocity, { hasPickup = true } = {}) => {
    const note = { channel, beat, midi, duration, velocity };
    playWaiting(note);
    if (hasPickup && duration >= PICKUP_FROM_BEATS) {
      waiting = note;
    } else {
      slur(note);
    }
    return player;
  };
  player.finishTune = () => playWaiting(null);
  return player;
}

/**
 * Gives the end of a long note to one or two notes that lead to the target. A target nearby needs only one, so the
 * pickups are not all alike.
 */
function withPickup(long, target, { timeline, key }) {
  const end = long.beat + long.duration;
  const lastBeat = Math.ceil(end) - 1;
  const places = [lastBeat, lastBeat + OFFBEAT].filter(start => end - start > SLUR_GAP_BEATS);
  const isNearby = Math.abs(target - long.midi) <= WIDEST_STEP;
  const starts = isNearby ? places.slice(-1) : places;
  const choices = starts.map(start => notesOf(passingScale(chordAt(timeline, start), key), HEAD_PLACEMENT.range));
  const line = smoothestLine(long.midi, choices, target);
  const pickup = starts.map((beat, index) => ({
    ...long,
    beat,
    midi: line[index],
    duration: (starts[index + 1] ?? end) - beat,
    velocity: long.velocity * PICKUP_VELOCITY
  }));
  return [{ ...long, duration: starts[0] - long.beat }, ...pickup];
}

/** One note from each of the choices, so that the way from a pitch to the target has the smallest steps. */
function smoothestLine(from, choices, target) {
  const lines = choices.reduce((found, notes) => found.flatMap(line => notes.map(midi => [...line, midi])), [[]]);
  const costOf = line =>
    [...line, target].reduce((cost, midi, index, all) => cost + stepCost(midi - (all[index - 1] ?? from)), 0);
  return lines.reduce((best, line) => (costOf(line) < costOf(best) ? line : best));
}

/** The square of a step; a repeated note does not lead anywhere. */
const stepCost = interval => (interval === 0 ? REPEAT_COST : interval ** 2);

export function addSwungPattern(builder, channel, startBar, pattern) {
  for (const { step, velocity } of parsePattern(pattern)) {
    builder.note(channel, beatOf(startBar) + swungBeat(step), 60, 0.25, velocity);
  }
}

export function addDrums(builder, sections, random) {
  for (const { startBar, endBar } of sections) {
    builder.note('crash', beatOf(startBar), 49, 4, 0.6);
    for (let bar = startBar; bar < endBar; bar++) {
      addSwungPattern(builder, 'ride', bar, random.pick(RIDES));
      addSwungPattern(builder, 'hatFoot', bar, HAT_FOOT);
      addSwungPattern(builder, 'brushes', bar, BRUSHES);
      addSwungPattern(builder, 'snare', bar, random.pick(SNARE_COMMENTS));
      addSwungPattern(builder, 'kick', bar, FEATHERED_KICK);
    }
  }
}

/** One line through the whole song: each bar goes on from where the one before it ended. */
export function addBass(builder, sections, timeline, random) {
  let previous = (BASS_RANGE.low + BASS_RANGE.high) / 2;
  for (const { name, startBar, endBar } of sections) {
    const barOfBass = name === 'breakdown' ? bassInTwo : walkingBar;
    for (let bar = startBar; bar < endBar; bar++) {
      const start = beatOf(bar);
      const notes = barOfBass(timeline, start, previous, random);
      const beats = BEATS_PER_BAR / notes.length;
      notes.forEach((midi, index) =>
        builder.note('bass', start + index * beats, midi, beats * WALK_SHARE, index % 2 === 0 ? 0.85 : 0.75)
      );
      previous = notes.at(-1);
    }
  }
}

/** Begins on the root of the chord, goes through two other notes of it and leans towards the next root. */
function walkingBar(timeline, start, previous, random) {
  const chord = chordAt(timeline, start);
  const root = nearestInRange(chord.rootPc, previous, BASS_RANGE);
  const [, third, fifth, seventh] = chord.intervals.map(interval =>
    nearestInRange(chord.rootPc + interval, root, BASS_RANGE)
  );
  const middle = random.pick([
    [third, fifth],
    [fifth, third],
    [seventh, fifth],
    [fifth, seventh]
  ]);
  const nextRoot = nearestInRange(chordAt(timeline, start + BEATS_PER_BAR).rootPc, middle[1], BASS_RANGE);
  const approach = nextRoot + (nextRoot === BASS_RANGE.low ? 1 : random.pick(APPROACHES));
  return [root, ...middle, approach];
}

/** Half notes: the root and the fifth. */
export function bassInTwo(timeline, start, previous) {
  const { rootPc, intervals } = chordAt(timeline, start);
  const root = nearestInRange(rootPc, previous, BASS_RANGE);
  return [root, nearestInRange(rootPc + intervals[2], root, BASS_RANGE)];
}

/** The note of a pitch class that is closest to a target and still within the range, which is wider than an octave. */
function nearestInRange(pitchClass, target, { low, high }) {
  const candidates = [];
  for (let midi = rootInRange({ rootPc: pitchClass }, low); midi <= high; midi += SEMITONES_PER_OCTAVE) {
    candidates.push(midi);
  }
  return nearest(candidates, target);
}

function nearest(notes, target) {
  return notes.reduce((best, midi) => (Math.abs(midi - target) < Math.abs(best - target) ? midi : best));
}

/** Leaves the root to the bass. */
const withoutRoot = timeline =>
  timeline.map(entry => ({ ...entry, chord: { ...entry.chord, intervals: entry.chord.intervals.slice(1) } }));

const voicedForComping = timeline => voiceTimeline(withoutRoot(timeline), { low: 52, high: 69, voices: 3 });

export function addComping(builder, sections, timeline, { channel, random }) {
  const voiced = voicedForComping(timeline);
  const strum = channel === 'guitarComp' ? STRUM_BEATS : 0;
  for (const { startBar, endBar } of sections) {
    for (let bar = startBar; bar < endBar; bar += 2) {
      for (const { step, velocity } of parsePattern(random.pick(COMPING))) {
        const beat = beatOf(bar) + swungBeat(step);
        builder.chord(channel, beat, notesAt(voiced, beat), COMP_BEATS, velocity * 0.8, { strum });
      }
    }
  }
}

export function addHeldChords(builder, sections, timeline, channel) {
  const voiced = voicedForComping(timeline);
  for (const section of sections) {
    for (const { beat, duration, notes } of chordsIn(voiced, section)) {
      builder.chord(channel, beat, notes, duration * WALK_SHARE, BREAKDOWN_CHORD_VELOCITY);
    }
  }
}

/** Phrases of two bars, in pairs: the second has the rhythm of the first and goes on from where that ended. */
export function addSolo(builder, { startBar, endBar }, timeline, { key, channel, random }) {
  let line = { midi: random.int(SOLO_RANGE.low + 5, SOLO_PEAKS[0] - 2), direction: 1 };
  for (let bar = startBar; bar < endBar; bar += 2 * SOLO_RHYTHM_BARS) {
    const hits = parsePattern(random.pick(SOLO_RHYTHMS));
    const third = Math.floor((SOLO_PEAKS.length * (bar - startBar)) / (endBar - startBar));
    const range = { ...SOLO_RANGE, high: SOLO_PEAKS[third] };
    line = addSoloPhrase(builder, { bar, hits, line, range, key, channel, timeline, random });
    if (!random.chance(SOLO_REST_CHANCE)) {
      line = addSoloPhrase(builder, { bar: bar + SOLO_RHYTHM_BARS, hits, line, range, key, channel, timeline, random });
    }
  }
}

/** @returns {{midi:number, direction:number}} Where the line ended and which way it was going. */
function addSoloPhrase(builder, { bar, hits, line, range, key, channel, timeline, random }) {
  let { midi, direction } = line;
  const isHorn = HORNS.includes(channel);
  const share = isHorn ? 1 : WALK_SHARE;
  hits.forEach(({ step, velocity }, index) => {
    const offset = swungBeat(step);
    const beat = beatOf(bar) + offset;
    const chord = chordAt(timeline, beat);
    if (random.chance(TURN_CHANCE)) {
      direction = -direction;
    }
    const isOnBeat = step % 2 === 0;
    const isLast = index === hits.length - 1;
    // Notes on the beat and the one that is held belong to the chord; the others may pass between them.
    const pitchClasses = isOnBeat || isLast ? chord.pitchClasses : passingScale(chord, key);
    ({ midi, direction } = moveAlong(notesOf(pitchClasses, range), midi, direction, random.pick(SOLO_STEPS)));
    const nextOffset = isLast ? beatOf(SOLO_RHYTHM_BARS) : swungBeat(hits[index + 1].step);
    // A horn lets the last note of a phrase ring over the rest: cut short, the phrases were apart from each other.
    const longest = isHorn && isLast ? LONGEST_HORN_ENDING_BEATS : LONGEST_SOLO_BEATS;
    const duration = Math.min(nextOffset - offset, longest) * share;
    builder.note(channel, beat, midi, duration, velocity * 0.9, isHorn ? { hasPickup: false } : {});
  });
  return { midi, direction };
}

/** The key's scale with the notes of the chord in it. A chord note from outside the key replaces its neighbours. */
export function passingScale({ pitchClasses }, { tonicPc, intervals }) {
  const scale = intervals.map(interval => mod(tonicPc + interval, SEMITONES_PER_OCTAVE));
  const borrowed = pitchClasses.filter(pitchClass => !scale.includes(pitchClass));
  const isNextToBorrowed = pitchClass =>
    borrowed.some(note => [1, SEMITONES_PER_OCTAVE - 1].includes(mod(pitchClass - note, SEMITONES_PER_OCTAVE)));
  return [...pitchClasses, ...scale.filter(note => !pitchClasses.includes(note) && !isNextToBorrowed(note))];
}

export function notesOf(pitchClasses, { low, high }) {
  return Array.from({ length: high - low + 1 }, (_, index) => low + index).filter(midi =>
    pitchClasses.includes(mod(midi, SEMITONES_PER_OCTAVE))
  );
}

/** Goes some notes up (1) or down (-1) from a pitch, and turns around at the ends of the range. */
function moveAlong(notes, from, direction, steps) {
  const ahead = towards => notes.filter(midi => (midi - from) * towards > 0);
  const turned = ahead(direction).length > 0 ? direction : -direction;
  const choices = ahead(turned).sort((one, other) => Math.abs(one - from) - Math.abs(other - from));
  return { midi: choices[Math.min(steps, choices.length) - 1], direction: turned };
}
