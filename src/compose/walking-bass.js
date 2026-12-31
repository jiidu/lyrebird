/*
 * A bass that walks as jazz bassists do: each note is drawn by how likely it is after the last one, over this chord and on
 * the way to the next. The weights have been learned from recordings (see tools/learn/jazz-bass.js); this file tells what
 * they are weights of, and both the teaching and the playing use it.
 */

import { mod } from '../core/units.js';

const SEMITONES_PER_OCTAVE = 12;
/** In semitones. A walking bass moves by steps and seldom leaps further than this. */
export const LONGEST_LEAP = SEMITONES_PER_OCTAVE;
/** From this beat of a bar on, counted from 0, the line is heard as going to the next root. */
const LEADING_FROM_BEAT = 2;
const MINOR_THIRD = 3;
const DIMINISHED_FIFTH = 6;
const MINOR_SEVENTH = 10;

/**
 * How well a step suits the line.
 * - tone: the semitones above the root, by kind of chord and beat. A first beat that does not bring a new chord is 'again'.
 * - step: the motion in semitones.
 * - turn: the direction of the last motion and of this one.
 * - lead: the semitones from the nearest root of the next chord, on the beats that lead to it.
 * @param {object} weights By the names above.
 * @param {object} place previous (MIDI), lastStep, beat (0 to 3), chord ({ rootPc, kind }), nextRootPc and isNewChord.
 * @param {number} step Semitones up or down.
 * @returns {{score:number, keys:string[]}} The higher the score, the likelier the step. keys are the weights it is the sum of.
 */
export function scoreOfStep(weights, { previous, lastStep, beat, chord, nextRootPc, isNewChord }, step) {
  const pitch = previous + step;
  const place = beat === 0 && !isNewChord ? 'again' : beat + 1;
  const keys = [
    `tone ${chord.kind} ${place} ${mod(pitch - chord.rootPc, SEMITONES_PER_OCTAVE)}`,
    `step ${step}`,
    `turn ${Math.sign(lastStep)} ${Math.sign(step)}`
  ];
  if (beat >= LEADING_FROM_BEAT) {
    const distance =
      mod(pitch - nextRootPc + SEMITONES_PER_OCTAVE / 2, SEMITONES_PER_OCTAVE) - SEMITONES_PER_OCTAVE / 2;
    keys.push(`lead ${beat + 1} ${distance}`);
  }
  return { score: keys.reduce((sum, key) => sum + (weights[key] ?? 0), 0), keys };
}

/** What the weights call a seventh chord, given as semitones from its root. */
export function kindOfChord([, third, fifth, seventh]) {
  if (third === MINOR_THIRD) {
    return fifth === DIMINISHED_FIFTH ? 'diminished' : 'minor';
  }
  return seventh === MINOR_SEVENTH ? 'dominant' : 'major';
}

/**
 * Draws the next note of a walking bass.
 * @param {object} random
 * @param {object} weights
 * @param {object} place As in scoreOfStep.
 * @param {number[]} allowed The MIDI notes to choose from.
 * @returns {number} MIDI. The nearest allowed note when none of them is within reach.
 */
export function nextWalkingNote(random, weights, place, allowed) {
  const distance = midi => Math.abs(midi - place.previous);
  const near = allowed.filter(midi => distance(midi) <= LONGEST_LEAP);
  if (near.length === 0) {
    return allowed.reduce((best, midi) => (distance(midi) < distance(best) ? midi : best));
  }
  const likelihoods = near.map(midi => [midi, Math.exp(scoreOfStep(weights, place, midi - place.previous).score)]);
  return Number(random.weighted(Object.fromEntries(likelihoods)));
}
