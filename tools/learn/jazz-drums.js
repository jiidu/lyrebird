/*
 * Learns how jazz drummers keep time and comment on it, from the recordings of the Groove MIDI Dataset:
 *   node tools/learn/jazz-drums.js
 * A bar is four beats, and a part can hit each of them on the beat, on the triplet after it (mid) and on its swung second
 * eighth (off). The table tells how likely each combination is after the one before it, and how the hits are played.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { readMidiHits } from './midi.js';

const DATASETS = process.env.LYREBIRD_DATASETS ?? join(homedir(), 'lyrebird-datasets');
const GROOVE = join(DATASETS, 'groove', 'groove');
const OUTPUT = new URL('../../src/learned/jazz-drums.js', import.meta.url);

const BEATS_PER_BAR = 4;
/** The pads of the drum kit that the dataset was played on, as MIDI notes. */
const PARTS = { ride: [51, 53, 59], hatFoot: [44], snare: [37, 38, 40], kick: [36] };
const PLACES = ['on', 'mid', 'off'];
const CELLS = ['none', 'on', 'mid', 'off', 'on+mid', 'on+off', 'mid+off', 'on+mid+off'];
/** The row of a table that does not look at the beat before. */
const ANY = 'any';
const CELLS_PER_BAR_KINDS = CELLS.length ** BEATS_PER_BAR;

/** Where a hit counts as being on the beat, on the swung eighth or on the triplet between, as shares of the beat. */
const WINDOWS = { on: [-0.16, 0.16], mid: [0.16, 0.5], off: [0.5, 0.84] };
/** What a recording must have to be called swing: a ride that plays on, and nearly all its offbeats swung. */
const MIN_RIDE_HITS_PER_BAR = 3;
const MIN_SWUNG_SHARE = 0.75;
/** Shorter ones are exercises and single licks. */
const MIN_BARS = 12;

/** Added to every count, so that nothing is thought impossible after so few drummers. In beats. */
const SMOOTHING = 2;
/** A combination of hits that fewer drummers than this have played stays out of the table. */
const MIN_DRUMMERS = 2;
/** What followed a combination is only told if it was heard this often. Otherwise any beat before it will do. */
const MIN_BEATS_HEARD = 12;
/** How often the patterns that Lyrebird had are thought to be wrong. The best of these is used, which is fair to them. */
const RULE_ERRORS = [0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95];
/** The patterns that Lyrebird had: one character per swung eighth. */
const RULES = {
  ride: ['X.xoX.xo', 'X.xoX.x.', 'X.x.X.xo'],
  hatFoot: ['..x...x.'],
  snare: ['...g....', '.....g.g', '.g...g..', '........', '.......o'],
  kick: ['g.g.g.g.']
};

/** The tempo of a drummer is judged from the hits this many beats before and after. */
const DRIFT_BEATS = 4;
/** The middles of five equal shares of a distribution. */
const QUANTILES = [0.1, 0.3, 0.5, 0.7, 0.9];

const sum = values => values.reduce((total, value) => total + value, 0);
const mean = values => sum(values) / values.length;
const median = values => values.toSorted((one, other) => one - other)[Math.floor(values.length / 2)];

function readRecordings() {
  const [header, ...rows] = readFileSync(join(GROOVE, 'info.csv'), 'utf8').trim().split(/\r?\n/);
  const columns = header.split(',');
  return rows
    .map(row => Object.fromEntries(row.split(',').map((value, index) => [columns[index], value])))
    .filter(
      ({ style, beat_type, time_signature }) =>
        style.startsWith('jazz') && beat_type === 'beat' && time_signature === '4-4'
    )
    .map(({ drummer, style, bpm, midi_filename }) => ({
      drummer,
      style,
      bpm: Number(bpm),
      hits: readMidiHits(readFileSync(join(GROOVE, midi_filename)))
    }))
    .filter(({ hits }) => isSwing(hits));
}

