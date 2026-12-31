/*
 * Learns how jazz musicians solo from the Weimar Jazz Database and writes it to src/learned/jazz-solos.js:
 *   node tools/learn/jazz-solos.js
 * The database (wjazzd.db, https://jazzomat.hfm-weimar.de/download/download.html) is looked for in the folder weimar of
 * LYREBIRD_DATASETS, or of ~/lyrebird-datasets.
 *
 * Everything learned is a table of at most two things at a time, such as which interval follows which kind of move. That
 * is too little to give any melody back. The tables are tried on performers who are left out of the teaching first, and
 * then written from all of them.
 */

import { writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { format, resolveConfig } from 'prettier';
import { OCTAVE, RHYTHM_CELLS, motionOf } from '../../src/compose/solo-features.js';

const DATABASE = join(process.env.LYREBIRD_DATASETS ?? join(homedir(), 'lyrebird-datasets'), 'weimar', 'wjazzd.db');
const OUTPUT = new URL('../../src/learned/jazz-solos.js', import.meta.url);

/** The solos whose feel and speed are those of the genre, in beats per minute. */
const TEMPOS = { slowest: 110, fastest: 210 };
/** Listeners wanted simple solos, so the rhythm is learned from the calmer half of them. */
const CALM_SHARE = 0.5;
/** What fewer performers than this do is a habit of theirs and not of the style. */
const FEWEST_PERFORMERS = 5;
/** Every fifth performer is left out of the teaching to test it. */
const TEST_EVERY = 5;
const BEATS_PER_BAR = 4;
/**
 * Where a note belongs within its beat: before the first limit to the beat itself, after the last to the next
 * beat. The middle one is halfway between a triplet and a swung eighth. */
const PLACE_LIMITS = { beat: 0.17, middle: 0.47, offbeat: 0.87 };
const LONGEST_PHRASE = 16;
const LONGEST_REST = 8;
const WIDEST_INTERVAL = 9;
/** Added to every count when a table is tested, so that nothing is impossible. */
const SMOOTHING = 0.5;
const PER_MILLE = 1000;

const NOTE_PITCH_CLASSES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** @returns {{rootPc:number, kind:string}|null} The chord of a symbol such as Bb-7 or F#m7b5, if its kind is one of ours. */
function parseChord(symbol) {
  const match = /^([A-G])([b#]?)([^/]*)/.exec(symbol);
  if (!match) {
    return null;
  }
  const [, letter, accidental, quality] = match;
  const rootPc = (NOTE_PITCH_CLASSES[letter] + { '': 0, 'b': -1, '#': 1 }[accidental] + OCTAVE) % OCTAVE;
  const kind = [
    [/^m7b5/, 'halfDiminished'],
    [/^-/, 'minor'],
    [/^(j|6|$)/, 'major'],
    [/^7/, 'dominant']
  ].find(([pattern]) => pattern.test(quality))?.[1];
  return kind ? { rootPc, kind } : null;
}

function readSolos(database) {
  const infos = database
    .prepare(
      `SELECT melid, performer FROM solo_info
       WHERE rhythmfeel = 'SWING' AND signature = '4/4' AND avgtempo BETWEEN ? AND ? ORDER BY melid`
    )
    .all(TEMPOS.slowest, TEMPOS.fastest);
  return infos.map(({ melid, performer }) => {
    const beats = readBeats(database, melid);
    const notes = readNotes(database, melid, beats);
    const phrases = database
      .prepare(`SELECT start, end FROM sections WHERE melid = ? AND type = 'PHRASE' ORDER BY start`)
      .all(melid)
      .map(({ start, end }) => notes.slice(start, end + 1).filter(note => note.place !== null))
      .filter(phrase => phrase.length > 0);
    const placed = notes.filter(note => note.place !== null);
    return { performer, phrases, density: placed.length / (placed.at(-1).beat - placed[0].beat + 1) };
  });
}

/** The beats of a solo by bar and beat, each with its number from the start, its length and its chord. */
function readBeats(database, melid) {
  const rows = database.prepare('SELECT onset, bar, beat, chord FROM beats WHERE melid = ? ORDER BY onset').all(melid);
  let chord = null;
  const beats = rows.map((row, index) => {
    chord = row.chord === '' ? chord : parseChord(row.chord);
    const seconds = (rows[index + 1]?.onset ?? NaN) - row.onset;
    return { number: row.bar * BEATS_PER_BAR + row.beat - 1, onset: row.onset, seconds, chord };
  });
  return new Map(beats.map(beat => [beat.number, beat]));
}

function readNotes(database, melid, beats) {
  const rows = database
    .prepare('SELECT onset, duration, pitch, bar, beat FROM melody WHERE melid = ? ORDER BY onset')
    .all(melid);
  return rows.map((row, index) => {
    const number = row.bar * BEATS_PER_BAR + row.beat - 1;
    const beat = beats.get(number);
    const phase = beat ? (row.onset - beat.onset) / beat.seconds : NaN;
    const untilNext = (rows[index + 1]?.onset ?? NaN) - row.onset;
    const isNextBeat = phase >= PLACE_LIMITS.offbeat;
    return {
      pitch: Math.round(row.pitch),
      phase: isNextBeat ? phase - 1 : phase,
      place: Number.isFinite(phase) ? placeOf(phase) : null,
      beat: isNextBeat ? number + 1 : number,
      chord: beats.get(isNextBeat ? number + 1 : number)?.chord ?? null,
      heldShare: row.duration / untilNext
    };
  });
}

function placeOf(phase) {
  if (phase < PLACE_LIMITS.beat || phase >= PLACE_LIMITS.offbeat) {
    return 'beat';
  }
  return phase < PLACE_LIMITS.middle ? 'middle' : 'offbeat';
}

/** The beats of a phrase as names of RHYTHM_CELLS. Notes faster than a triplet become one. */
function cellsOf(phrase) {
  const first = phrase[0].beat;
  const places = Array.from({ length: phrase.at(-1).beat - first + 1 }, () => new Set());
  phrase.forEach(({ beat, place }) => places[beat - first]?.add(place));
  return places.map(found =>
    Object.keys(RHYTHM_CELLS).find(
      name => RHYTHM_CELLS[name].length === found.size && RHYTHM_CELLS[name].every(place => found.has(place))
    )
  );
}

/** Counts what follows what, and which performers did it. */
function createTable() {
  const contexts = {};
  return {
    contexts,
    add(context, outcome, performer) {
      const entry = ((contexts[context] ??= {})[outcome] ??= { count: 0, performers: new Set() });
      entry.count++;
      entry.performers.add(performer);
    },
    /** The share of each outcome per mille, without the habits of a few. */
    shares() {
      return Object.fromEntries(
        Object.entries(contexts)
          .map(([context, outcomes]) => [context, sharesOf(outcomes)])
          .filter(([, shares]) => Object.keys(shares).length > 0)
      );
    }
  };
}

function sharesOf(outcomes) {
  const shared = Object.entries(outcomes).filter(([, { performers }]) => performers.size >= FEWEST_PERFORMERS);
  const total = shared.reduce((sum, [, { count }]) => sum + count, 0);
  return Object.fromEntries(
    shared.map(([name, { count }]) => [name, Math.round((PER_MILLE * count) / total)]).filter(([, share]) => share > 0)
  );
}

const isStrong = beat => beat % 2 === 0;
const cellContext = (previous, beat) => `${previous} ${isStrong(beat) ? 'strong' : 'weak'}`;

/** Every move from one note of a phrase to the next one, where both the interval and the chord are ours. */
function movesOf({ phrases, performer }) {
  return phrases.flatMap(phrase =>
    phrase.slice(1).flatMap((note, index) => {
      const interval = note.pitch - phrase[index].pitch;
      if (!note.chord || Math.abs(interval) > WIDEST_INTERVAL) {
        return [];
      }
      const before = index > 0 ? motionOf(phrase[index].pitch - phrase[index - 1].pitch) : 'start';
      const place = note.place === 'beat' ? 'beat' : 'between';
      return [{ interval, before, place, from: phrase[index].pitch, chord: note.chord, performer }];
    })
  );
}

const degreeOf = (pitch, { rootPc }) => (((pitch - rootPc) % OCTAVE) + OCTAVE) % OCTAVE;
const degreeContext = ({ place, chord }) => `${chord.kind} ${place}`;

function learn(solos) {
  const tables = {
    phraseBeats: createTable(),
    restBeats: createTable(),
    firstCells: createTable(),
    cells: createTable(),
    lastCells: createTable(),
    intervals: createTable(),
    degrees: createTable()
  };
  for (const { phrases, performer } of calmestOf(solos)) {
    phrases.forEach((phrase, index) => {
      const cells = cellsOf(phrase);
      const start = phrase[0].beat;
      tables.phraseBeats.add('all', Math.min(cells.length, LONGEST_PHRASE), performer);
      if (index > 0) {
        const rest = start - phrases[index - 1].at(-1).beat - 1;
        tables.restBeats.add('all', Math.min(Math.max(rest, 0), LONGEST_REST), performer);
      }
      cells.forEach((cell, place) => {
        if (place === 0) {
          tables.firstCells.add(isStrong(start) ? 'strong' : 'weak', cell, performer);
        } else {
          const table = place === cells.length - 1 ? tables.lastCells : tables.cells;
          table.add(place === cells.length - 1 ? 'all' : cellContext(cells[place - 1], start + place), cell, performer);
        }
      });
    });
  }
  for (const move of solos.flatMap(movesOf)) {
    tables.intervals.add(move.before, move.interval, move.performer);
    tables.degrees.add(degreeContext(move), degreeOf(move.from + move.interval, move.chord), move.performer);
  }
  return tables;
}

function calmestOf(solos) {
  const densities = solos.map(({ density }) => density).sort((one, other) => one - other);
  const limit = densities[Math.floor(CALM_SHARE * densities.length)];
  return solos.filter(({ density }) => density <= limit);
}

/**
 * The feel of the players as medians: where notes fall within a beat and how much of the time until the next one they last.
 * Swing is measured from beats of exactly two notes, since the fast runs have a feel of their own.
 */
function learnTouch(solos) {
  const phrases = solos.flatMap(solo => solo.phrases);
  const phaseIn = (cell, place) => {
    const beats = phrases.flatMap(beatsOf).filter(notes => notes.map(note => note.place).join() === cell.join());
    return round(median(beats.map(notes => notes.find(note => note.place === place).phase)));
  };
  const inner = phrases.flatMap(phrase => phrase.slice(0, -1));
  return {
    beat: phaseIn(RHYTHM_CELLS.eighths, 'beat'),
    middle: phaseIn(RHYTHM_CELLS.triplet, 'middle'),
    offbeat: phaseIn(RHYTHM_CELLS.eighths, 'offbeat'),
    legato: round(median(inner.map(({ heldShare }) => heldShare)))
  };
}

/** The notes of a phrase, those of each beat together. */
function beatsOf(phrase) {
  return Object.values(Object.groupBy(phrase, ({ beat }) => beat));
}

function median(values) {
  const sorted = values.filter(Number.isFinite).sort((one, other) => one - other);
  return sorted[Math.floor(sorted.length / 2)];
}

const round = value => Math.round(value * 100) / 100;

/** How likely an outcome is in a table, when nothing is quite impossible. */
function probability({ contexts }, context, outcome, choices) {
  const outcomes = contexts[context] ?? {};
  const total = Object.values(outcomes).reduce((sum, { count }) => sum + count, 0);
  return ((outcomes[outcome]?.count ?? 0) + SMOOTHING) / (total + SMOOTHING * choices);
}

const INTERVALS = Array.from({ length: 2 * WIDEST_INTERVAL + 1 }, (_, index) => index - WIDEST_INTERVAL);

/** The chance of a move as the genre draws it: the interval after the last one times how the note suits the chord. */
function learnedMoveChance(tables, move) {
  const weight = interval =>
    probability(tables.intervals, move.before, interval, INTERVALS.length) *
    probability(tables.degrees, degreeContext(move), degreeOf(move.from + interval, move.chord), OCTAVE);
  return weight(move.interval) / INTERVALS.reduce((sum, interval) => sum + weight(interval), 0);
}

/** The rule that the tables replace: the next or the second note of the chord or its scale, turning now and then. */
const OLD_RULE = { turnChance: 0.3, secondNoteChance: 0.2 };
const CHORD_TONES = {
  major: [0, 4, 7, 11],
  minor: [0, 3, 7, 10],
  dominant: [0, 4, 7, 10],
  halfDiminished: [0, 3, 6, 10]
};
const CHORD_SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 9, 10],
  dominant: [0, 2, 4, 5, 7, 9, 10],
  halfDiminished: [0, 1, 3, 5, 6, 8, 10]
};

function oldMoveChance(move, surprise) {
  const tones = (move.place === 'beat' ? CHORD_TONES : CHORD_SCALES)[move.chord.kind];
  const ahead = direction =>
    INTERVALS.map(Math.abs)
      .filter((size, index, sizes) => size > 0 && sizes.indexOf(size) === index)
      .sort((one, other) => one - other)
      .map(size => size * direction)
      .filter(interval => tones.includes(degreeOf(move.from + interval, move.chord)));
  const wasUp = move.before.endsWith('Up') ? 1 - OLD_RULE.turnChance : OLD_RULE.turnChance;
  const upChance = ['start', 'repeat'].includes(move.before) ? 0.5 : wasUp;
  const place = ahead(Math.sign(move.interval)).indexOf(move.interval);
  const stepChance = [1 - OLD_RULE.secondNoteChance, OLD_RULE.secondNoteChance][place] ?? 0;
  const ruled = move.interval === 0 ? 0 : (move.interval > 0 ? upChance : 1 - upChance) * stepChance;
  return (1 - surprise) * ruled + surprise / INTERVALS.length;
}

const bitsOf = chances => chances.reduce((sum, chance) => sum - Math.log2(chance), 0) / chances.length;

/** Compares the tables with simpler ones and with the old rule on performers that they have never met. */
function test(solos) {
  const performers = [...new Set(solos.map(({ performer }) => performer))].sort();
  const unseen = new Set(performers.filter((_, index) => index % TEST_EVERY === 0));
  const taught = solos.filter(({ performer }) => !unseen.has(performer));
  const tested = solos.filter(({ performer }) => unseen.has(performer));
  const tables = learn(taught);
  const moves = tested.flatMap(movesOf);
  const taughtMoves = taught.flatMap(movesOf);
  // The old rule gets the share of surprises that suits it best, so that the comparison is fair to it.
  const surprise = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7].reduce((best, share) =>
    bitsOf(taughtMoves.map(move => oldMoveChance(move, share))) <
    bitsOf(taughtMoves.map(move => oldMoveChance(move, best)))
      ? share
      : best
  );
  const plain = createTable();
  taughtMoves.forEach(({ interval, performer }) => plain.add('all', interval, performer));

  const plainCells = createTable();
  const steps = group =>
    group.flatMap(({ phrases, performer }) =>
      phrases.flatMap(phrase => {
        const cells = cellsOf(phrase);
        return cells.slice(1, -1).map((cell, index) => ({
          cell,
          context: cellContext(cells[index], phrase[0].beat + index + 1),
          performer
        }));
      })
    );
  const cellCount = Object.keys(RHYTHM_CELLS).length;
  steps(calmestOf(taught)).forEach(({ cell, performer }) => plainCells.add('all', cell, performer));
  const testedSteps = steps(calmestOf(tested));

  console.log(
    `taught by ${performers.length - unseen.size} performers, tested on ${unseen.size}: ${[...unseen].join(', ')}`
  );
  console.log(`bits per note over ${moves.length} moves`);
  console.log('  even chance  ', Math.log2(INTERVALS.length).toFixed(3));
  console.log(
    `  old rule     `,
    bitsOf(moves.map(move => oldMoveChance(move, surprise))).toFixed(3),
    `(${surprise} surprise)`
  );
  const plainChances = moves.map(({ interval }) => probability(plain, 'all', interval, INTERVALS.length));
  console.log('  intervals    ', bitsOf(plainChances).toFixed(3));
  console.log('  learned      ', bitsOf(moves.map(move => learnedMoveChance(tables, move))).toFixed(3));
  console.log(`bits per beat of rhythm over ${testedSteps.length} beats`);
  console.log('  even chance  ', Math.log2(cellCount).toFixed(3));
  console.log(
    '  no context   ',
    bitsOf(testedSteps.map(({ cell }) => probability(plainCells, 'all', cell, cellCount))).toFixed(3)
  );
  const learnedCells = testedSteps.map(({ cell, context }) => probability(tables.cells, context, cell, cellCount));
  console.log('  learned      ', bitsOf(learnedCells).toFixed(3));
}

