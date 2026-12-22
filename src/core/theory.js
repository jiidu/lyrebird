/* Music theory: notes, keys, scales, chords and voice leading. Pure functions, no audio. */

import { mod } from './units.js';

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const NATURAL_PITCH_CLASSES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Concert pitch: A4 is MIDI note 69 at 440 Hz. */
const A4_MIDI = 69;
const A4_FREQUENCY = 440;
const SEMITONES_PER_OCTAVE = 12;

export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10]
};

export function midiToFrequency(midi) {
  return A4_FREQUENCY * Math.pow(2, (midi - A4_MIDI) / SEMITONES_PER_OCTAVE);
}

/** 'C#' or 'Db' to a pitch class 0–11. */
export function pitchClassOf(name) {
  const match = /^([A-Ga-g])([#b]*)$/.exec(String(name).trim());
  if (!match) {
    throw new Error(`Not a note name: ${name}`);
  }
  return mod(NATURAL_PITCH_CLASSES[match[1].toUpperCase()] + accidentalOffset(match[2]), SEMITONES_PER_OCTAVE);
}

function accidentalOffset(accidentals) {
  let offset = 0;
  for (const symbol of accidentals) {
    offset += symbol === '#' ? 1 : -1;
  }
  return offset;
}

/** 'C4' (middle C, 60), 'F#3' or a MIDI number to a MIDI number. */
export function noteToMidi(note) {
  if (typeof note === 'number') {
    return note;
  }
  const match = /^([A-Ga-g])([#b]*)(-?\d+)$/.exec(String(note).trim());
  if (!match) {
    throw new Error(`Not a note: ${note}`);
  }
  const octave = Number(match[3]);
  return (
    (octave + 1) * SEMITONES_PER_OCTAVE + NATURAL_PITCH_CLASSES[match[1].toUpperCase()] + accidentalOffset(match[2])
  );
}

export function midiToNoteName(midi) {
  const octave = Math.floor(midi / SEMITONES_PER_OCTAVE) - 1;
  return NOTE_NAMES[mod(midi, SEMITONES_PER_OCTAVE)] + octave;
}

/**
 * A key: tonic and mode. Melodies work in scale indices (0 = tonic of octave 4, 7 = an octave up in a
 * seven-note scale), which keeps stepwise motion and transpositions inside the key.
 */
export function createKey(tonic, mode = 'major') {
  const intervals = SCALES[mode];
  if (!intervals) {
    throw new Error(`Unknown mode: ${mode}. Known modes: ${Object.keys(SCALES).join(', ')}`);
  }
  const tonicPc = typeof tonic === 'number' ? mod(tonic, SEMITONES_PER_OCTAVE) : pitchClassOf(tonic);
  return Object.freeze({ tonicPc, mode, intervals, name: `${NOTE_NAMES[tonicPc]} ${mode}` });
}

const MIDDLE_OCTAVE = 4;

export function scaleIndexToMidi(key, index) {
  const length = key.intervals.length;
  const degree = mod(index, length);
  const octave = Math.floor(index / length);
  return (
    (MIDDLE_OCTAVE + 1) * SEMITONES_PER_OCTAVE + key.tonicPc + key.intervals[degree] + SEMITONES_PER_OCTAVE * octave
  );
}

/** The highest scale index whose pitch is at or below midi. */
export function midiToScaleIndex(key, midi) {
  let index = Math.floor(((midi - 60) / SEMITONES_PER_OCTAVE) * key.intervals.length) - key.intervals.length;
  while (scaleIndexToMidi(key, index + 1) <= midi) {
    index++;
  }
  while (scaleIndexToMidi(key, index) > midi) {
    index--;
  }
  return index;
}

export function isInKey(key, midi) {
  return key.intervals.includes(mod(midi - key.tonicPc, SEMITONES_PER_OCTAVE));
}

const ROMAN_NUMERALS = ['vii', 'iii', 'vi', 'iv', 'ii', 'v', 'i'];
const ROMAN_DEGREES = { i: 0, ii: 1, iii: 2, iv: 3, v: 4, vi: 5, vii: 6 };
const TRIADS = { major: [0, 4, 7], minor: [0, 3, 7], diminished: [0, 3, 6], augmented: [0, 4, 8] };
const ROMAN_PATTERN = /^(b|#)?(vii|iii|vi|iv|ii|v|i)(o|\+)?(maj9|maj7|11|13|7|9|sus2|sus4|add9|6)?$/i;

/**
 * Parses a Roman numeral chord in a key. Roots come from the key's own scale (in A minor 'VII' is G),
 * case gives the quality (V is major, v minor), 'o' diminished and '+' augmented.
 * Suffixes: 7, maj7, 9, maj9, 11, 13, 6, add9, sus2, sus4.
 */
export function parseRoman(symbol, key) {
  const match = ROMAN_PATTERN.exec(String(symbol).trim());
  if (!match || !ROMAN_NUMERALS.includes(match[2].toLowerCase())) {
    throw new Error(`Not a Roman numeral chord: ${symbol}`);
  }
  const [, accidental, numeral, qualityMark, extension] = match;
  const degree = ROMAN_DEGREES[numeral.toLowerCase()];
  const isUpper = numeral === numeral.toUpperCase();
  const quality = qualityMark === 'o' ? 'diminished' : qualityMark === '+' ? 'augmented' : isUpper ? 'major' : 'minor';
  const rootPc = mod(key.tonicPc + key.intervals[degree] + accidentalOffset(accidental ?? ''), SEMITONES_PER_OCTAVE);
  const intervals = chordIntervals(quality, extension);
  return {
    symbol,
    degree,
    rootPc,
    quality,
    intervals,
    pitchClasses: unique(intervals.map(interval => mod(rootPc + interval, SEMITONES_PER_OCTAVE)))
  };
}

/** The seventh chord that stacks thirds of the key's own scale on a degree (0 is the tonic). */
export function diatonicSeventh(key, degree) {
  const rootMidi = scaleIndexToMidi(key, degree);
  const intervals = [0, 2, 4, 6].map(step => scaleIndexToMidi(key, degree + step) - rootMidi);
  const rootPc = mod(rootMidi, SEMITONES_PER_OCTAVE);
  return {
    symbol: `${degree + 1}7`,
    degree,
    rootPc,
    quality: intervals[1] === TRIADS.major[1] ? 'major' : 'minor',
    intervals,
    pitchClasses: intervals.map(interval => mod(rootPc + interval, SEMITONES_PER_OCTAVE))
  };
}

function chordIntervals(quality, extension) {
  const triad = [...TRIADS[quality]];
  // 'V7' is a dominant seventh, 'ii7' a minor seventh and 'viio7' half-diminished: all use the minor seventh.
  const minorSeventh = 10;
  switch (extension) {
    case '7':
      return [...triad, minorSeventh];
    case 'maj7':
      return [...triad, 11];
    case '9':
      return [...triad, minorSeventh, 14];
    case 'maj9':
      return [...triad, 11, 14];
    case '11':
      return [...triad, minorSeventh, 14, 17];
    case '13':
      return [...triad, minorSeventh, 14, 21];
    case '6':
      return [...triad, 9];
    case 'add9':
      return [...triad, 14];
    case 'sus2':
      return [0, 2, 7];
    case 'sus4':
      return [0, 5, 7];
    default:
      return triad;
  }
}

function unique(values) {
  return [...new Set(values)];
}

export function chordContains(chord, midi) {
  return chord.pitchClasses.includes(mod(midi, SEMITONES_PER_OCTAVE));
}

/** The pitch of the chord root in the given octave (C4 = octave 4). */
export function chordRootMidi(chord, octave) {
  return (octave + 1) * SEMITONES_PER_OCTAVE + chord.rootPc;
}

/** All chord tones between low and high, ascending. */
export function chordTonesInRange(chord, low, high) {
  const tones = [];
  for (let midi = low; midi <= high; midi++) {
    if (chordContains(chord, midi)) {
      tones.push(midi);
    }
  }
  return tones;
}

/**
 * Voices a chord inside [low, high] with as little movement as possible from the previous voicing,
 * so chord changes sound connected instead of jumping around.
 */
export function voiceChord(chord, { low, high, voices = 4, previous = null }) {
  if (high - low < SEMITONES_PER_OCTAVE) {
    throw new Error(`A voicing range needs at least an octave (got ${low}–${high})`);
  }
  const candidates = voicingCandidates(chord, low, high, voices);
  if (candidates.length === 0) {
    // Wide chords (add9, 9ths) may not fit in close position: fold the outer tones into the range instead.
    candidates.push(foldIntoRange(chord, low, high, voices));
  }
  const center = (low + high) / 2;
  let best = candidates[0];
  let bestCost = Infinity;
  for (const candidate of candidates) {
    const cost =
      previous && previous.length === candidate.length
        ? candidate.reduce((sum, midi, index) => sum + Math.abs(midi - previous[index]), 0)
        : Math.abs(average(candidate) - center) * candidate.length;
    if (cost < bestCost) {
      bestCost = cost;
      best = candidate;
    }
  }
  return best;
}

function voicingCandidates(chord, low, high, voices) {
  // Chord tones in stacking order (root, third, fifth, seventh...). Each inversion is stacked in close
  // position and, when more voices are asked than the chord has tones, continues upwards from its lowest tone.
  const tones = chord.intervals.map(interval => mod(chord.rootPc + interval, SEMITONES_PER_OCTAVE));
  const candidates = [];
  for (let inversion = 0; inversion < tones.length; inversion++) {
    const inverted = [...tones.slice(inversion), ...tones.slice(0, inversion)];
    const rotated = Array.from({ length: voices }, (_, index) => inverted[index % inverted.length]);
    for (let start = low; start < low + SEMITONES_PER_OCTAVE; start++) {
      if (mod(start, SEMITONES_PER_OCTAVE) !== rotated[0]) {
        continue;
      }
      const voicing = stackUpwards(start, rotated);
      if (voicing[voicing.length - 1] <= high) {
        candidates.push(voicing);
        const octaveUp = voicing.map(midi => midi + SEMITONES_PER_OCTAVE);
        if (octaveUp[octaveUp.length - 1] <= high) {
          candidates.push(octaveUp);
        }
      }
    }
  }
  return candidates;
}

function foldIntoRange(chord, low, high, voices) {
  const notes = new Set();
  for (const interval of chord.intervals.slice(0, voices)) {
    let midi = low + mod(chord.rootPc + interval - low, SEMITONES_PER_OCTAVE);
    while (midi > high) {
      midi -= SEMITONES_PER_OCTAVE;
    }
    notes.add(midi);
  }
  return [...notes].sort((first, second) => first - second);
}

function stackUpwards(start, pitchClasses) {
  const voicing = [start];
  for (let index = 1; index < pitchClasses.length; index++) {
    let midi = voicing[index - 1] + 1;
    while (mod(midi, SEMITONES_PER_OCTAVE) !== pitchClasses[index]) {
      midi++;
    }
    voicing.push(midi);
  }
  return voicing;
}

function average(values) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}