/** Which beat a hit belongs to, its place there and how far after the beat it is. */
function placeOf(position) {
  const beat = Math.floor(position - WINDOWS.on[0]);
  const phase = position - beat;
  return { beat, phase, place: PLACES.find(place => phase >= WINDOWS[place][0] && phase < WINDOWS[place][1]) ?? 'off' };
}
const barCount = hits => Math.floor(hits.at(-1).beat / BEATS_PER_BAR);
const hitsOf = (hits, part) =>
  hits.filter(({ note }) => PARTS[part].includes(note)).map(({ beat, velocity }) => ({ velocity, ...placeOf(beat) }));

function isSwing(hits) {
  const ride = hitsOf(hits, 'ride');
  const offbeats = ride.filter(({ place }) => place !== 'on');
  const bars = barCount(hits);
  return (
    bars >= MIN_BARS &&
    ride.length / bars >= MIN_RIDE_HITS_PER_BAR &&
    offbeats.length > 0 &&
    offbeats.filter(({ place }) => place === 'off').length / offbeats.length >= MIN_SWUNG_SHARE
  );
}

/** Every bar of a part as four cells. */
function barsOf(hits, part) {
  const bars = Array.from({ length: barCount(hits) }, () => Array.from({ length: BEATS_PER_BAR }, () => new Set()));
  for (const { beat, place } of hitsOf(hits, part)) {
    bars[Math.floor(beat / BEATS_PER_BAR)]?.[beat % BEATS_PER_BAR].add(place);
  }
  return bars.map(bar => bar.map(places => PLACES.filter(place => places.has(place)).join('+') || 'none'));
}

/** Tables by beat and the cell before it, or by beat alone in the row 'any'. Every drummer weighs the same, however long they played. */
function learn(recordings, part) {
  const drummers = Map.groupBy(recordings, ({ drummer }) => drummer);
  const table = Array.from({ length: BEATS_PER_BAR }, () => ({}));
  const heard = {};
  const seenBy = {};
  for (const [drummer, played] of drummers) {
    const cells = played.map(({ hits }) => barsOf(hits, part).flat());
    // The smallest drummer still counts in full: the weights only take the lead from those who recorded the most.
    const weight = Math.min(1, median([...drummers.values()].map(beatsPlayed)) / beatsPlayed(played));
    for (const line of cells) {
      line.slice(1).forEach((cell, index) => {
        const [beat, before] = [(index + 1) % BEATS_PER_BAR, line[index]];
        for (const rowName of [before, ANY]) {
          const row = (table[beat][rowName] ??= {});
          row[cell] = (row[cell] ?? 0) + weight;
        }
        heard[[beat, before]] = (heard[[beat, before]] ?? 0) + 1;
        (seenBy[cell] ??= new Set()).add(drummer);
      });
    }
  }
  for (const [beat, rows] of table.entries()) {
    for (const before of Object.keys(rows).filter(name => name !== ANY && heard[[beat, name]] < MIN_BEATS_HEARD)) {
      delete rows[before];
    }
  }
  return { table, isShared: cell => (seenBy[cell]?.size ?? 0) >= MIN_DRUMMERS };
}

const beatsPlayed = recordings => sum(recordings.map(({ hits }) => barCount(hits) * BEATS_PER_BAR));

function chanceOf(table, beat, before, cell) {
  const row = table[beat][before] ?? table[beat][ANY];
  return ((row[cell] ?? 0) + SMOOTHING) / (sum(Object.values(row)) + SMOOTHING * CELLS.length);
}

function ruleBar(pattern) {
  const isHit = eighth => pattern[eighth] !== '.';
  return Array.from({ length: BEATS_PER_BAR }, (_, beat) => {
    const [on, off] = [isHit(2 * beat), isHit(2 * beat + 1)];
    return on && off ? 'on+off' : on ? 'on' : off ? 'off' : 'none';
  }).join(' ');
}

