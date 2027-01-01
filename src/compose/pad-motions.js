/*
 * Ways to play the long chords of a part without drums. Simply held for four bars they were dull, and every song had the
 * same ones. A motion takes { beat, duration, notes } and gives the notes to play as { beat, duration, midi }.
 */

const BEATS_PER_BAR = 4;
const SEMITONES_PER_OCTAVE = 12;
/** How many of the lowest notes are an octave up in each quarter of a chord: it climbs and comes half the way back. */
const CLIMB = [0, 1, 2, 1];
/** Three uneven pushes in two bars, as { at, beats }. They end a little early, so that each one swells anew. */
const PUSHES = [
  { at: 0, beats: 2.75 },
  { at: 3, beats: 2.75 },
  { at: 6, beats: 1.75 }
];
const PUSH_BEATS = 8;

const ascending = notes => [...notes].sort((one, other) => one - other);

/** The voices come in one after another from the lowest up, and stay until the chord ends. */
function unfold({ beat, duration, notes }) {
  const step = Math.min(BEATS_PER_BAR, duration / notes.length);
  return ascending(notes).map((midi, index) => ({
    beat: beat + index * step,
    duration: duration - index * step,
    midi
  }));
}

/** The same chord in higher and higher positions. */
function climb({ beat, duration, notes }) {
  const partBeats = duration / CLIMB.length;
  return CLIMB.flatMap((raised, part) =>
    ascending(notes).map((midi, index) => ({
      beat: beat + part * partBeats,
      duration: partBeats,
      midi: index < raised ? midi + SEMITONES_PER_OCTAVE : midi
    }))
  );
}

/** The chord swells again and again in a slow rhythm that goes across the bars. */
function breathe({ beat, duration, notes }) {
  const starts = Array.from({ length: Math.ceil(duration / PUSH_BEATS) }, (_, index) => index * PUSH_BEATS);
  return starts.flatMap(start =>
    PUSHES.filter(({ at }) => start + at < duration).flatMap(({ at, beats }) =>
      notes.map(midi => ({
        beat: beat + start + at,
        duration: Math.min(beats, duration - start - at),
        midi
      }))
    )
  );
}

export const PAD_MOTIONS = [unfold, climb, breathe];
/** The chord as it is, from its start to its end. */
export const holdPads = ({ beat, duration, notes }) => notes.map(midi => ({ beat, duration, midi }));
