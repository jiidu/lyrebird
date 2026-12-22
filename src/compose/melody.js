/*
 * Melody generator. Melodies are built the way composers build them, not as random notes:
 *  - Phrases follow a plan of motifs: 'A B A* half-cadence | A B C full-cadence' (a classical period).
 *    Repeating a motif makes the tune memorable; the contrasting bars and cadences keep it from looping
 *    in the listener's head in an irritating way.
 *  - Notes on strong beats are chord tones, so the melody always fits the harmony; weak beats can pass
 *    through other scale tones.
 *  - Motion is mostly stepwise; a leap is followed by a step back (gap-fill), repeated notes and trills
 *    are limited, and each phrase rises to a high point and settles down (an arch contour).
 *  - Phrases end with cadences: on the 5th or the 2nd for a "question", on the tonic for an "answer".
 * Pitches are scale indices (see core/theory.js), so transposing a motif keeps it in key.
 */

import { scaleIndexToMidi, midiToScaleIndex, chordContains, isInKey } from '../core/theory.js';
import { chordAt } from './harmony.js';
import { mod } from '../core/units.js';

const SCALE_LENGTH = 7;

/**
 * Rhythm cells: a weighted choice of note patterns spanning one or more beats. Notes are
 * [offset in beats, duration in beats]. A bar's rhythm is a sequence of cells.
 */