/** Bits per bar for drummers that are left out of the teaching one at a time. */
function evaluate(recordings, part) {
  const rules = RULES[part].map(ruleBar);
  const learned = [];
  const ruled = RULE_ERRORS.map(() => []);
  for (const heldOut of new Set(recordings.map(({ drummer }) => drummer))) {
    const { table } = learn(
      recordings.filter(({ drummer }) => drummer !== heldOut),
      part
    );
    for (const { hits } of recordings.filter(({ drummer }) => drummer === heldOut)) {
      const bars = barsOf(hits, part);
      bars.slice(1).forEach((bar, index) => {
        const line = [bars[index].at(-1), ...bar];
        learned.push(sum(bar.map((cell, beat) => -Math.log2(chanceOf(table, beat, line[beat], cell)))));
        const match = rules.filter(rule => rule === bar.join(' ')).length / rules.length;
        RULE_ERRORS.forEach((error, choice) =>
          ruled[choice].push(-Math.log2((1 - error) * match + error / CELLS_PER_BAR_KINDS))
        );
      });
    }
  }
  return { rule: Math.min(...ruled.map(mean)), learned: mean(learned) };
}

/** A drummer who never touched a part, such as the hat's pedal, was recorded without it and tells nothing about it. */
const recordingsWith = (recordings, part) => recordings.filter(({ hits }) => hitsOf(hits, part).length > 0);

/** The rows of a table as percentages, without what only one drummer has played. */
function percentagesOf({ table, isShared }) {
  return table.map((rows, beat) =>
    Object.fromEntries(
      [...CELLS, ANY]
        .filter(before => rows[before])
        .flatMap(before => {
          const shared = CELLS.filter(cell => isShared(cell));
          const total = sum(shared.map(cell => rows[before][cell] ?? 0));
          const row = shared.map(cell => [cell, Math.round((100 * (rows[before][cell] ?? 0)) / total)]);
          return row.length > 0 ? [[before, Object.fromEntries(row.filter(([, percent]) => percent > 0))]] : [];
        })
    )
  );
}

/** Five values that stand for a whole distribution: picked at random, they give it back. */
const spreadOf = values => {
  const sorted = values.toSorted((one, other) => one - other);
  return QUANTILES.map(quantile => rounded(sorted[Math.floor(quantile * sorted.length)]));
};
const rounded = value => Number(value.toFixed(3));

/** The mean over drummers of each one's own mean, or null if nobody has played it. */
function meanOfDrummers(hitsPerDrummer, isCounted, valueOf) {
  const means = hitsPerDrummer.map(hits => hits.filter(isCounted).map(valueOf)).filter(values => values.length > 0);
  return means.length > 0 ? mean(means.map(mean)) : null;
}

/**
 * The hits of a part with how loosely each was timed. A drummer wanders ahead of the metronome and back with all limbs at
 * once, which is not looseness: it is taken out by comparing each hit with the others around it.
 */
function withoutDrift(hits, part) {
  const all = Object.keys(PARTS).flatMap(name => {
    const own = hitsOf(hits, name);
    const centreOf = place => mean(own.filter(hit => hit.place === place).map(({ phase }) => phase));
    const centres = Object.fromEntries(PLACES.map(place => [place, centreOf(place)]));
    return own.map(hit => ({ ...hit, part: name, error: hit.phase - centres[hit.place] }));
  });
  return all
    .filter(hit => hit.part === part)
    .map(hit => {
      const around = all.filter(other => Math.abs(other.beat - hit.beat) <= DRIFT_BEATS);
      return { ...hit, loose: hit.error - mean(around.map(({ error }) => error)) };
    });
}

/**
 * How the hits of a part are played. accents: the strength of a place on each beat next to the average of the part.
 * strengths: how much single hits differ from that. timing: where a place is in the beat, and how loosely it is hit.
 */
