/* What a solo is described with. The script that teaches (tools/learn/jazz-solos.js) and the genre that plays share it. */

export const OCTAVE = 12;

/** What can happen during one beat, as the places where notes begin. */
export const RHYTHM_CELLS = {
  rest: [],
  beat: ['beat'],
  offbeat: ['offbeat'],
  eighths: ['beat', 'offbeat'],
  triplet: ['beat', 'middle', 'offbeat'],
  pickup: ['middle', 'offbeat'],
  middle: ['middle'],
  dotted: ['beat', 'middle']
};

const WIDEST_STEP = 2;

/** The kind of move that an interval in semitones is. */
export function motionOf(interval) {
  if (interval === 0) {
    return 'repeat';
  }
  const size = Math.abs(interval) <= WIDEST_STEP ? 'step' : 'leap';
  return `${size}${interval > 0 ? 'Up' : 'Down'}`;
}

/** The kind of a chord by its intervals from the root. */
export function chordKind(intervals) {
  const [isMinor, isDiminished, hasMajorSeventh] = [3, 6, 11].map(interval => intervals.includes(interval));
  if (isMinor) {
    return isDiminished ? 'halfDiminished' : 'minor';
  }
  return hasMajorSeventh ? 'major' : 'dominant';
}
