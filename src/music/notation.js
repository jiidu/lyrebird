/*
 * A compact text notation for writing melodies and chords by hand:
 *   'C4/1 E4/0.5 G4/0.5 r/1 [C4,E4,G4]/2'
 * Each token is a note (or r for a rest, or [a,b,c] for a chord), a slash and a length in beats.
 * The length can be left out to repeat the previous one: 'C4/0.5 D4 E4 F4'.
 */

import { noteToMidi } from '../core/theory.js';

const TOKEN_PATTERN = /^(r|\[[^\]]+\]|[A-Ga-g][#b]*-?\d+)(?:\/(\d*\.?\d+))?$/;

/** @returns {Array<{beat:number, midis:number[], duration:number}>} Rests are skipped. */
export function parseNotes(text) {
  const events = [];
  let beat = 0;
  let duration = 1;
  for (const token of text.trim().split(/\s+/).filter(Boolean)) {
    const match = TOKEN_PATTERN.exec(token);
    if (!match) {
      throw new Error(
        `Cannot read note "${token}". Write notes like C4/1, rests like r/0.5 and chords like [C4,E4]/2.`
      );
    }
    if (match[2] !== undefined) {
      duration = Number(match[2]);
    }
    const pitch = match[1];
    if (pitch !== 'r') {
      const names = pitch.startsWith('[') ? pitch.slice(1, -1).split(',') : [pitch];
      events.push({ beat, midis: names.map(name => noteToMidi(name.trim())), duration });
    }
    beat += duration;
  }
  return events;
}

/** Steps per beat in a drum pattern string: 16th notes. */
export const PATTERN_STEPS_PER_BEAT = 4;

const PATTERN_VELOCITIES = { X: 1, x: 0.78, o: 0.55, g: 0.32 };

/**
 * Drum pattern strings, one character per 16th note: X accent, x normal, o soft, g ghost, . or - rest.
 * Spaces and | are ignored, so 'x... x... x... x...' is a four-on-the-floor bar.
 * @returns {Array<{step:number, velocity:number}>}
 */
export function parsePattern(pattern) {
  const hits = [];
  let step = 0;
  for (const symbol of pattern) {
    if (symbol === ' ' || symbol === '|') {
      continue;
    }
    if (PATTERN_VELOCITIES[symbol] !== undefined) {
      hits.push({ step, velocity: PATTERN_VELOCITIES[symbol] });
    } else if (symbol !== '.' && symbol !== '-') {
      throw new Error(`Unknown drum pattern symbol "${symbol}" in "${pattern}". Use X x o g for hits and . for rests.`);
    }
    step++;
  }
  return hits;
}

/** Number of 16th steps in a pattern string. */
export function patternLength(pattern) {
  return pattern.replace(/[ |]/g, '').length;
}
