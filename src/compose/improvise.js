/*
 * Lines that are improvised over chords the way that real soloists were heard to do it (see src/learned). The rhythm is
 * drawn beat by beat and the melody note by note, so every line is new; the learned tables only tell what is likely.
 */

import { RHYTHM_CELLS, OCTAVE, chordKind, motionOf } from './solo-features.js';
import { mod } from '../core/units.js';

const isStrong = beat => beat % 2 === 0;
const onlyKeys = (weights, isWanted) => Object.fromEntries(Object.entries(weights).filter(([key]) => isWanted(key)));

/**
 * One phrase as the cells of its beats (see RHYTHM_CELLS).
 * @param {object} learned Tables such as JAZZ_SOLOS.
 * @param {{startBeat:number, beats:number, allowedCells:string[]}} options
 */
export function improviseRhythm(learned, { startBeat, beats, allowedCells }, random) {
  const draw = weights => random.weighted(onlyKeys(weights, cell => allowedCells.includes(cell)));
  const cells = [draw(learned.firstCells[isStrong(startBeat) ? 'strong' : 'weak'])];
  while (cells.length < beats - 1) {
    const strength = isStrong(startBeat + cells.length) ? 'strong' : 'weak';
    cells.push(draw(learned.cells[`${cells.at(-1)} ${strength}`]));
  }
  return beats > 1 ? [...cells, improviseEnding(learned, allowedCells, random)] : cells;
}

/** The cell of the last beat of a phrase, for example to give a repeated phrase another ending. */
export function improviseEnding(learned, allowedCells, random) {
  return random.weighted(onlyKeys(learned.lastCells, cell => cell !== 'rest' && allowedCells.includes(cell)));
}

/** The notes of a phrase as beats from its start, each with whether it falls on the beat. */
export function placeCells(cells, touch) {
  return cells.flatMap((cell, beat) =>
    RHYTHM_CELLS[cell].map(place => ({ offset: beat + touch[place], isOnBeat: place === 'beat' }))
  );
}

/**
 * The next note of a line. Notes from outside the scale only pass between two beats, and lead a semitone on into it.
 * @param {object} learned
 * @param {{midi:number, before:string, isPassing:boolean}} line Where the line is, and the move that brought it there.
 * @param {{chord:object, scale:number[], range:{low:number, high:number}, isOnBeat:boolean, isLast:boolean,
 *   mayPass:boolean}} options scale: the pitch classes that suit the chord and the key. mayPass: whether the note may be
 *   from outside them, which needs another note after it that is not the last.
 */
export function improviseNote(learned, line, { chord, scale, range, isOnBeat, isLast, mayPass }, random) {
  const intervals = learned.intervals[line.before];
  const degrees = learned.degrees[`${chordKind(chord.intervals)} ${isOnBeat ? 'beat' : 'between'}`];
  const isIn = (pitchClasses, midi) => pitchClasses.includes(mod(midi, OCTAVE));
  const mayPlay = (midi, interval) => {
    if (midi < range.low || midi > range.high || (line.isPassing && Math.abs(interval) !== 1)) {
      return false;
    }
    // Real players repeat a note now and then. More of them in a row, or one at the end of a phrase, would hammer.
    if (interval === 0 && (line.before === 'repeat' || isLast)) {
      return false;
    }
    // A phrase comes to rest on the chord.
    return isLast ? isIn(chord.pitchClasses, midi) : isIn(scale, midi) || (mayPass && !line.isPassing);
  };
  const weights = {};
  for (const [name, share] of Object.entries(intervals)) {
    const interval = Number(name);
    const midi = line.midi + interval;
    if (mayPlay(midi, interval)) {
      weights[midi] = share * (degrees[mod(midi - chord.rootPc, OCTAVE)] ?? 0);
    }
  }
  const isStuck = !Object.values(weights).some(weight => weight > 0);
  const midi = isStuck ? nearestOf(chord, line.midi, range) : Number(random.weighted(weights));
  return { midi, before: motionOf(midi - line.midi), isPassing: !isIn(scale, midi) };
}

/** The closest other note of a chord, for a line that cannot go on by itself. */
function nearestOf({ pitchClasses }, from, { low, high }) {
  const notes = Array.from({ length: high - low + 1 }, (_, index) => low + index).filter(
    midi => midi !== from && pitchClasses.includes(mod(midi, OCTAVE))
  );
  return notes.reduce((best, midi) => (Math.abs(midi - from) < Math.abs(best - from) ? midi : best));
}
