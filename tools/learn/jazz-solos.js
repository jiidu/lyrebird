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
import { OCTAVE, REST, cellContext, motionOf, paceOf, strengthOf } from '../../src/compose/solo-features.js';

const DATABASE = join(process.env.LYREBIRD_DATASETS ?? join(homedir(), 'lyrebird-datasets'), 'weimar', 'wjazzd.db');
const OUTPUT = new URL('../../src/learned/jazz-solos.js', import.meta.url);

/** The solos whose feel and speed are near those of the genre, in beats per minute. */
const TEMPOS = { slowest: 110, fastest: 210 };
/**
 * Slow solos have more notes in a beat than fast ones, so the rhythm of a solo counts the more, the closer its tempo is
 * to those of the genre: this one, in the middle of them, on a normal curve this wide.
 */
const GENRE_TEMPO = 146;
const TEMPO_SPREAD = 14;
/** What fewer performers than this do is a habit of theirs and not of the style. */
const FEWEST_PERFORMERS = 5;
/** A beat with a rarer rhythm than this counts as the most similar common one. */
const RAREST_CELL_SHARE = 0.003;
/** Every fifth performer is left out of the teaching to test it. */
const TEST_EVERY = 5;
const BEATS_PER_BAR = 4;
/** Anything longer counts as this, in beats. */
const LONGEST_PHRASE = 32;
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
      `SELECT melid, performer, avgtempo AS tempo FROM solo_info
       WHERE rhythmfeel = 'SWING' AND signature = '4/4' AND avgtempo BETWEEN ? AND ? ORDER BY melid`
    )
    .all(TEMPOS.slowest, TEMPOS.fastest);
  return infos.map(({ melid, performer, tempo }) => {
    const notes = readNotes(database, melid, readBeats(database, melid));
    const phrases = database
      .prepare(`SELECT start, end FROM sections WHERE melid = ? AND type = 'PHRASE' ORDER BY start`)
      .all(melid)
      .map(({ start, end }) => notes.slice(start, end + 1).filter(note => Number.isFinite(note.phase)))
      .filter(phrase => phrase.length > 0);
    return { performer, phrases, weight: Math.exp(-(((tempo - GENRE_TEMPO) / TEMPO_SPREAD) ** 2) / 2) };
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
    .prepare('SELECT onset, duration, pitch, bar, beat, division, tatum FROM melody WHERE melid = ? ORDER BY onset')
    .all(melid);
  return rows.map((row, index) => {
    const number = row.bar * BEATS_PER_BAR + row.beat - 1;
    const beat = beats.get(number);
    return {
      pitch: Math.round(row.pitch),
      beat: number,
      division: row.division,
      tatum: row.tatum,
      phase: beat ? (row.onset - beat.onset) / beat.seconds : NaN,
      chord: beat?.chord ?? null,
      heldShare: row.duration / ((rows[index + 1]?.onset ?? NaN) - row.onset)
    };
  });
}

/** The notes of a phrase, those of each beat together. */
const beatsOf = phrase => Object.values(Object.groupBy(phrase, ({ beat }) => beat));

/** The name of a beat's rhythm: into how many parts the beat is divided, and which of them have a note. */
const nameOf = notes => `${notes[0].division}:${[...new Set(notes.map(({ tatum }) => tatum))].join('')}`;

/** The common rhythms of a beat, each with the medians of where its notes really fall, as shares of the beat. */
function learnCells(solos) {
  const found = {};
  for (const { phrases, performer } of solos) {
    for (const notes of phrases.flatMap(beatsOf)) {
      const cell = (found[nameOf(notes)] ??= { beats: [], performers: new Set() });
      cell.beats.push(notes);
      cell.performers.add(performer);
    }
  }
  const total = Object.values(found).reduce((sum, { beats }) => sum + beats.length, 0);
  const common = Object.entries(found).filter(
    ([, { beats, performers }]) => performers.size >= FEWEST_PERFORMERS && beats.length / total >= RAREST_CELL_SHARE
  );
  return Object.fromEntries(
    common.map(([name, { beats }]) => {
      const tatums = [...name.split(':')[1]].map(Number);
      const phaseOf = tatum => median(beats.map(notes => notes.find(note => note.tatum === tatum).phase));
      // A note that rushes ahead of its beat would run into the one before it.
      return [name, tatums.map(tatum => Math.max(round(phaseOf(tatum)), 0))];
    })
  );
}

/** The beats of a phrase as names of cells. */
function cellsOf(phrase, cells) {
  const beats = Object.groupBy(phrase, ({ beat }) => beat);
  const first = phrase[0].beat;
  return Array.from({ length: phrase.at(-1).beat - first + 1 }, (_, index) => {
    const notes = beats[first + index];
    return notes ? closestCell(notes, cells) : REST;
  });
}

function closestCell(notes, cells) {
  const name = nameOf(notes);
  if (cells[name]) {
    return name;
  }
  const difference = phases =>
    Math.abs(phases.length - notes.length) +
    phases.reduce((sum, phase, index) => sum + Math.abs(phase - (notes[index]?.phase ?? 1)), 0) / phases.length;
  return Object.keys(cells).reduce((best, other) =>
    difference(cells[other]) < difference(cells[best]) ? other : best
  );
}

/** Counts what follows what, and which performers did it. */
function createTable() {
  const contexts = {};
  return {
    contexts,
    add(context, outcome, performer, weight = 1) {
      const entry = ((contexts[context] ??= {})[outcome] ??= { count: 0, performers: new Set() });
      entry.count += weight;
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

/** Every move from one note of a phrase to the next one, where both the interval and the chord are ours. */
function movesOf({ phrases, performer }) {
  return phrases.flatMap(phrase =>
    phrase.slice(1).flatMap((note, index) => {
      const interval = note.pitch - phrase[index].pitch;
      if (!note.chord || Math.abs(interval) > WIDEST_INTERVAL) {
        return [];
      }
      const before = index > 0 ? motionOf(phrase[index].pitch - phrase[index - 1].pitch) : 'start';
      const place = note.tatum === 1 ? 'beat' : 'between';
      return [{ interval, before, place, from: phrase[index].pitch, chord: note.chord, performer }];
    })
  );
}

const degreeOf = (pitch, { rootPc }) => (((pitch - rootPc) % OCTAVE) + OCTAVE) % OCTAVE;
const degreeContext = ({ place, chord }) => `${chord.kind} ${place}`;

function learn(solos, cells) {
  const tables = {
    phraseBeats: createTable(),
    restBeats: createTable(),
    firstCells: createTable(),
    nextCells: createTable(),
    lastCells: createTable(),
    intervals: createTable(),
    degrees: createTable()
  };
  for (const { phrases, performer, weight } of solos) {
    phrases.forEach((phrase, index) => {
      const names = cellsOf(phrase, cells);
      const start = phrase[0].beat;
      tables.phraseBeats.add('all', Math.min(names.length, LONGEST_PHRASE), performer, weight);
      if (index > 0) {
        const rest = start - phrases[index - 1].at(-1).beat - 1;
        tables.restBeats.add('all', Math.min(Math.max(rest, 0), LONGEST_REST), performer, weight);
      }
      tables.firstCells.add(strengthOf(start), names[0], performer, weight);
      names.slice(1, -1).forEach((name, place) => {
        tables.nextCells.add(cellContext(names[place], start + place + 1), name, performer, weight);
      });
      if (names.length > 1) {
        tables.lastCells.add(paceOf(names.at(-2)), names.at(-1), performer, weight);
      }
    });
  }
  for (const move of solos.flatMap(movesOf)) {
    tables.intervals.add(move.before, move.interval, move.performer);
    tables.degrees.add(degreeContext(move), degreeOf(move.from + move.interval, move.chord), move.performer);
  }
  return tables;
}

/** How much of the time until the next one a note within a phrase lasts. */
function learnLegato(solos) {
  const inner = solos.flatMap(({ phrases }) => phrases.flatMap(phrase => phrase.slice(0, -1)));
  return round(median(inner.map(({ heldShare }) => heldShare)));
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
  const cells = learnCells(taught);
  const tables = learn(taught, cells);
  console.log(`taught by ${performers.length - unseen.size} performers, tested on ${[...unseen].join(', ')}`);
  testMoves(tables, taught.flatMap(movesOf), tested.flatMap(movesOf));
  testRhythm(tables, stepsOf(taught, cells), stepsOf(tested, cells), Object.keys(cells).length + 1);
}

/** The old rule gets the share of surprises that suits it best, so that the comparison is fair to it. */
const SURPRISES = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7];

function testMoves(tables, taught, tested) {
  const plain = createTable();
  taught.forEach(({ interval, performer }) => plain.add('all', interval, performer));
  const surprise = SURPRISES.map(share => ({
    share,
    bits: bitsOf(taught.map(move => oldMoveChance(move, share)))
  })).reduce((best, other) => (other.bits < best.bits ? other : best)).share;
  report(`bits per note over ${tested.length} moves`, {
    'even chance': Math.log2(INTERVALS.length),
    'old rule': bitsOf(tested.map(move => oldMoveChance(move, surprise))),
    'intervals': bitsOf(tested.map(({ interval }) => probability(plain, 'all', interval, INTERVALS.length))),
    'learned': bitsOf(tested.map(move => learnedMoveChance(tables, move)))
  });
}

/** Every beat within a phrase, with what the tables know before it. */
function stepsOf(solos, cells) {
  return solos.flatMap(({ phrases, performer, weight }) =>
    phrases.flatMap(phrase => {
      const names = cellsOf(phrase, cells);
      return names.slice(1, -1).map((cell, index) => ({
        cell,
        context: cellContext(names[index], phrase[0].beat + index + 1),
        performer,
        weight
      }));
    })
  );
}

function testRhythm(tables, taught, tested, choices) {
  const plain = createTable();
  taught.forEach(({ cell, performer, weight }) => plain.add('all', cell, performer, weight));
  report(`bits per beat of rhythm over ${tested.length} beats`, {
    'even chance': Math.log2(choices),
    'no context': bitsOf(tested.map(({ cell }) => probability(plain, 'all', cell, choices))),
    'learned': bitsOf(tested.map(({ cell, context }) => probability(tables.nextCells, context, cell, choices)))
  });
}

function report(title, results) {
  console.log(title);
  Object.entries(results).forEach(([name, bits]) => console.log(`  ${name.padEnd(12)}${bits.toFixed(3)}`));
}

async function write(solos) {
  const cells = learnCells(solos);
  const tables = learn(solos, cells);
  const learned = {
    cells,
    legato: learnLegato(solos),
    phraseBeats: tables.phraseBeats.shares().all,
    restBeats: tables.restBeats.shares().all,
    firstCells: tables.firstCells.shares(),
    nextCells: tables.nextCells.shares(),
    lastCells: tables.lastCells.shares(),
    intervals: tables.intervals.shares(),
    degrees: tables.degrees.shares()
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
  console.log(`wrote ${OUTPUT.pathname}, ${text.length} bytes`);
}

const solos = readSolos(new DatabaseSync(DATABASE, { readOnly: true }));
test(solos);
await write(solos);
