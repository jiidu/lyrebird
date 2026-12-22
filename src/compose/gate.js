/*
 * Moving gate lengths: how long each note of a loop is held changes from bar to bar, as if someone kept
 * turning the gate knob while the sequence runs. The notes stay the same, but the line goes from clipped
 * and nervous to long and smeared and back.
 */

const BEATS_PER_BAR = 4;
/** Gate motions over one bar as [start, end], 1 being the note's full length. */
const GATE_MOTIONS = [
  [0.3, 0.3],
  [0.25, 1],
  [1, 0.3],
  [1, 1],
  [0.5, 0.25]
];

/**
 * A gate that takes a new motion every bar, never the same one twice in a row.
 * @param {object} random
 * @param {number} totalBars
 * @returns {(beat:number) => number} The gate length at a beat, as a share of the full note.
 */
export function createGateMotion(random, totalBars) {
  const motions = [];
  for (let bar = 0; bar < totalBars; bar++) {
    motions.push(random.pick(GATE_MOTIONS.filter(motion => motion !== motions[bar - 1])));
  }
  return beat => {
    const [from, to] = motions[Math.floor(beat / BEATS_PER_BAR)];
    return from + (to - from) * ((beat % BEATS_PER_BAR) / BEATS_PER_BAR);
  };
}
