/*
 * Learns how a jazz bass walks, from the bass notes that the Weimar Jazz Database gives for every beat of its solos:
 *   node tools/learn/jazz-bass.js
 * The model is a softmax regression: every note within an octave of the one before it gets a sum of weights, for its place
 * in the chord, its motion, its direction and its distance to the next root. The larger the sum, the likelier the note.
 */

import { DatabaseSync } from 'node:sqlite';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { mod } from '../../src/core/units.js';
import { LONGEST_LEAP, scoreOfStep } from '../../src/compose/walking-bass.js';

const DATASETS = process.env.LYREBIRD_DATASETS ?? join(homedir(), 'lyrebird-datasets');
const DATABASE = join(DATASETS, 'weimar', 'wjazzd.db');
const OUTPUT = new URL('../../src/learned/jazz-bass.js', import.meta.url);

const BEATS_PER_BAR = 4;
const SEMITONES_PER_OCTAVE = 12;
/** In beats per minute: slower basses play in two or embellish, faster ones repeat notes. */
const TEMPOS = { min: 100, max: 260 };
/**
 * The bass was transcribed by a machine. A recording is trusted when the root is heard on at least this share of the first
 * beats that bring a new chord, which a wrong octave does not hide but wrong notes do...
 */
const MIN_ROOTS = 0.5;
/** ...and when it walks: a bass that repeats more of its notes than this plays in two or on a pedal point. */
const MAX_REPEATS = 0.3;

const FOLDS = 5;
const ITERATIONS = 250;
const LEARNING_RATE = 0.4;
/** Keeps the weights of rare events small, in counts of examples. */
const REGULARIZATION = 5;
/** How often the rule of thumb is thought to be wrong. The best of these is used, which is fair to the rule. */
const RULE_ERRORS = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];

const NATURALS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const ACCIDENTALS = { b: -1, '#': 1 };

