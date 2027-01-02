/*
 * Jazz (v2): the combo and the tunes of jazz.js with players who have been taught by real ones (see tools/learn). The bass
 * walks as recorded bassists do, the drummer has the density and the accents of real drummers, and the solos
 * have the rhythms, runs, rests and moves that real soloists were measured to play. The same seed has the same key, tempo,
 * chords and theme in both.
 */

import { chordAt } from '../compose/harmony.js';
import { improviseEnding, improviseNote, improviseRhythm, placeCells, startsOnBeat } from '../compose/improvise.js';
import { kindOfChord, nextWalkingNote } from '../compose/walking-bass.js';
import { WALKING_WEIGHTS } from '../learned/jazz-bass.js';
import { JAZZ_DRUMMING } from '../learned/jazz-drums.js';
import { JAZZ_SOLOS as HEARD_SOLOS } from '../learned/jazz-solos.js';
import {
  BASS_RANGE,
  BRUSHES,
  HAT_FOOT,
  HORNS,
  LONGEST_HORN_ENDING_BEATS,
  LONGEST_SOLO_BEATS,
  OFFBEAT,
  WALK_SHARE
} from './jazz-sounds.js';
import { addSwungPattern, bassInTwo, beatOf, notesOf, passingScale } from './jazz-parts.js';
import { composeJazz } from './jazz.js';

const BEATS_PER_BAR = 4;
const SEMITONES_PER_OCTAVE = 12;
const SECONDS_PER_MINUTE = 60;
/**
 * How hard the parts are hit that drummers have taught (see learned/jazz-drums.js), on average. The snare answers the
 * soloist and the kick joins in now and then: mostly softly, at times with an accent.
 */
const LEARNED_DRUMS = { ride: 0.8, snare: 0.34, kick: 0.34 };
/**
 * Where the hits fall in a beat. All the parts share these places: when each had its own average of the recordings, the
 * ride and the hi-hat hit a moment apart and sounded like an echo of each other.
 */
const PLACES = { on: 0, mid: 1 / 3, off: OFFBEAT };
/** The ride keeps to the swung eighths, so that its pattern is not blurred. */
const PLACES_OF = { ride: ['on', 'off'], snare: Object.keys(PLACES), kick: Object.keys(PLACES) };
/** How much of the looseness of single hits is left, since here each part strays by itself. */
const LOOSE_SHARE = 0.3;
/**
 * How many equal parts a soloist may divide a beat into: triplets, which the band swings in, or more for a run that does
 * not fit into them. The averages of the recordings lie between these, and sounded like a soloist who had lost the beat.
 */
const BEAT_DIVISIONS = [3, 4, 6];
/** So many notes in a beat leave no part of it silent. */
const NOTES_OF_WHOLE_BEAT = 4;
const JAZZ_SOLOS = { ...HEARD_SOLOS, cells: inTime(HEARD_SOLOS.cells) };
/** In a run the slur, the attack and the release take these shares of a note, or the notes would smear into each other. */
const RUN_NOTE_SECONDS = 0.25;
const RUN_SHARES = { glide: 0.2, attack: 0.15, release: 0.6 };
/** Only one real gap in twenty between two notes is shorter than this, so no tempo makes a soloist play any faster. */
const FASTEST_NOTE_SECONDS = 0.06;
/** Now and then a short phrase is said again with another ending, which gives the listener a thread to follow. */
const ANSWER_CHANCE = 0.35;
const LONGEST_ANSWERED_BEATS = 8;
/** Real soloists lean a little on the first note of a phrase and let the last one go. */
const SOLO_VELOCITIES = { first: 0.85, inner: 0.77, last: 0.7 };
/**
 * Where each soloist plays: about where most of the notes of real ones are, but lower at the top, since listeners found
 * high solos too bright. The horns are a trumpet in its middle and a tenor saxophone.
 */
const SOLO_RANGES = {
  vibesSolo: { low: 58, high: 77 },
  pianoSolo: { low: 57, high: 77 },
  guitarSolo: { low: 55, high: 75 },
  trumpetSolo: { low: 58, high: 77 },
  saxSolo: { low: 55, high: 74 }
};
/** How far below its top each third of a solo stays: it begins lower, tells its story and comes down again. */
const SOLO_HEADROOM = [4, 0, 2];

/** Moves the notes of each rhythm of a beat to the closest places of the coarsest division that has room for them. */
function inTime(cells) {
  return Object.fromEntries(Object.entries(cells).map(([cell, phases]) => [cell, placesInTime(cell, phases)]));
}

