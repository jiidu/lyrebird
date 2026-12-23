/* Dub stabs: short chords in a rhythm that the echo fills in. */

import { parsePattern } from '../music/notation.js';

const BEATS_PER_BAR = 4;
const STEP_BEATS = 0.25;
const STAB_BEATS = 0.4;
const VELOCITY = 0.9;

export const STAB_RHYTHMS = ['..x.....x.......', '...x..x.......x.', 'x.....x.....x...', '..x..x....x..x..'];

/**
 * @param {object} builder
 * @param {object} options
 * @param {string} options.channel
 * @param {number} options.startBar
 * @param {number} options.bars
 * @param {string} options.rhythm One bar, such as one of STAB_RHYTHMS.
 * @param {(beat:number) => number[]} options.chordNotesAt The voiced chord at a beat.
 * @param {(beat:number) => number} options.gateAt How much of its length a stab at a beat keeps, 0-1.
 */
export function addStabs(builder, { channel, startBar, bars, rhythm, chordNotesAt, gateAt }) {
  const hits = parsePattern(rhythm);
  for (let bar = startBar; bar < startBar + bars; bar++) {
    for (const { step, velocity } of hits) {
      const beat = bar * BEATS_PER_BAR + step * STEP_BEATS;
      const gate = gateAt(beat);
      for (const midi of chordNotesAt(beat)) {
        builder.note(channel, beat, midi, STAB_BEATS * gate, VELOCITY * velocity, { gate });
      }
    }
  }
}