export const RHYTHM_STYLES = {
  classical: {
    legato: 0.92,
    cells: [
      { weight: 4, span: 1, notes: [[0, 1]] },
      {
        weight: 4,
        span: 1,
        notes: [
          [0, 0.5],
          [0.5, 0.5]
        ]
      },
      {
        weight: 2,
        span: 2,
        notes: [
          [0, 1.5],
          [1.5, 0.5]
        ]
      },
      {
        weight: 1.5,
        span: 1,
        notes: [
          [0, 0.75],
          [0.75, 0.25]
        ]
      },
      {
        weight: 1,
        span: 1,
        notes: [
          [0, 0.25],
          [0.25, 0.25],
          [0.5, 0.5]
        ]
      },
      { weight: 1.5, span: 2, notes: [[0, 2]] }
    ],
    cadences: [
      [
        [0, 1],
        [1, 1],
        [2, 2]
      ],
      [
        [0, 0.5],
        [0.5, 0.5],
        [1, 1],
        [2, 2]
      ],
      [
        [0, 1.5],
        [1.5, 0.5],
        [2, 2]
      ],
      [
        [0, 2],
        [2, 2]
      ]
    ]
  },
  trance: {
    legato: 0.9,
    cells: [
      {
        weight: 4,
        span: 2,
        notes: [
          [0, 0.75],
          [0.75, 0.75],
          [1.5, 0.5]
        ]
      },
      {
        weight: 2,
        span: 1,
        notes: [
          [0, 0.5],
          [0.5, 0.5]
        ]
      },
      {
        weight: 2,
        span: 2,
        notes: [
          [0, 1.5],
          [1.5, 0.5]
        ]
      },
      { weight: 1.5, span: 1, notes: [[0, 1]] },
      { weight: 1, span: 1, notes: [[0.5, 0.5]] },
      {
        weight: 1,
        span: 1,
        notes: [
          [0, 0.25],
          [0.25, 0.25],
          [0.5, 0.5]
        ]
      },
      {
        weight: 1,
        span: 2,
        notes: [
          [0, 0.5],
          [0.5, 1],
          [1.5, 0.5]
        ]
      }
    ],
    cadences: [
      [
        [0, 0.75],
        [0.75, 0.75],
        [1.5, 2.5]
      ],
      [
        [0, 0.5],
        [0.5, 0.5],
        [1, 3]
      ],
      [
        [0, 1],
        [1, 3]
      ]
    ]
  },
  house: {
    legato: 0.8,
    cells: [
      { weight: 3, span: 1, notes: [[0.5, 0.5]] },
      {
        weight: 2,
        span: 2,
        notes: [
          [0, 0.75],
          [0.75, 0.75],
          [1.5, 0.5]
        ]
      },
      {
        weight: 2,
        span: 1,
        notes: [
          [0.25, 0.5],
          [0.75, 0.25]
        ]
      },
      {
        weight: 2,
        span: 1,
        notes: [
          [0, 0.5],
          [0.5, 0.5]
        ]
      },
      {
        weight: 1.5,
        span: 2,
        notes: [
          [0, 0.5],
          [0.75, 1.25]
        ]
      },
      { weight: 1, span: 1, notes: [] }
    ],
    cadences: [
      [
        [0, 0.5],
        [0.75, 0.75],
        [1.5, 2]
      ],
      [
        [0.5, 0.5],
        [1, 3]
      ],
      [
        [0, 0.75],
        [0.75, 0.75],
        [1.5, 2.5]
      ]
    ]
  },
  ambient: {
    legato: 1,
    cells: [
      { weight: 3, span: 2, notes: [[0, 2]] },
      {
        weight: 2,
        span: 4,
        notes: [
          [0, 3],
          [3, 1]
        ]
      },
      {
        weight: 2,
        span: 4,
        notes: [
          [0, 1],
          [1, 3]
        ]
      },
      {
        weight: 1,
        span: 2,
        notes: [
          [0, 1],
          [1, 1]
        ]
      },
      { weight: 1, span: 1, notes: [[0, 1]] },
      { weight: 1, span: 2, notes: [] }
    ],
    cadences: [
      [[0, 4]],
      [
        [0, 2],
        [2, 2]
      ],
      [
        [0, 1],
        [1, 3]
      ]
    ]
  },
  /** Jazz-fusion: anticipations (notes pushed an eighth early), 16th runs and held notes to breathe. */
  fusion: {
    legato: 0.9,
    cells: [
      {
        weight: 3,
        span: 2,
        notes: [
          [0, 0.5],
          [0.5, 1],
          [1.5, 0.5]
        ]
      },
      {
        weight: 2,
        span: 1,
        notes: [
          [0, 0.25],
          [0.25, 0.25],
          [0.5, 0.25],
          [0.75, 0.25]
        ]
      },
      {
        weight: 2,
        span: 2,
        notes: [
          [0, 1.5],
          [1.5, 0.5]
        ]
      },
      {
        weight: 2,
        span: 1,
        notes: [
          [0, 0.75],
          [0.75, 0.25]
        ]
      },
      { weight: 1.5, span: 2, notes: [[0.5, 1.5]] },
      {
        weight: 1.5,
        span: 1,
        notes: [
          [0, 0.5],
          [0.5, 0.5]
        ]
      },
      { weight: 1, span: 2, notes: [[0, 2]] }
    ],
    cadences: [
      [
        [0, 0.5],
        [0.5, 0.5],
        [1, 0.5],
        [1.5, 2.5]
      ],
      [
        [0, 0.75],
        [0.75, 0.75],
        [1.5, 2.5]
      ],
      [
        [0, 1],
        [1, 3]
      ]
    ]
  },
  /** Liquid drum & bass: long floating notes over the fast drums, with short 16th pickups into them. */
  liquid: {
    legato: 0.95,
    cells: [
      { weight: 3, span: 2, notes: [[0, 2]] },
      {
        weight: 2,
        span: 2,
        notes: [
          [0, 1.5],
          [1.5, 0.25],
          [1.75, 0.25]
        ]
      },
      {
        weight: 2,
        span: 2,
        notes: [
          [0, 1],
          [1, 1]
        ]
      },
      {
        weight: 1.5,
        span: 1,
        notes: [
          [0, 0.75],
          [0.75, 0.25]
        ]
      },
      { weight: 1, span: 1, notes: [[0, 1]] },
      { weight: 1, span: 2, notes: [[0.5, 1.5]] }
    ],
    cadences: [
      [[0, 4]],
      [
        [0, 0.75],
        [0.75, 0.25],
        [1, 3]
      ],
      [
        [0, 2],
        [2, 2]
      ]
    ]
  },
  chiptune: {
    legato: 0.82,
    cells: [
      {
        weight: 3,
        span: 1,
        notes: [
          [0, 0.5],
          [0.5, 0.5]
        ]
      },
      {
        weight: 2,
        span: 2,
        notes: [
          [0, 0.75],
          [0.75, 0.75],
          [1.5, 0.5]
        ]
      },
      { weight: 2, span: 1, notes: [[0, 1]] },
      {
        weight: 1.5,
        span: 1,
        notes: [
          [0, 0.25],
          [0.25, 0.25],
          [0.5, 0.5]
        ]
      },
      {
        weight: 1,
        span: 1,
        notes: [
          [0, 0.5],
          [0.5, 0.25],
          [0.75, 0.25]
        ]
      },
      {
        weight: 1,
        span: 2,
        notes: [
          [0, 1.5],
          [1.5, 0.5]
        ]
      }
    ],
    cadences: [
      [
        [0, 0.5],
        [0.5, 0.5],
        [1, 1],
        [2, 2]
      ],
      [
        [0, 1],
        [1, 1],
        [2, 2]
      ],
      [
        [0, 0.75],
        [0.75, 0.75],
        [1.5, 2.5]
      ]
    ]
  }
};

