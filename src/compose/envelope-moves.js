/*
 * Moving envelopes: how softly the notes of a layer begin (attack) and how long they ring after they end (release)
 * change while the song plays, as if someone kept turning the two knobs of the synthesizer. The notes stay the same,
 * but the line goes from sharp and dry to soft and overlapping and back.
 */

import { createKnobMotion } from './gate.js';

/** The knobs, which are also the names of the event fields that they set. */
const KNOBS = ['attack', 'release'];
const BEATS_PER_BAR = 4;
/** Two bars: slow enough to be heard as one movement, and short enough for several in a section. */
const BEATS_PER_MOTION = 8;
/** Knob motions as [start, end]: 0 leaves the instrument as it is, 1 is the longest time of the layer. */
const ENVELOPE_MOTIONS = [
  [0, 0],
  [0, 1],
  [1, 0],
  [0, 0.5],
  [0.5, 0]
];

/**
 * @param {object} builder With the song's notes in place.
 * @param {object} options
 * @param {Object<string, {attack?:[number, number], release?:[number, number]}>} options.moves Per channel, the times
 *   in seconds between which each knob moves: { arp: { release: [0.12, 0.6] } }. The first should be close to the
 *   instrument's own time, so that a movement begins without a jump.
 * @param {number} options.totalBars
 * @param {object} options.random
 */
export function addEnvelopeMoves(builder, { moves, totalBars, random }) {
  const songBeats = totalBars * BEATS_PER_BAR;
  for (const [channel, ranges] of Object.entries(moves)) {
    // Notes past the end are left out of the finished song, and the knobs have no motion for them.
    const notes = builder.song.events.filter(event => event.channel === channel && event.beat < songBeats);
    for (const knob of KNOBS.filter(name => ranges[name])) {
      const shareAt = createKnobMotion(random.fork(`${channel} ${knob}`), totalBars, {
        motions: ENVELOPE_MOTIONS,
        beatsPerMotion: BEATS_PER_MOTION
      });
      turnKnob(notes, knob, ranges[knob], shareAt);
    }
  }
}

function turnKnob(notes, knob, [shortest, longest], shareAt) {
  for (const note of notes) {
    const share = shareAt(note.beat);
    if (share > 0) {
      // Times are heard as ratios, so an even movement multiplies them instead of adding to them.
      note[knob] = shortest * (longest / shortest) ** share;
    }
  }
}