function placesInTime(cell, phases) {
  // Only a rhythm with a note on the beat takes that place, or a run through the whole beat, which was played late.
  const firstPart = startsOnBeat(cell) || phases.length >= NOTES_OF_WHOLE_BEAT ? 0 : 1;
  const division = BEAT_DIVISIONS.find(parts => parts - firstPart >= phases.length);
  let part = firstPart;
  return phases.map((phase, index) => {
    const latest = division - (phases.length - index);
    const place = Math.min(latest, Math.max(part, Math.round(phase * division)));
    part = place + 1;
    return place / division;
  });
}

/** Takes the same options as generateJazz. */
export function generateJazzV2(options = {}) {
  return composeJazz(options, { title: 'Jazz (v2)', addDrums, addBass, addSolo, touchOfHorn });
}

/** The notes of a run begin, slide and end faster than long ones. */
function touchOfHorn(slide, seconds) {
  const glide = slide.glide === undefined ? {} : { glide: Math.min(slide.glide, seconds * RUN_SHARES.glide) };
  const edges = { attack: seconds * RUN_SHARES.attack, release: seconds * RUN_SHARES.release };
  return { ...slide, ...glide, ...(seconds < RUN_NOTE_SECONDS ? edges : {}) };
}

function addDrums(builder, sections, random) {
  for (const section of sections) {
    const { startBar, endBar } = section;
    builder.note('crash', beatOf(startBar), 49, 4, 0.6);
    for (const [part, level] of Object.entries(LEARNED_DRUMS)) {
      addLearnedDrum(builder, section, { part, level, random });
    }
    for (let bar = startBar; bar < endBar; bar++) {
      addSwungPattern(builder, 'brushes', bar, BRUSHES);
      addSwungPattern(builder, 'hatFoot', bar, HAT_FOOT);
    }
  }
}

/** Plays a part beat by beat, each by what it did on the beat before, as the drummers did who taught it. */
function addLearnedDrum(builder, { startBar, endBar }, { part, level, random }) {
  const { beats } = JAZZ_DRUMMING[part];
  let played = 'none';
  for (let beat = beatOf(startBar); beat < beatOf(endBar); beat++) {
    const beatInBar = beat % BEATS_PER_BAR;
    played = random.weighted(beats[beatInBar][played] ?? beats[beatInBar].any);
    for (const place of played.split('+').filter(name => PLACES_OF[part].includes(name))) {
      addDrummersHit(builder, beat, { part, place, level, random });
    }
  }
}

/** One hit with the timing and the strength of a drummer. place is on the beat, or on one of the two triplets after it. */
function addDrummersHit(builder, beat, { part, place, level, random }) {
  const { accents, strengths, timing } = JAZZ_DRUMMING[part];
  const stray = random.pick(timing[place].loose) * LOOSE_SHARE;
  const velocity = level * accents[place][beat % BEATS_PER_BAR] * random.pick(strengths);
  builder.note(part, Math.max(0, beat + PLACES[place] + stray), 60, 0.25, Math.min(1, velocity));
}

/** One line through the whole song: each bar goes on from where the one before it ended. */
function addBass(builder, sections, timeline, random) {
  let line = [Math.round((BASS_RANGE.low + BASS_RANGE.high) / 2)];
  for (const { name, startBar, endBar } of sections) {
    for (let bar = startBar; bar < endBar; bar++) {
      const start = beatOf(bar);
      const notes =
        name === 'breakdown' ? bassInTwo(timeline, start, line.at(-1)) : walkingBar(timeline, start, line, random);
      const beats = BEATS_PER_BAR / notes.length;
      notes.forEach((midi, index) =>
        builder.note('bass', start + index * beats, midi, beats * WALK_SHARE, index % 2 === 0 ? 0.85 : 0.75)
      );
      line = notes;
    }
  }
}

/**
 * Four quarter notes, each likely after the one before it. A new chord begins on one of its own notes, mostly the root: the
 * strange ones that the recordings have there are mistakes of their transcription. The rest of the bar may pass through any.
 */
function walkingBar(timeline, start, lineBefore, random) {
  const chord = chordAt(timeline, start);
  const isNewChord = start === 0 || chordAt(timeline, start - 1).rootPc !== chord.rootPc;
  const everyNote = Array.from({ length: SEMITONES_PER_OCTAVE }, (_, pitchClass) => pitchClass);
  const line = [...lineBefore];
  for (let beat = 0; beat < BEATS_PER_BAR; beat++) {
    const pitchClasses = beat === 0 && isNewChord ? chord.pitchClasses : everyNote;
    const previous = line.at(-1);
    const place = {
      previous,
      lastStep: previous - (line.at(-2) ?? previous),
      beat,
      chord: { rootPc: chord.rootPc, kind: kindOfChord(chord.intervals) },
      nextRootPc: chordAt(timeline, start + BEATS_PER_BAR).rootPc,
      isNewChord
    };
    line.push(nextWalkingNote(random, WALKING_WEIGHTS, place, notesOf(pitchClasses, BASS_RANGE)));
  }
  return line.slice(-BEATS_PER_BAR);
}

