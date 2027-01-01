/*
 * Lines that are improvised over chords the way that real soloists were heard to do it (see src/learned). The rhythm is
 * drawn beat by beat and the melody note by note, so every line is new; the learned tables only tell what is likely.
 */

import { OCTAVE, REST, cellContext, chordKind, motionOf, paceOf, strengthOf } from './solo-features.js';
import { mod } from '../core/units.js';

const onlyKeys = (weights, isWanted) => Object.fromEntries(Object.entries(weights).filter(([key]) => isWanted(key)));

/**
 * One phrase as the names of the rhythms of its beats.
 * @param {object} learned Tables such as JAZZ_SOLOS.
 * @param {{startBeat:number, beats:number, shortestGap:number}} options shortestGap: the least time between two notes
 *   that the player can manage, in beats.
 */
export function improviseRhythm(learned, { startBeat, beats, shortestGap }, random) {
  const cells = [drawCell(learned, learned.firstCells[strengthOf(startBeat)], { shortestGap }, random)];
  while (cells.length < beats - 1) {
    const weights = learned.nextCells[cellContext(cells.at(-1), startBeat + cells.length)];
    cells.push(drawCell(learned, weights, { previous: cells.at(-1), shortestGap }, random));
  }
  return beats > 1 ? [...cells, improviseEnding(learned, { previous: cells.at(-1), shortestGap }, random)] : cells;
}

/** The rhythm of the last beat of a phrase, for example to give a repeated phrase another ending. */
export function improviseEnding(learned, { previous, shortestGap }, random) {
  return drawCell(learned, learned.lastCells[paceOf(previous)], { previous, shortestGap }, random);
}

function drawCell(learned, weights, { previous = REST, shortestGap }, random) {
  const before = phasesOf(learned, previous).map(phase => phase - 1);
  const isPlayable = cell => {
    const phases = [...before, ...phasesOf(learned, cell)];
    return phases.slice(1).every((phase, index) => phase - phases[index] >= shortestGap);
  };
  return random.weighted(onlyKeys(weights, isPlayable));
}

const phasesOf = (learned, cell) => (cell === REST ? [] : learned.cells[cell]);

/** Whether a rhythm of a beat has a note on the beat itself, going by its name (see solo-features.js). */
export const startsOnBeat = cell => cell.split(':')[1].startsWith('1');

/** The notes of a phrase as beats from its start, each with whether it belongs to the beat itself. */
export function placeCells(learned, cells) {
  return cells.flatMap((cell, beat) =>
    phasesOf(learned, cell).map((phase, index) => ({
      offset: beat + phase,
      isOnBeat: phase === 0 || (index === 0 && startsOnBeat(cell))
    }))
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
