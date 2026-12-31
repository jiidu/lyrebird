/* What a solo is described with. The script that teaches (tools/learn/jazz-solos.js) and the genre that plays share it. */

export const OCTAVE = 12;

/** The rhythm of a beat in which no note begins. The others are named after their division and the parts that have one. */
export const REST = 'rest';

export const strengthOf = beat => (beat % 2 === 0 ? 'strong' : 'weak');

const PACES = { 1: 'slow', 2: 'eighths', 3: 'triplets', 4: 'sixteenths' };
/** This many notes in a beat of sixteenths make it a run; fewer are eighths that swing hard. */
const FEWEST_IN_RUN = 3;

/**
 * How busy a beat is, and whether its last part is silent. Which rhythm follows depends on little more than this, and
 * remembering less means that the tables cannot repeat what somebody played.
 */
export function paceOf(cell) {
  if (cell === REST) {
    return REST;
  }
  const [division, parts] = cell.split(':');
  const isRun = division !== '4' || parts.length >= FEWEST_IN_RUN;
  const pace = isRun ? (PACES[division] ?? 'fast') : PACES[2];
  return `${pace}${parts.endsWith(division) ? '' : ' open'}`;
}

/** What the rhythm of a beat depends on: the beat before it and its own place in the bar. */
export const cellContext = (previous, beat) => `${paceOf(previous)} ${strengthOf(beat)}`;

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