/** Cadence rhythms for bars of three beats (waltzes), shared by every style. */
const TRIPLE_METER_CADENCES = [
  [
    [0, 1],
    [1, 2]
  ],
  [
    [0, 0.5],
    [0.5, 0.5],
    [1, 2]
  ],
  [[0, 3]]
];

/** Weighted melodic steps in scale degrees: mostly steps, some thirds, few larger leaps. */
const STEP_WEIGHTS = { 0: 0.7, 1: 3, 2: 1.4, 3: 0.5, 4: 0.3, 5: 0.12 };
const LEAP_SIZE = 3;
const MAX_REPEATED_NOTES = 2;
const ARCH_HEIGHT_STEPS = 3;
const MIN_NOTES_PER_MOTIF = 2;
const RHYTHM_ATTEMPTS = 12;

/** The motif plan for a phrase of the given length; '*' marks a sequence (motif moved to fit a new chord). */
export function phrasePlan(bars) {
  if (bars <= 4) {
    return ['A', 'B', 'A*', 'END'].slice(-bars);
  }
  if (bars === 8) {
    return ['A', 'B', 'A*', 'HALF', 'A', 'B', 'C', 'END'];
  }
  if (bars === 16) {
    return ['A', 'B', 'A*', 'C', 'A', 'B', 'D', 'HALF', 'A', 'B', 'A*', 'C', 'E', 'F', 'E*', 'END'];
  }
  const plan = [];
  for (let unit = 0; unit < Math.ceil(bars / 4); unit++) {
    const isLast = unit === Math.ceil(bars / 4) - 1;
    plan.push('A', 'B', 'A*', isLast ? 'END' : unit % 2 === 0 ? 'HALF' : 'C');
  }
  return plan.slice(0, bars);
}

/**
 * Generates a melody.
 * @param {object} random Seeded random generator.
 * @param {object} options
 * @param {object} options.key
 * @param {Array} options.timeline Chord timeline (see harmony.js) covering the phrase.
 * @param {number} options.startBeat
 * @param {number} options.bars
 * @param {number} [options.beatsPerBar]
 * @param {string} [options.style] A key of RHYTHM_STYLES.
 * @param {{low:number, high:number}} options.range MIDI range.
 * @param {number} [options.velocity] Base velocity.
 * @returns {Array<{beat:number, duration:number, midi:number, velocity:number, index:number}>}
 */
export function generateMelody(
  random,
  { key, timeline, startBeat, bars, beatsPerBar = 4, style = 'classical', range, velocity = 0.75 }
) {
  const rhythmStyle = RHYTHM_STYLES[style];
  if (!rhythmStyle) {
    throw new Error(`Unknown melody style: ${style}`);
  }
  const context = {
    random,
    key,
    timeline,
    beatsPerBar,
    rhythmStyle,
    low: midiToScaleIndex(key, range.low) + 1,
    high: midiToScaleIndex(key, range.high),
    motifs: new Map(),
    notes: []
  };
  const plan = phrasePlan(bars);
  plan.forEach((symbol, bar) => {
    const barStart = startBeat + bar * beatsPerBar;
    const target = contourTarget(context, bar, plan.length);
    if (symbol === 'END' || symbol === 'HALF') {
      writeCadence(context, barStart, symbol);
    } else {
      writeMotif(context, barStart, symbol, target);
    }
  });
  foldWideLeaps(context.notes, range);
  return shapeDynamics(context.notes, startBeat, bars * beatsPerBar, velocity, random);
}