async function write(solos) {
  const tables = learn(solos);
  const learned = {
    phraseBeats: tables.phraseBeats.shares().all,
    restBeats: tables.restBeats.shares().all,
    firstCells: tables.firstCells.shares(),
    cells: tables.cells.shares(),
    lastCells: tables.lastCells.shares().all,
    intervals: tables.intervals.shares(),
    degrees: tables.degrees.shares(),
    touch: learnTouch(solos)
  };
  const performers = new Set(solos.map(({ performer }) => performer)).size;
  const source = `/*
 * Written by tools/learn/jazz-solos.js: change the script and not this file.
 *
 * How ${performers} performers play ${solos.length} swing solos, as shares per mille. Learned from the Weimar Jazz Database of the
 * Jazzomat Research Project (https://jazzomat.hfm-weimar.de), which is made available under the Open Database License
 * (ODbL) 1.0: https://opendatacommons.org/licenses/odbl/1.0/. This table is available under the same license.
 */

export const JAZZ_SOLOS = ${JSON.stringify(learned)};
`;
  const text = await format(source, { ...(await resolveConfig(OUTPUT)), parser: 'babel' });
  await writeFile(OUTPUT, text);
  console.log(`wrote ${OUTPUT.pathname}, ${text.length} bytes`, learned.touch);
}

const solos = readSolos(new DatabaseSync(DATABASE, { readOnly: true }));
test(solos);
await write(solos);
