/* Chord progressions: a library per genre, chord timelines and voicings. */

import { diatonicSeventh, parseRoman, voiceChord } from '../core/theory.js';

/**
 * Proven progressions per genre, one chord per entry. Each loops naturally (the last chord leads back
 * to the first).
 */
export const PROGRESSIONS = {
  /** Beatless moments over a techno beat: more movement than the beat allows, never leaving the key. */
  technoAmbient: [
    ['i', 'VI', 'III', 'VII'],
    ['VI', 'VII', 'i', 'i'],
    ['i', 'iv', 'VI', 'VII'],
    ['VI', 'iv', 'i', 'VII'],
    ['iv', 'VI', 'i', 'VII'],
    ['i', 'VII', 'VI', 'iv'],
    ['i', 'III', 'iv', 'VI']
  ],
  /** Slow to leave the tonic: listeners turned down every plain drum and bass song whose chords kept moving. */
  drumAndBass: [
    ['i', 'i', 'VI', 'VII'],
    ['i', 'iv', 'VI', 'VII'],
    ['i', 'i', 'iv', 'i'],
    ['i', 'i', 'VI', 'iv']
  ],
  /** Moody and singable, for the pads of a liquid drop. */
  liquidDrumAndBass: [
    ['i', 'VI', 'III', 'VII'],
    ['i', 'i', 'VI', 'VII'],
    ['i', 'iv', 'VI', 'VII'],
    ['VI', 'VII', 'i', 'i'],
    ['i', 'VII', 'VI', 'iv']
  ],
  /** Minor keys that keep reaching for their relative major: uplifting without sounding merry. */
  hardstyle: [
    ['VI', 'VII', 'i', 'i'],
    ['i', 'VI', 'III', 'VII'],
    ['VI', 'III', 'VII', 'i'],
    ['i', 'VII', 'VI', 'VII'],
    ['VI', 'iv', 'i', 'VII'],
    ['i', 'i', 'VI', 'VII'],
    ['i', 'iv', 'VI', 'VII']
  ],
  /** Dark and hypnotic: they stay on the minor tonic and never rest on the relative major. */
  trance: [
    ['i', 'i', 'VI', 'i'],
    ['i', 'i', 'iv', 'i'],
    ['i', 'i', 'VII', 'i'],
    ['i', 'i', 'iv', 'VI']
  ],
  /** Almost a drone: the tonic, and now and then the chord a step above or below it. For the Phrygian mode. */
  psytrance: [
    ['i', 'i', 'i', 'II'],
    ['i', 'i', 'i', 'i'],
    ['i', 'i', 'vii', 'i'],
    ['i', 'II', 'i', 'i']
  ],
  /** Minor chords next to each other, as when one sampled chord is played on several keys. */
  rallyHouse: [
    ['i', 'i', 'iv', 'iv'],
    ['i', 'iv', 'i', 'v'],
    ['i', 'VII', 'iv', 'i'],
    ['i', 'i', 'VI', 'v'],
    ['iv', 'i', 'iv', 'v']
  ],
  /** Two bars that go around and around, as a loop from an old record does. */
  hipHop: [
    ['i', 'iv'],
    ['i', 'VI'],
    ['i', 'VII', 'VI', 'v'],
    ['i', 'v', 'iv', 'v'],
    ['VI', 'v', 'i', 'i']
  ],
  /** Eight bars that lead back to the minor tonic by way of its dominant. */
  jazz: [
    ['iv7', 'VII7', 'IIImaj7', 'VImaj7', 'iio7', 'V7', 'i7', 'i7'],
    ['i7', 'VImaj7', 'iio7', 'V7', 'i7', 'VImaj7', 'iio7', 'V7'],
    ['i7', 'i7', 'iv7', 'iv7', 'iio7', 'V7', 'i7', 'V7'],
    ['i7', 'iv7', 'i7', 'i7', 'VI7', 'V7', 'i7', 'V7'],
    ['i7', 'VII7', 'VImaj7', 'V7', 'i7', 'VII7', 'VImaj7', 'V7']
  ],
  /** The minor fourth is the move that listeners liked best; to the seventh and back was mostly turned down. */
  techno: [
    ['i', 'iv', 'i', 'i'],
    ['i', 'i', 'iv', 'i'],
    ['i', 'i', 'VI', 'VII'],
    ['i', 'iv', 'i', 'VI']
  ]
};

/**
 * Turns Roman numerals into a timeline of chords.
 * @returns {Array<{beat:number, duration:number, chord:object}>}
 */
export function chordTimeline(key, romans, { startBeat = 0, beatsPerChord }) {
  return romans.map((roman, index) => ({
    beat: startBeat + index * beatsPerChord,
    duration: beatsPerChord,
    chord: parseRoman(roman, key)
  }));
}

/** The same chords as sevenths built from the notes of the key alone, whatever the mode. */
export function diatonicSevenths(timeline, key) {
  return timeline.map(entry => ({ ...entry, chord: diatonicSeventh(key, entry.chord.degree) }));
}

/** The chord sounding at the given beat. */
export function chordAt(timeline, beat) {
  let current = timeline[0];
  for (const entry of timeline) {
    if (entry.beat <= beat + 1e-6) {
      current = entry;
    } else {
      break;
    }
  }
  return current.chord;
}

/** The notes of the voiced chord that sounds at a beat. */
export function notesAt(voicings, beat) {
  return voicings.find(entry => beat < entry.beat + entry.duration).notes;
}

/** Voices every chord of a timeline with smooth voice leading. */
export function voiceTimeline(timeline, range) {
  let previous = null;
  return timeline.map(entry => {
    const notes = voiceChord(entry.chord, { ...range, previous });
    previous = notes;
    return { ...entry, notes };
  });
}