function addSolo(builder, { startBar, endBar }, timeline, { key, channel, random }) {
  const [start, end] = [beatOf(startBar), beatOf(endBar)];
  const { low, high } = SOLO_RANGES[channel];
  let line = { midi: Math.round((low + high) / 2), before: 'start', isPassing: false };
  const phrases = planPhrases(start, end, FASTEST_NOTE_SECONDS * (builder.song.bpm / SECONDS_PER_MINUTE), random);
  phrases.forEach(({ beat, cells }, index) => {
    const third = Math.floor((SOLO_HEADROOM.length * (beat - start)) / (end - start));
    const range = { low, high: high - SOLO_HEADROOM[third] };
    const next = phrases[index + 1];
    const until = next ? next.beat + placeCells(JAZZ_SOLOS, next.cells)[0].offset : end;
    line = addSoloPhrase(builder, { beat, cells, until, line, range, key, channel, timeline, random });
  });
}

/** The phrases of a solo as where each begins and its rhythm. Their lengths and the rests between them are learned. */
function planPhrases(start, end, shortestGap, random) {
  const phrases = [];
  let beat = start;
  const add = cells => {
    phrases.push({ beat, cells });
    const untilNextBeat = cells.length - placeCells(JAZZ_SOLOS, cells).at(-1).offset;
    // The next phrase may begin on the very next beat, unless this one ends too close to it.
    const shortestRest = untilNextBeat < shortestGap ? 1 : 0;
    beat += cells.length + Math.max(Number(random.weighted(JAZZ_SOLOS.restBeats)), shortestRest);
  };
  while (beat < end) {
    const beats = pickLength(JAZZ_SOLOS.phraseBeats, end - beat, random);
    const cells = improviseRhythm(JAZZ_SOLOS, { startBeat: beat, beats, shortestGap }, random);
    const startOfFirst = beat;
    add(cells);
    if (beats > 1 && beats <= LONGEST_ANSWERED_BEATS && random.chance(ANSWER_CHANCE)) {
      // The answer leans on the same beats as the phrase that it repeats.
      beat += (beat - startOfFirst) % 2;
      if (beat + beats <= end) {
        const opening = cells.slice(0, -1);
        add([...opening, improviseEnding(JAZZ_SOLOS, { previous: opening.at(-1), shortestGap }, random)]);
      }
    }
  }
  return phrases;
}

/** A length in beats from a learned table that is no longer than the time that is left. */
function pickLength(table, longest, random) {
  return Number(random.weighted(Object.fromEntries(Object.entries(table).filter(([beats]) => beats <= longest))));
}

/**
 * Plays a phrase that has to be over by the beat until.
 * @returns {object} Where the line ended (see improviseNote).
 */
function addSoloPhrase(builder, { beat: start, cells, until, line, range, key, channel, timeline, random }) {
  const isHorn = HORNS.includes(channel);
  const share = isHorn ? 1 : JAZZ_SOLOS.legato;
  // The first move of a phrase has none before it to follow.
  let current = { ...line, before: 'start', isPassing: false };
  const notes = placeCells(JAZZ_SOLOS, cells);
  notes.forEach(({ offset, isOnBeat }, index) => {
    const beat = start + offset;
    const chord = chordAt(timeline, beat);
    const isLast = index === notes.length - 1;
    const mayPass = !isOnBeat && index < notes.length - 2;
    const surroundings = { chord, scale: passingScale(chord, key), range, isOnBeat, isLast, mayPass };
    current = improviseNote(JAZZ_SOLOS, current, surroundings, random);
    // A horn lets the last note of a phrase ring over the rest: cut short, the phrases were apart from each other.
    const longest = isHorn && isLast ? LONGEST_HORN_ENDING_BEATS : LONGEST_SOLO_BEATS;
    const nextBeat = isLast ? until : start + notes[index + 1].offset;
    const duration = Math.min(nextBeat - beat, longest) * share;
    const velocity = SOLO_VELOCITIES[isLast ? 'last' : index === 0 ? 'first' : 'inner'];
    builder.note(channel, beat, current.midi, duration, velocity, isHorn ? { hasPickup: false } : {});
  });
  return current;
}
