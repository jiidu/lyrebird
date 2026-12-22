/* Chord progressions: genre libraries, functional harmony for classical music, and chord timelines. */

import { parseRoman, voiceChord } from '../core/theory.js';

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
  /** Jazz-fusion: ii–V–I chains, the "Just the Two of Us" turnaround, stepwise major-seventh movement. */
  fusion: [
    ['ii9', 'V13', 'Imaj9', 'vi9'],
    ['IVmaj7', 'III7', 'vi9', 'I7'],
    ['Imaj9', 'vi9', 'ii9', 'V13'],
    ['IVmaj9', 'iii7', 'ii9', 'Imaj9'],
    ['vi9', 'ii9', 'V13', 'Imaj9']
  ],
  breakbeat: [
    ['i', 'i', 'VI', 'VII'],
    ['i', 'iv', 'i', 'VII'],
    ['i', 'VII', 'VI', 'v'],
    ['i', 'i', 'iv', 'v']
  ],
  liquid: [
    ['i9', 'VImaj7', 'iv9', 'v7'],
    ['VImaj9', 'v7', 'i9', 'i9'],
    ['i9', 'iv9', 'VII', 'IIImaj7'],
    ['iv9', 'v7', 'IIImaj7', 'VImaj7']
  ],
  chiptuneMajor: [
    ['I', 'V', 'vi', 'IV'],
    ['I', 'IV', 'V', 'I'],
    ['vi', 'IV', 'I', 'V'],
    ['I', 'vi', 'IV', 'V']
  ],
  chiptuneMinor: [
    ['i', 'VI', 'VII', 'i'],
    ['i', 'iv', 'VII', 'III'],
    ['i', 'VII', 'VI', 'V'],
    ['VI', 'VII', 'i', 'i']
  ]
};

/*
 * Functional harmony: tonic chords lead to subdominants or dominants, subdominants to dominants,
 * dominants back to the tonic. Weights say how likely each move is; this is what makes a classical
 * progression sound purposeful instead of random.
 */
const FUNCTIONAL_MOVES = {
  major: {
    I: { IV: 3, ii: 2, vi: 2, V: 2, iii: 0.5 },
    ii: { V: 4, viio: 1 },
    iii: { vi: 3, IV: 2 },
    IV: { V: 3, ii: 1.5, I: 1 },
    V: { I: 4, vi: 1.5 },
    vi: { ii: 3, IV: 3, V: 1 },
    viio: { I: 3 }
  },
  minor: {
    i: { iv: 3, iio: 1, VI: 2.5, V: 2, III: 1 },
    iio: { V: 4 },
    III: { VI: 3, iv: 2 },
    iv: { V: 3, i: 1, VII: 1 },
    V: { i: 4, VI: 1.5 },
    VI: { iv: 2, iio: 2, V: 2 },
    VII: { III: 3, i: 1 }
  }
};

/**
 * A classical phrase progression ending in a cadence.
 * @param {object} random
 * @param {{length:number, mode:'major'|'minor', cadence:'authentic'|'half'|'plagal'}} options
 * @returns {string[]} Roman numerals, one per harmonic slot.
 */
export function functionalProgression(random, { length, mode, cadence }) {
  const moves = FUNCTIONAL_MOVES[mode === 'major' ? 'major' : 'minor'];
  const tonic = mode === 'major' ? 'I' : 'i';
  const subdominant = mode === 'major' ? 'IV' : 'iv';
  const ending = {
    // Uppercase V is major in minor keys too (the raised leading tone of harmonic minor).
    authentic: ['V7', tonic],
    half: [subdominant, 'V'],
    plagal: [subdominant, tonic]
  }[cadence];
  if (!ending) {
    throw new Error(`Unknown cadence: ${cadence}`);
  }
  const progression = [tonic];
  while (progression.length < length - ending.length) {
    const options = moves[progression[progression.length - 1]] ?? moves[tonic];
    const names = Object.keys(options);
    progression.push(
      random.weighted(
        names,
        names.map(name => options[name])
      )
    );
  }
  // Approach the cadence from a chord that leads into it smoothly.
  if (cadence === 'authentic' && progression.length > 1 && progression[progression.length - 1].startsWith('V')) {
    progression[progression.length - 1] = subdominant;
  }
  return [...progression, ...ending].slice(0, length);
}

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
