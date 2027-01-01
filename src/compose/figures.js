/*
 * Figures: ways to break the long notes of a melody into short ones. Every so many steps comes the note itself, so that
 * the tune is still heard, and the other steps go through places of the chord close around it. A figure has:
 *   stepBeats, share: how long a step is, and how much of it a note fills;
 *   tuneEvery: how many steps there are from one note of the tune to the next;
 *   places, reach: the places among a seventh chord's intervals that come between, taken from the octave that starts
 *     reach semitones below the tune;
 *   tuneLevel, betweenLevel: how loud the notes are after the first step, which always has its full level;
 *   extraAt: optionally, more event fields for the note at a beat.
 */

import { rootInRange } from './arrangement.js';
import { chordAt } from './harmony.js';

const [ROOT, FIFTH, SEVENTH] = [0, 2, 3];
/** Where a channel has several figures, each plays for two bars: the statement of a hook, or its answer. */
const FIGURE_TURN_BEATS = 8;
/** For sounds that ring: slow steps are enough, and the notes are not cut short. */
const RINGING = { reach: 5, share: 1, tuneLevel: 0.75, betweenLevel: 0.7 };
/** Listeners found held and merely repeated notes dull, so every figure moves. */
export const RINGING_FIGURES = [
  // Rocks between the tune and the root.
  { ...RINGING, stepBeats: 0.5, tuneEvery: 2, places: [ROOT] },
  // A broken chord in eighths.
  { ...RINGING, stepBeats: 0.5, tuneEvery: 4, places: [ROOT, FIFTH, SEVENTH] },
  // Eighths that return to the tune on every third, across the beat.
  { ...RINGING, stepBeats: 0.5, tuneEvery: 3, places: [SEVENTH, FIFTH] },
  // A walk in dotted eighths.
  { ...RINGING, stepBeats: 0.75, tuneEvery: 3, places: [FIFTH, ROOT, SEVENTH] }
];

/**
 * Takes the place of the builder for a melody, and breaks the notes of the channels that have a figure. All else goes to
 * the builder as it is.
 * @param {object} builder
 * @param {Array<object>} timeline Seventh chords.
 * @param {Object<string, object|object[]|null>} figures By channel: one figure, or several that take turns.
 */
export function createFigurePlayer(builder, timeline, figures) {
  const player = Object.create(builder);
  player.note = (channel, beat, midi, duration, velocity, extra) => {
    const choices = [figures[channel] ?? []].flat();
    const figure = choices[Math.floor(beat / FIGURE_TURN_BEATS) % choices.length];
    if (figure) {
      addFigure(builder, timeline, figure, { channel, beat, midi, duration, velocity });
    } else {
      builder.note(channel, beat, midi, duration, velocity, extra);
    }
    return player;
  };
  return player;
}

function addFigure(builder, timeline, figure, { channel, beat: startBeat, midi, duration, velocity }) {
  const { stepBeats, tuneEvery, places, reach, share, tuneLevel, betweenLevel, extraAt } = figure;
  // A note shorter than a step is still played.
  const steps = Math.max(1, Math.floor(duration / stepBeats));
  for (let step = 0; step < steps; step++) {
    const beat = startBeat + step * stepBeats;
    const isTune = step % tuneEvery === 0;
    const level = isTune ? tuneLevel : betweenLevel;
    const { rootPc, intervals } = chordAt(timeline, beat);
    const place = places[step % places.length];
    const between = rootInRange({ rootPc: rootPc + intervals[place] }, midi - reach);
    builder.note(
      channel,
      beat,
      isTune ? midi : between,
      Math.min(stepBeats, duration) * share,
      velocity * (step === 0 ? 1 : level),
      extraAt?.(beat)
    );
  }
}
