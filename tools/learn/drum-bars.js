/* Drum recordings as bars on a grid of 16ths, with what each voice of the kit does at every step. */

import { listRecordings, readHits } from './groove-midi.js';

export const STEPS = 16;
export const PHRASE_BARS = 4;
const STEPS_PER_BEAT = 4;
/** The voices that a groove is made of. Toms belong to the fills. */
export const GROOVE_VOICES = ['kick', 'snare', 'ghost', 'hat', 'openHat'];
export const VOICES = [...GROOVE_VOICES, 'tom'];
/** Snare hits softer than this are ghost notes: the hits of the data are either around 0.3 or near 1. */
const GHOST_BELOW = 0.6;
/** A recording whose 16ths are scattered more than this, in 16ths, does not follow its click. */
const LARGEST_SCATTER = 0.25;
/** A long recording counts as this many bars at most, so that nobody's favourite groove takes over. */
const MOST_BARS_COUNTED = 32;
/** The other drums within this many 16ths tell where the kit as a whole is. */
const NEARBY = 4;
const FEWEST_NEARBY = 2;

export const range = length => Array.from({ length }, (_, index) => index);
export const sum = values => values.reduce((total, value) => total + value, 0);
export const mean = values => sum(values) / values.length;
export const median = values => [...values].sort((one, other) => one - other)[Math.floor(values.length / 2)];

export const drummersOf = recordings => [...new Set(recordings.map(({ drummer }) => drummer))];
export const isHit = (bar, voice, step) => bar[voice][step] > 0;
export const weightOf = ({ bars }) => Math.min(1, MOST_BARS_COUNTED / bars.length);

/** Reads the recordings that are wanted. Several drummers were given the same written grooves, and those are left out. */
export function loadRecordings(isWanted) {
  return listRecordings()
    .filter(({ type, style }) => type === 'beat' && !style.includes('/groove'))
    .filter(isWanted)
    .map(readBars)
    .filter(recording => recording && recording.scatter <= LARGEST_SCATTER && recording.bars.length >= PHRASE_BARS);
}

const VOICE_OF_DRUM = { closedHat: 'hat', ride: 'hat' };
const voiceOf = ({ drum, velocity }) =>
  drum === 'snare' && velocity < GHOST_BELOW ? 'ghost' : (VOICE_OF_DRUM[drum] ?? drum);

function readBars(recording) {
  const hits = readHits(recording).map(hit => {
    const place = hit.beat * STEPS_PER_BEAT;
    return { voice: voiceOf(hit), velocity: hit.velocity, place, late: place - Math.round(place) };
  });
  if (hits.length === 0) {
    return null;
  }
  const latenessOn = parity => hits.filter(({ place }) => Math.round(place) % 2 === parity).map(({ late }) => late);
  // The kit is some milliseconds early or late as a whole, which is not the drummer's doing.
  const shift = median(latenessOn(0));
  const bars = [];
  for (const { voice, place, velocity } of hits) {
    const step = Math.max(0, Math.round(place - shift));
    const bar = (bars[Math.floor(step / STEPS)] ??= emptyBar());
    bar[voice][step % STEPS] = Math.max(bar[voice][step % STEPS], velocity);
  }
  return {
    ...recording,
    scatter: mean(latenessOn(0).map(late => Math.abs(late - shift))),
    // The last bar is seldom whole.
    bars: range(bars.length - 1).map(index => bars[index] ?? emptyBar()),
    swing: latenessOn(1).length > 0 ? median(latenessOn(1)) - shift : null,
    lateness: latenessInKit(hits)
  };
}

const emptyBar = () => Object.fromEntries(VOICES.map(voice => [voice, Array(STEPS).fill(0)]));

/** How late each voice is, in 16ths, compared with the other drums around it on steps of the same parity. */
function latenessInKit(hits) {
  const lateness = Object.fromEntries(VOICES.map(voice => [voice, []]));
  hits.forEach((hit, index) => {
    const isComparable = other =>
      other.voice !== hit.voice &&
      Math.abs(other.place - hit.place) < NEARBY &&
      (Math.round(other.place) - Math.round(hit.place)) % 2 === 0;
    const others = hits.slice(Math.max(0, index - 2 * NEARBY), index + 2 * NEARBY + 1).filter(isComparable);
    if (others.length >= FEWEST_NEARBY) {
      lateness[hit.voice].push(hit.late - mean(others.map(({ late }) => late)));
    }
  });
  return lateness;
}