function touchOf(recordings, part) {
  // The time that a recording starts from is not exact, so it is counted from where its ride falls on the beat.
  const played = recordings.map(({ drummer, hits }) => {
    const late = mean(
      hitsOf(hits, 'ride')
        .filter(({ place }) => place === 'on')
        .map(({ phase }) => phase)
    );
    const own = withoutDrift(hits, part);
    const average = mean(own.map(({ velocity }) => velocity));
    return { drummer, hits: own.map(hit => ({ ...hit, phase: hit.phase - late, strength: hit.velocity / average })) };
  });
  const perDrummer = [...Map.groupBy(played, ({ drummer }) => drummer).values()].map(own =>
    own.flatMap(({ hits }) => hits)
  );
  const accents = {};
  const timing = {};
  for (const place of PLACES) {
    const isHere = hit => hit.place === place;
    const usual = meanOfDrummers(perDrummer, isHere, ({ strength }) => strength);
    accents[place] = Array.from({ length: BEATS_PER_BAR }, (_, beat) => {
      const isOnThisBeat = hit => isHere(hit) && hit.beat % BEATS_PER_BAR === beat;
      return rounded(meanOfDrummers(perDrummer, isOnThisBeat, ({ strength }) => strength) ?? usual);
    });
    const loose = perDrummer
      .flat()
      .filter(isHere)
      .map(hit => hit.loose);
    timing[place] = { at: rounded(meanOfDrummers(perDrummer, isHere, ({ phase }) => phase)), loose: spreadOf(loose) };
  }
  const strengths = perDrummer
    .flat()
    .map(({ strength, place, beat }) => strength / accents[place][beat % BEATS_PER_BAR]);
  return { accents, strengths: spreadOf(strengths), timing };
}

function sourceOf(parts) {
  const text = Object.entries(parts)
    .map(([part, details]) => {
      const lines = Object.entries(details).map(([name, value]) =>
        name === 'beats'
          ? `    beats: [\n${value.map(beat => `      ${JSON.stringify(beat)}`).join(',\n')}\n    ]`
          : `    ${name}: ${JSON.stringify(value)}`
      );
      return `  ${part}: {\n${lines.join(',\n')}\n  }`;
    })
    .join(',\n');
  return `/*
 * What a jazz drummer plays on each beat, as learned by tools/learn/jazz-drums.js. Do not edit by hand.
 * beats: for each beat of the bar, by what the part did on the beat before it, the likelihood of a hit on the beat, on the
 * triplet after it (mid), on its swung second eighth (off), and of their combinations; 'any' is for the rest. accents: the strength of a place on
 * each beat next to the average of the part. strengths: how much single hits differ from that, any of them as likely.
 * timing: where a place falls, as a share of the beat, and how much single hits differ from that.
 * Learned from the Groove MIDI Dataset by Google LLC, licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/):
 * Jon Gillick, Adam Roberts, Jesse Engel, Douglas Eck and David Bamman, "Learning to Groove with Inverse Sequence
 * Transformations", ICML 2019. The recordings were turned into the averages below.
 */

// prettier-ignore
export const JAZZ_DRUMMING = {
${text}
};
`;
}

/** Hits per bar as the table counts them: two in the same place are one. */
function densityOf(recordings, part) {
  const hitsIn = cell => (cell === 'none' ? 0 : cell.split('+').length);
  const drummers = [...Map.groupBy(recordings, ({ drummer }) => drummer).values()];
  return mean(
    drummers.map(own => mean(own.flatMap(({ hits }) => barsOf(hits, part)).map(bar => sum(bar.map(hitsIn)))))
  );
}

function report(recordings) {
  for (const { drummer, style, bpm, hits } of recordings) {
    const offbeats = hitsOf(hits, 'ride').filter(({ place }) => place === 'off');
    const swing = median(offbeats.map(({ phase }) => phase)).toFixed(3);
    console.log(`${drummer} ${style} at ${bpm} bpm: ${barCount(hits)} bars, swung eighths of the ride at ${swing}`);
  }
}

const recordings = readRecordings();
report(recordings);
const learnedParts = {};
for (const part of Object.keys(PARTS)) {
  const heard = recordingsWith(recordings, part);
  const bits = evaluate(heard, part);
  console.log(`${part}, bits per bar for a drummer left out of the teaching:`, bits);
  console.log(`${part}: ${densityOf(heard, part).toFixed(2)} hits per bar, every drummer weighing the same`);
  const isBetter = bits.learned < bits.rule;
  if (!isBetter) {
    console.log(`${part}: the pattern that Lyrebird has knows the drummers better, so only the touch is learned`);
  }
  learnedParts[part] = { ...(isBetter && { beats: percentagesOf(learn(heard, part)) }), ...touchOf(heard, part) };
}
writeFileSync(OUTPUT, sourceOf(learnedParts));
console.log(`Wrote ${OUTPUT.pathname}`);