const SEMITONES_PER_OCTAVE = 12;

/**
 * The last safeguard of singable lines: a note more than an octave from the one before moves an octave
 * towards it, as long as it stays in range and the jump to the following note does not grow too wide.
 * Wide jumps can still appear where a motif's shape meets the edge of the range.
 */
function foldWideLeaps(notes, range) {
  for (let position = 1; position < notes.length; position++) {
    const leap = notes[position].midi - notes[position - 1].midi;
    if (Math.abs(leap) <= SEMITONES_PER_OCTAVE) {
      continue;
    }
    const direction = -Math.sign(leap);
    const midi = notes[position].midi + direction * SEMITONES_PER_OCTAVE;
    const next = notes[position + 1];
    const fitsRange = midi >= range.low && midi <= range.high;
    const nextStaysClose = !next || Math.abs(next.midi - midi) <= SEMITONES_PER_OCTAVE;
    if (fitsRange && nextStaysClose) {
      notes[position] = { ...notes[position], midi, index: notes[position].index + direction * SCALE_LENGTH };
    }
  }
}

/** An arch: the melody climbs towards the middle of the phrase and settles towards its end. */
function contourTarget(context, bar, bars) {
  const center = Math.round((context.low + context.high) / 2) - 1;
  const progress = (bar + 0.5) / bars;
  // The peak sits a little after the middle, where melodies usually place their climax.
  return center + ARCH_HEIGHT_STEPS * Math.sin(Math.PI * Math.pow(progress, 0.8));
}

function lastIndex(context, fallback) {
  const notes = context.notes;
  return notes.length > 0 ? notes[notes.length - 1].index : Math.round(fallback);
}

function writeMotif(context, barStart, symbol, target) {
  const name = symbol.replace('*', '');
  const existing = context.motifs.get(name);
  if (existing) {
    realizeMotif(context, existing, barStart, symbol.endsWith('*'));
    return;
  }
  const rhythm = buildBarRhythm(context);
  const indices = walk(context, rhythm, barStart, target);
  const steps = indices.slice(1).map((index, position) => index - indices[position]);
  context.motifs.set(name, {
    rhythm,
    steps,
    firstIndex: indices[0],
    firstChordRoot: chordAt(context.timeline, barStart).rootPc
  });
  pushNotes(context, rhythm, indices, barStart);
}

/**
 * Plays a known motif again. A plain repeat over the same chord is exact; over a different chord, or
 * for a sequence, the motif is moved so its first note is a chord tone, keeping its shape.
 */
function realizeMotif(context, motif, barStart, isSequence) {
  const chord = chordAt(context.timeline, barStart);
  let first = motif.firstIndex;
  if (
    isSequence ||
    chord.rootPc !== motif.firstChordRoot ||
    !isChordTone(context, first, barStart + motif.rhythm[0][0])
  ) {
    first = nearestChordTone(
      context,
      barStart + motif.rhythm[0][0],
      isSequence ? lastIndex(context, first) + 1 : first
    );
  }
  let indices = [first];
  for (const step of motif.steps) {
    indices.push(indices[indices.length - 1] + step);
  }
  indices = fitRange(context, indices);
  indices = indices.map((index, position) => {
    const [offset, duration] = motif.rhythm[position];
    return isStrong(context, offset, duration) ? snapToChordTone(context, index, barStart + offset) : index;
  });
  pushNotes(context, motif.rhythm, indices, barStart);
}

