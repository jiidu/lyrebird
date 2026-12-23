/*
 * Moving gate lengths: how long each note of a loop is held changes from bar to bar or faster, as if someone kept
 * turning the gate knob while the sequence runs. The notes stay the same, but the line goes from clipped
 * and nervous to long and smeared and back.
 */

const BEATS_PER_BAR = 4;
/** Gate motions as [start, end], 1 being the note's full length. */
const GATE_MOTIONS = [
  [0.3, 0.3],
  [0.25, 1],
  [1, 0.3],
  [1, 1],
  [0.5, 0.25]
];
/** For a lead line: wide sweeps between short and tied notes, but always long enough to hear the pitch. */
export const LEAD_GATE_MOTIONS = [
  [0.4, 1],
  [1, 0.4],
  [1, 1],
  [0.7, 0.7],
  [0.4, 0.7]
];

/**
 * A knob, such as the gate's or the glide time's, that keeps taking new motions, never the same one twice in a row.
 * @param {object} random
 * @param {number} totalBars
 * @param {{motions?:Array<[number, number]>, beatsPerMotion?:number}} [options]
 * @returns {(beat:number) => number} The gate length at a beat, as a share of the full note.
 */
export function createKnobMotion(random, totalBars, { motions = GATE_MOTIONS, beatsPerMotion = BEATS_PER_BAR } = {}) {
  const sequence = [];
  const count = Math.ceil((totalBars * BEATS_PER_BAR) / beatsPerMotion);
  for (let index = 0; index < count; index++) {
    sequence.push(random.pick(motions.filter(motion => motion !== sequence[index - 1])));
  }
  return beat => {
    const [from, to] = sequence[Math.floor(beat / beatsPerMotion)];
    return from + (to - from) * ((beat % beatsPerMotion) / beatsPerMotion);
  };
}