/** @returns {{rootPc:number, kind:string}|null} Null for a chord that has none of the four kinds. */
function parseChord(symbol) {
  const [, letter, accidental, type] = /^([A-G])([b#]?)([^/]*)/.exec(symbol) ?? [];
  const kind = letter && kindOf(type);
  return kind ? { rootPc: mod(NATURALS[letter] + (ACCIDENTALS[accidental] ?? 0), SEMITONES_PER_OCTAVE), kind } : null;
}

function kindOf(type) {
  if (/^(m7b5|o)/.test(type)) {
    return 'diminished';
  }
  if (type.startsWith('-')) {
    return 'minor';
  }
  if (/^(j|6|$)/.test(type)) {
    return 'major';
  }
  return /^7/.test(type) ? 'dominant' : null;
}

/** The recordings as bars of four bass notes under one chord, from bassists whose names are known. */
function readRecordings(database) {
  const solos = database
    .prepare(
      `select melid, lineup from solo_info join track_info using (trackid)
       where rhythmfeel = 'SWING' and signature = '4/4' and avgtempo between ? and ?`
    )
    .all(TEMPOS.min, TEMPOS.max);
  const beatsOf = database.prepare(
    'select bar, beat, chord, bass_pitch as midi from beats where melid = ? order by onset'
  );
  return solos.flatMap(({ melid, lineup }) => {
    const bassist = /([^;,(]+?)\s*\((?:[^)]*,\s*)?b\b[^)]*\)/.exec(lineup ?? '')?.[1].replaceAll(' ', '');
    const bars = bassist ? barsOf(beatsOf.all(melid)) : [];
    return isTrusted(bars) ? [{ bassist, bars }] : [];
  });
}

function barsOf(beats) {
  const bars = new Map();
  let chord = null;
  for (const { bar, beat, chord: symbol, midi } of beats) {
    if (symbol) {
      chord = parseChord(symbol);
    }
    if (!bars.has(bar)) {
      bars.set(bar, { bar, notes: [], chords: [] });
    }
    bars.get(bar).notes[beat - 1] = midi || null;
    bars.get(bar).chords[beat - 1] = chord;
  }
  return [...bars.values()].filter(({ notes, chords }) => notes.length === BEATS_PER_BAR && chords[0]);
}

const isSameChord = (one, other) => one?.rootPc === other?.rootPc && one?.kind === other?.kind;
const share = (items, isCounted) => items.filter(isCounted).length / items.length;

function isTrusted(bars) {
  const changes = bars.filter(
    ({ notes, chords }, index) => notes[0] && !isSameChord(chords[0], bars[index - 1]?.chords[0])
  );
  const steps = bars.flatMap(({ notes }) => notes.slice(1).map((midi, index) => midi - notes[index]));
  const isRoot = ({ notes, chords }) => mod(notes[0] - chords[0].rootPc, SEMITONES_PER_OCTAVE) === 0;
  return bars.length > 0 && share(changes, isRoot) >= MIN_ROOTS && share(steps, step => step === 0) <= MAX_REPEATS;
}

/** One example per note: what was known before it, and how far the bass then moved. */
function examplesOf({ bars }) {
  const examples = [];
  bars.forEach(({ bar, notes, chords }, index) => {
    const [before, after] = [bars[index - 1], bars[index + 1]];
    const isWhole = chords.every(chord => isSameChord(chord, chords[0]));
    if (!isWhole || before?.bar !== bar - 1 || after?.bar !== bar + 1) {
      return;
    }
    const line = [...before.notes.slice(-2), ...notes];
    notes.forEach((midi, beat) => {
      const [beforeLast, previous] = [line[beat], line[beat + 1]];
      if (!midi || !previous || !beforeLast || Math.abs(midi - previous) > LONGEST_LEAP) {
        return;
      }
      examples.push({
        step: midi - previous,
        previous,
        lastStep: previous - beforeLast,
        beat,
        chord: chords[0],
        nextRootPc: after.chords[0].rootPc,
        isNewChord: !isSameChord(before.chords.at(-1), chords[0]),
        barNotes: notes
      });
    });
  });
  return examples;
}

const STEPS = Array.from({ length: 2 * LONGEST_LEAP + 1 }, (_, index) => index - LONGEST_LEAP);

/** The probability of every step under the weights. */
function predict(weights, example) {
  const scores = STEPS.map(step => scoreOfStep(weights, example, step).score);
  const highest = Math.max(...scores);
  const likelihoods = scores.map(score => Math.exp(score - highest));
  const total = likelihoods.reduce((sum, likelihood) => sum + likelihood, 0);
  return likelihoods.map(likelihood => likelihood / total);
}

/** Gradient ascent on the likelihood of the steps, with AdaGrad so that rare events learn as fast as common ones. */
function train(examples) {
  // Names become places in arrays: looking them up in every iteration would take hours.
  const names = new Map();
  const placeOf = key => names.get(key) ?? names.set(key, names.size).get(key);
  const places = examples.map(example => STEPS.map(step => scoreOfStep({}, example, step).keys.map(placeOf)));
  const targets = examples.map(({ step }) => STEPS.indexOf(step));
  const [weights, squares] = [new Float64Array(names.size), new Float64Array(names.size)];
  const likelihoods = new Float64Array(STEPS.length);
  for (let iteration = 0; iteration < ITERATIONS; iteration++) {
    const gradient = weights.map(weight => -REGULARIZATION * weight);
    places.forEach((candidates, index) => {
      let total = 0;
      candidates.forEach((keys, candidate) => {
        likelihoods[candidate] = Math.exp(keys.reduce((sum, key) => sum + weights[key], 0));
        total += likelihoods[candidate];
      });
      candidates.forEach((keys, candidate) => {
        const error = (candidate === targets[index] ? 1 : 0) - likelihoods[candidate] / total;
        for (const key of keys) {
          gradient[key] += error;
        }
      });
    });
    gradient.forEach((slope, key) => {
      squares[key] += slope ** 2;
      weights[key] += (LEARNING_RATE * slope) / Math.sqrt(squares[key] + Number.EPSILON);
    });
  }
  return Object.fromEntries([...names].map(([name, key]) => [name, weights[key]]));
}

/** How likely the steps are by the rule that Lyrebird had: the root, two notes of the chord, and a semitone to the next root. */
function ruleProbability({ step, previous, beat, chord, nextRootPc, barNotes }) {
  const intervals = { minor: [3, 7, 10], major: [4, 7, 11], dominant: [4, 7, 10], diminished: [3, 6, 10] }[chord.kind];
  const pitchClass = mod(previous + step - chord.rootPc, SEMITONES_PER_OCTAVE);
  const [third, fifth, seventh] = intervals;
  const isNearest = Math.abs(step) <= SEMITONES_PER_OCTAVE / 2;
  if (!isNearest) {
    return 0;
  }
  if (beat === 0) {
    return pitchClass === 0 ? 1 : 0;
  }
  if (beat === 1) {
    return { [third]: 0.25, [fifth]: 0.5, [seventh]: 0.25 }[pitchClass] ?? 0;
  }
  if (beat === 2) {
    const came = mod(barNotes[1] - chord.rootPc, SEMITONES_PER_OCTAVE);
    const choices = came === fifth ? [third, seventh] : [fifth];
    return choices.includes(pitchClass) ? 1 / choices.length : 0;
  }
  const toRoot = mod(previous + step - nextRootPc, SEMITONES_PER_OCTAVE);
  return [1, SEMITONES_PER_OCTAVE - 1].includes(toRoot) ? 0.5 : 0;
}

const meanBits = probabilities =>
  -probabilities.reduce((sum, value) => sum + Math.log2(value), 0) / probabilities.length;

/** Bits per note on bassists that the model has not heard: the fewer, the better it knows how a bass walks. */
function evaluate(recordings) {
  const bassists = [...new Set(recordings.map(({ bassist }) => bassist))].sort();
  const learned = [];
  const ruled = RULE_ERRORS.map(() => []);
  for (let fold = 0; fold < FOLDS; fold++) {
    const isHeldOut = ({ bassist }) => bassists.indexOf(bassist) % FOLDS === fold;
    const weights = train(recordings.filter(recording => !isHeldOut(recording)).flatMap(examplesOf));
    for (const example of recordings.filter(isHeldOut).flatMap(examplesOf)) {
      learned.push(predict(weights, example)[STEPS.indexOf(example.step)]);
      const rule = ruleProbability(example);
      RULE_ERRORS.forEach((error, index) => ruled[index].push((1 - error) * rule + error / STEPS.length));
    }
  }
  return {
    bassists: bassists.length,
    recordings: recordings.length,
    notes: learned.length,
    chance: Math.log2(STEPS.length),
    rule: Math.min(...ruled.map(meanBits)),
    learned: meanBits(learned)
  };
}

/** The flat weights as one object per kind of weight, which is easier to read. */
function sourceOf(weights) {
  const groups = {};
  for (const key of Object.keys(weights).sort()) {
    const [group, ...rest] = key.split(' ');
    const rounded = Number(weights[key].toFixed(2));
    if (rounded !== 0) {
      (groups[group] ??= []).push(`  '${[group, ...rest].join(' ')}': ${rounded}`);
    }
  }
  return `/*
 * How likely a walking bass is to take each step, as learned by tools/learn/jazz-bass.js. compose/walking-bass.js tells
 * what the names mean. Do not edit by hand.
 * Contains information from the Weimar Jazz Database (Jazzomat Research Project, University of Music Franz Liszt Weimar),
 * which is made available under the Open Database License (ODbL) 1.0. The table in this file is available under the same
 * licence: https://opendatacommons.org/licenses/odbl/1.0/
 */

// prettier-ignore
export const WALKING_WEIGHTS = {
${Object.values(groups).flat().join(',\n')}
};
`;
}

/** Printed, to compare with what Lyrebird plays. */
function report(examples) {
  const percent = isCounted => `${Math.round(100 * share(examples, isCounted))} %`;
  const changes = examples.filter(({ beat, isNewChord }) => beat === 0 && isNewChord);
  const isRoot = ({ previous, step, chord }) => mod(previous + step - chord.rootPc, SEMITONES_PER_OCTAVE) === 0;
  console.log(
    'Notes repeated:',
    percent(({ step }) => step === 0)
  );
  console.log(
    'Moves of a semitone or two:',
    percent(({ step }) => [1, 2].includes(Math.abs(step)))
  );
  console.log(
    'Leaps of a fourth or more:',
    percent(({ step }) => Math.abs(step) >= 5)
  );
  console.log('New chords that begin on the root:', `${Math.round(100 * share(changes, isRoot))} %`);
}

const recordings = readRecordings(new DatabaseSync(DATABASE, { readOnly: true }));
report(recordings.flatMap(examplesOf));
console.log('Bits per note on bassists left out of the teaching:', evaluate(recordings));
writeFileSync(OUTPUT, sourceOf(train(recordings.flatMap(examplesOf))));
console.log(`Wrote ${OUTPUT.pathname}`);