/** How much a note outside the range counts against an octave shift, per scale step outside. */
const OUT_OF_RANGE_PENALTY = 2;
/** How much an octave shift's jump from the previous note counts against it, per scale step. */
const ENTRY_LEAP_PENALTY = 0.5;
/**
 * Entries wider than a seventh (6 scale steps) cost far more: snapping to a chord tone can add another
 * step, and a jump past the octave sounds like a different voice, not a melody.
 */
const MAX_COMFORTABLE_ENTRY_STEPS = 6;
const WIDE_ENTRY_PENALTY = 10;

/**
 * Fits a figure into the range: picks the octave that keeps most of it inside without a big jump from
 * the previous note, then pulls any note still outside to the edge of the range. Shifting whole octaves
 * keeps the figure's shape; only a figure wider than the range gets its outer notes flattened.
 */
function fitRange(context, indices) {
  const previous = context.notes.length > 0 ? lastIndex(context, indices[0]) : indices[0];
  let best = indices;
  let bestCost = Infinity;
  for (let octaves = -3; octaves <= 3; octaves++) {
    const shifted = indices.map(index => index + octaves * SCALE_LENGTH);
    const outside = shifted.reduce((sum, index) => sum + Math.max(0, context.low - index, index - context.high), 0);
    const entryLeap = Math.abs(shifted[0] - previous);
    const wideness = Math.max(0, entryLeap - MAX_COMFORTABLE_ENTRY_STEPS);
    const cost = outside * OUT_OF_RANGE_PENALTY + entryLeap * ENTRY_LEAP_PENALTY + wideness * WIDE_ENTRY_PENALTY;
    if (cost < bestCost) {
      bestCost = cost;
      best = shifted;
    }
  }
  return best.map(index => Math.max(context.low, Math.min(context.high, index)));
}

function buildBarRhythm(context) {
  const { random, rhythmStyle, beatsPerBar } = context;
  let best = [];
  for (let attempt = 0; attempt < RHYTHM_ATTEMPTS; attempt++) {
    const rhythm = [];
    let position = 0;
    while (position < beatsPerBar) {
      const remaining = beatsPerBar - position;
      const fitting = rhythmStyle.cells.filter(cell => cell.span <= remaining);
      const cell = random.weighted(
        fitting,
        fitting.map(option => option.weight)
      );
      for (const [offset, duration] of cell.notes) {
        rhythm.push([position + offset, duration]);
      }
      position += cell.span;
    }
    if (rhythm.length >= MIN_NOTES_PER_MOTIF) {
      return rhythm;
    }
    best = rhythm.length > best.length ? rhythm : best;
  }
  return best.length > 0 ? best : [[0, beatsPerBar]];
}

function isStrong(context, offset, duration) {
  const half = context.beatsPerBar % 2 === 0 ? context.beatsPerBar / 2 : null;
  return Math.abs(offset) < 1e-6 || (half !== null && Math.abs(offset - half) < 1e-6) || duration >= 1;
}

/** Random walk through the rhythm, following the melodic rules described at the top of the file. */
function walk(context, rhythm, barStart, target) {
  const { random } = context;
  const indices = [];
  let previous = lastIndex(context, target);
  const history = context.notes.slice(-3).map(note => note.index);
  rhythm.forEach(([offset, duration], position) => {
    const beat = barStart + offset;
    let index;
    if (position === 0 && context.notes.length === 0) {
      index = nearestChordTone(context, beat, target);
    } else {
      index = chooseStep(context, previous, history, target);
    }
    if (isStrong(context, offset, duration)) {
      index = snapToChordTone(context, index, beat, Math.sign(index - previous));
    }
    index = Math.max(context.low, Math.min(context.high, index));
    indices.push(index);
    history.push(index);
    previous = index;
  });
  return indices;
}

