/* Chord progressions: genre libraries, chord timelines and voicings. */

import { diatonicSeventh, parseRoman, voiceChord } from '../core/theory.js';

/**
 * Proven progressions per genre, one chord per entry. Each loops naturally (the last chord leads back
 * to the first).
 */
export const PROGRESSIONS = {
  trance: [
    ['i', 'VI', 'III', 'VII'],
    ['VI', 'VII', 'i', 'i'],
    ['i', 'iv', 'VI', 'V'],
    ['i', 'VII', 'VI', 'VII'],
    ['VI', 'III', 'VII', 'i'],
    ['i', 'VI', 'iv', 'V']
  ],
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
  techno: [
    ['i', 'i', 'VII', 'i'],
    ['i', 'VI', 'i', 'VII'],
    ['i', 'iv', 'i', 'i'],
    ['i', 'i', 'VI', 'VII']
  ],
  houseMinor: [
    ['i9', 'iv9', 'i9', 'iv9'],
    ['i7', 'VImaj7', 'iv7', 'v7'],
    ['i9', 'VII', 'VImaj7', 'v7'],
    ['iv9', 'v7', 'i9', 'i9']
  ],
  houseMajor: [
    ['ii7', 'V7', 'Imaj7', 'vi7'],
    ['Imaj7', 'vi7', 'ii7', 'V7'],
    ['IVmaj7', 'iii7', 'ii7', 'Imaj7'],
    ['vi7', 'ii7', 'V7', 'Imaj7']
  ],
  ambient: [
    ['Imaj7', 'IVmaj7', 'vi7', 'IVmaj7'],
    ['Iadd9', 'V', 'vi7', 'IVmaj7'],
    ['IVmaj9', 'Imaj7', 'vi7', 'V'],
    ['Imaj7', 'iii7', 'IVmaj7', 'IVmaj7']
  ],
  ambientHouse: [
    ['Imaj9', 'IVmaj9', 'Imaj9', 'IVmaj9'],
    ['vi9', 'IVmaj7', 'Imaj7', 'V'],
    ['IVmaj9', 'iii7', 'ii9', 'Imaj7'],
    ['Imaj7', 'iii7', 'vi9', 'IVmaj9']
  ],
  /** Dorian vamps and minor-seventh loops: funky, driving, never resolving too hard. */
  rallyHouse: [
    ['i7', 'IV7', 'i7', 'IV7'],
    ['i7', 'VII', 'IV', 'i7'],
    ['i9', 'i9', 'IV9', 'v7'],
    ['i7', 'III', 'IV7', 'VII']
  ],
  breakbeat: [
    ['i', 'i', 'VI', 'VII'],
    ['i', 'iv', 'i', 'VII'],
    ['i', 'VII', 'VI', 'v'],
    ['i', 'i', 'iv', 'v']
  ],
  /** Atmospheric jungle: slow minor-ninth and major-seventh movement, one chord every four bars. */
  ambientDnb: [
    ['i9', 'VImaj7', 'i9', 'VImaj7'],
    ['i9', 'iv9', 'VImaj7', 'v7'],
    ['i9', 'IIImaj7', 'VImaj7', 'iv9'],
    ['iv9', 'i9', 'VImaj7', 'VII']
  ],
  /** Dark, driving minor loops for rally themes: no major turnarounds, the tension stays. */
  rallyTheme: [
    ['i', 'i', 'VI', 'VII'],
    ['i', 'VI', 'iv', 'V'],
    ['i', 'VII', 'VI', 'VII'],
    ['i', 'iv', 'VI', 'v']
  ],
  liquid: [
    ['i9', 'VImaj7', 'iv9', 'v7'],
    ['VImaj9', 'v7', 'i9', 'i9'],
    ['i9', 'iv9', 'VII', 'IIImaj7'],
    ['iv9', 'v7', 'IIImaj7', 'VImaj7']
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

/**
 * A jazz pianist's rootless voicing: drops the root (the bass plays it) and the fifth (adds little), so
 * the hands play the colourful thirds, sevenths, ninths and thirteenths. Triads are left whole.
 */
export function rootless(chord) {
  if (chord.intervals.length < 4) {
    return chord;
  }
  const colour = chord.intervals.filter(interval => interval % 12 !== 0 && interval !== 7);
  return { ...chord, intervals: colour };
}

/** Voices every chord of a timeline with smooth voice leading. */
export function voiceTimeline(timeline, { rootlessVoicings = false, ...range }) {
  let previous = null;
  return timeline.map(entry => {
    const chord = rootlessVoicings ? rootless(entry.chord) : entry.chord;
    const notes = voiceChord(chord, { ...range, previous });
    previous = notes;
    return { ...entry, notes };
  });
}