function chooseStep(context, previous, history, target) {
  const { random } = context;
  const lastMove = history.length >= 2 ? history[history.length - 1] - history[history.length - 2] : 0;
  const candidates = [];
  const weights = [];
  for (const [sizeText, baseWeight] of Object.entries(STEP_WEIGHTS)) {
    const size = Number(sizeText);
    for (const direction of size === 0 ? [0] : [-1, 1]) {
      const candidate = previous + size * direction;
      if (candidate < context.low || candidate > context.high) {
        continue;
      }
      let weight = baseWeight;
      // Gap-fill: after a leap, step back the other way.
      if (Math.abs(lastMove) >= LEAP_SIZE) {
        weight *= direction === -Math.sign(lastMove) && size <= 2 ? 4 : 0.1;
      }
      // Lean towards the contour target.
      const distanceBefore = Math.abs(previous - target);
      const distanceAfter = Math.abs(candidate - target);
      weight *= distanceAfter < distanceBefore ? 1.6 : distanceAfter > distanceBefore ? 0.7 : 1;
      if (size === 0 && repeatsTooMuch(history, candidate)) {
        weight = 0;
      }
      if (isTrill(history, candidate)) {
        weight *= 0.1;
      }
      candidates.push(candidate);
      weights.push(weight);
    }
  }
  return candidates.length > 0 ? random.weighted(candidates, weights) : previous;
}

function repeatsTooMuch(history, candidate) {
  const recent = history.slice(-MAX_REPEATED_NOTES);
  return recent.length === MAX_REPEATED_NOTES && recent.every(index => index === candidate);
}

/** a b a b: sounds like an ornament stuck on repeat. */
function isTrill(history, candidate) {
  if (history.length < 3) {
    return false;
  }
  const [first, second, third] = history.slice(-3);
  return first === third && second === candidate && first !== second;
}

/** The final bar of a phrase: a stepwise approach to the cadence note on a long, strong beat. */
function writeCadence(context, barStart, kind) {
  const { random, beatsPerBar } = context;
  const options = beatsPerBar === 3 ? TRIPLE_METER_CADENCES : context.rhythmStyle.cadences;
  const rhythm = random.pick(
    options.filter(option => option.every(([offset, duration]) => offset + duration <= beatsPerBar + 1e-6))
  );
  const lastBeat = barStart + rhythm[rhythm.length - 1][0];
  const previous = lastIndex(context, (context.low + context.high) / 2);
  const target = cadenceTarget(context, kind, lastBeat, previous);
  const indices = new Array(rhythm.length);
  indices[rhythm.length - 1] = target;
  // Fill backwards: each earlier note one step further from the target, coming from the side of the previous note.
  const approachFrom = previous === target ? 1 : Math.sign(previous - target);
  for (let position = rhythm.length - 2; position >= 0; position--) {
    indices[position] = indices[position + 1] + approachFrom;
  }
  // Approach notes that land on a strong beat still belong to the chord.
  for (let position = 0; position < rhythm.length - 1; position++) {
    const [offset, duration] = rhythm[position];
    if (isStrong(context, offset, duration)) {
      indices[position] = snapToChordTone(context, indices[position], barStart + offset, approachFrom);
    }
  }
  pushNotes(context, rhythm, fitRange(context, indices), barStart);
}

function cadenceTarget(context, kind, beat, previous) {
  if (kind === 'END') {
    // The tonic closest to where the melody is.
    const tonics = [];
    for (let index = context.low; index <= context.high; index++) {
      if (mod(index, SCALE_LENGTH) === 0) {
        tonics.push(index);
      }
    }
    return closest(tonics, previous) ?? nearestChordTone(context, beat, previous);
  }
  // A half cadence rests on the dominant chord: its root (5th degree) or fifth (2nd degree).
  const dominantTones = [];
  for (let index = context.low; index <= context.high; index++) {
    const degree = mod(index, SCALE_LENGTH);
    if ((degree === 4 || degree === 1) && isChordTone(context, index, beat)) {
      dominantTones.push(index);
    }
  }
  return closest(dominantTones, previous) ?? nearestChordTone(context, beat, previous);
}

function closest(values, reference) {
  if (values.length === 0) {
    return null;
  }
  return values.reduce((best, value) => (Math.abs(value - reference) < Math.abs(best - reference) ? value : best));
}

/** MIDI pitch of a scale index over a chord. In minor keys the 7th degree is raised over a major V chord. */
export function indexToMidi(key, index, chord) {
  const midi = scaleIndexToMidi(key, index);
  const isRaisedLeadingTone = !chordContains(chord, midi) && chordContains(chord, midi + 1) && !isInKey(key, midi + 1);
  return isRaisedLeadingTone ? midi + 1 : midi;
}

function isChordTone(context, index, beat) {
  const chord = chordAt(context.timeline, beat);
  return chordContains(chord, indexToMidi(context.key, index, chord));
}

function nearestChordTone(context, beat, reference) {
  const center = Math.round(reference);
  for (let distance = 0; distance <= SCALE_LENGTH; distance++) {
    for (const candidate of [center + distance, center - distance]) {
      if (candidate >= context.low && candidate <= context.high && isChordTone(context, candidate, beat)) {
        return candidate;
      }
    }
  }
  return Math.max(context.low, Math.min(context.high, center));
}

/** Moves a note to the nearest chord tone, preferring the direction the melody was already moving. */
function snapToChordTone(context, index, beat, preferredDirection = 0) {
  if (isChordTone(context, index, beat)) {
    return index;
  }
  const order = preferredDirection < 0 ? [-1, 1] : [1, -1];
  for (let distance = 1; distance <= 3; distance++) {
    for (const direction of order) {
      const candidate = index + direction * distance;
      if (candidate >= context.low && candidate <= context.high && isChordTone(context, candidate, beat)) {
        return candidate;
      }
    }
  }
  return index;
}

function pushNotes(context, rhythm, indices, barStart) {
  rhythm.forEach(([offset, duration], position) => {
    const beat = barStart + offset;
    const chord = chordAt(context.timeline, beat);
    context.notes.push({
      beat,
      duration: duration * context.rhythmStyle.legato,
      midi: indexToMidi(context.key, indices[position], chord),
      index: indices[position],
      strong: isStrong(context, offset, duration)
    });
  });
}

/** Velocity follows the phrase arch, accents strong beats and varies slightly, like a player breathing. */
function shapeDynamics(notes, startBeat, lengthBeats, baseVelocity, random) {
  return notes.map(note => {
    const progress = (note.beat - startBeat) / lengthBeats;
    const arch = 0.08 * Math.sin(Math.PI * progress);
    const accent = note.strong ? 0.06 : 0;
    const velocity = Math.min(1, Math.max(0.2, baseVelocity + arch + accent + random.float(-0.04, 0.04)));
    return { beat: note.beat, duration: note.duration, midi: note.midi, index: note.index, velocity };
  });
}

/**
 * Varies a melody for a later repeat: passing tones fill some thirds, so the tune is recognisably the
 * same but not identical. amount 0–1 is the share of eligible places that get ornamented.
 */
export function ornamentMelody(random, notes, { key, timeline, amount = 0.35 }) {
  const result = [];
  notes.forEach((note, position) => {
    const next = notes[position + 1];
    const canFill =
      next && Math.abs(next.index - note.index) === 2 && note.duration >= 0.45 && next.beat - note.beat >= 0.5;
    if (canFill && random.chance(amount)) {
      const gap = next.beat - note.beat;
      const passingIndex = (note.index + next.index) / 2;
      const passingBeat = note.beat + gap / 2;
      result.push({ ...note, duration: (gap / 2) * 0.9 });
      result.push({
        ...note,
        beat: passingBeat,
        duration: (gap / 2) * 0.9,
        index: passingIndex,
        midi: indexToMidi(key, passingIndex, chordAt(timeline, passingBeat)),
        velocity: note.velocity * 0.85
      });
    } else {
      result.push(note);
    }
  });
  return result;
}

/** Shifts a melody in time and pitch (octaves), e.g. to reuse a theme in another section or register. */
export function moveMelody(notes, { beats = 0, octaves = 0, velocityScale = 1 }) {
  return notes.map(note => ({
    ...note,
    beat: note.beat + beats,
    midi: note.midi + octaves * 12,
    index: note.index + octaves * SCALE_LENGTH,
    velocity: Math.min(1, note.velocity * velocityScale)
  }));
}
