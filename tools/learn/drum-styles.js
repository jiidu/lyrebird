/*
 * Finds the styles that a set of drum recordings is played in, by expectation maximization: every recording belongs to
 * a style, and a style tells how often each voice hits at each step of a bar.
 */

import { GROOVE_VOICES, STEPS, drummersOf, isHit, range, sum, weightOf } from './drum-bars.js';

const ROUNDS = 40;
const ATTEMPTS = 60;
/** The overall rates count as this many bars in every style, so that no step of it is quite certain. */
const PRIOR_BARS = 4;
const MOST_STYLES = 6;
const FEWEST_DRUMMERS = 2;

const CELLS = GROOVE_VOICES.flatMap(voice => range(STEPS).map(step => ({ voice, step })));

/** What a recording does: how many of its bars, as weighed, have a hit in each cell. */
function summarize(recording) {
  const weight = weightOf(recording);
  return {
    recording,
    bars: weight * recording.bars.length,
    hits: CELLS.map(({ voice, step }) => weight * recording.bars.filter(bar => isHit(bar, voice, step)).length)
  };
}

function ratesOf(summaries, shares, prior) {
  const bars = sum(summaries.map((summary, index) => shares[index] * summary.bars));
  return CELLS.map((_, cell) => {
    const hits = sum(summaries.map((summary, index) => shares[index] * summary.hits[cell]));
    return (hits + PRIOR_BARS * prior[cell]) / (bars + PRIOR_BARS);
  });
}

const logLikelihood = ({ hits, bars }, rates) =>
  sum(rates.map((rate, cell) => hits[cell] * Math.log(rate) + (bars - hits[cell]) * Math.log(1 - rate)));

/** The logarithm of a sum of likelihoods too small to be written out. */
function logSum(logs) {
  const largest = Math.max(...logs);
  return largest + Math.log(sum(logs.map(log => Math.exp(log - largest))));
}

function fitOnce(summaries, count, prior, random) {
  let shares = range(count).map(() => summaries.map(() => 0));
  summaries.forEach((_, index) => (shares[random.int(0, count - 1)][index] = 1));
  let styles;
  for (let round = 0; round < ROUNDS; round++) {
    styles = shares.map(own => ({
      weight: (sum(own) + 1) / (summaries.length + count),
      rates: ratesOf(summaries, own, prior)
    }));
    const logs = summaries.map(summary =>
      styles.map(style => Math.log(style.weight) + logLikelihood(summary, style.rates))
    );
    shares = styles.map((_, style) => logs.map(own => Math.exp(own[style] - logSum(own))));
  }
  return { styles, shares, fit: totalLikelihood(summaries, styles) };
}

const totalLikelihood = (summaries, styles) =>
  sum(
    summaries.map(summary =>
      logSum(styles.map(({ weight, rates }) => Math.log(weight) + logLikelihood(summary, rates)))
    )
  );

/** Styles that several drummers share. An attempt with a style that only one of them plays is thrown away. */
function fitStyles(recordings, count, random) {
  const summaries = recordings.map(summarize);
  const everyone = ratesOf(
    summaries,
    summaries.map(() => 1),
    CELLS.map(() => 0.5)
  );
  let best = null;
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const model = fitOnce(summaries, count, everyone, random);
    const isShared = model.shares.every(
      own => drummersOf(recordings.filter((_, index) => own[index] > 0.5)).length >= FEWEST_DRUMMERS
    );
    if (isShared && (!best || model.fit > best.fit)) {
      best = model;
    }
  }
  return best;
}

/** Bits that the styles need to tell what the whole kit does in a bar. */
function bitsPerBar(recordings, styles) {
  const summaries = recordings.map(summarize);
  return -totalLikelihood(summaries, styles) / Math.LN2 / sum(summaries.map(({ bars }) => bars));
}

/** The mean of the bits for each drummer, when the styles have been learned from the others. */
export function bitsOnUnseen(recordings, count, random) {
  return drummersOf(recordings).map(drummer => {
    const seen = recordings.filter(recording => recording.drummer !== drummer);
    const model = fitStyles(seen, count, random);
    return (
      model &&
      bitsPerBar(
        recordings.filter(recording => recording.drummer === drummer),
        model.styles
      )
    );
  });
}

/** As many styles as several drummers share. Every one has a weight, rates by voice and the recordings that are in it. */
export function learnStyles(recordings, random) {
  for (let count = MOST_STYLES; count > 0; count--) {
    const model = fitStyles(recordings, count, random);
    if (model) {
      return model.styles.map(({ rates }, style) => {
        const members = recordings.filter((_, index) => model.shares[style][index] > 0.5);
        return { weight: members.length, members, rates: byVoice(rates) };
      });
    }
  }
  throw new Error('No style is shared by several drummers');
}

const byVoice = rates =>
  Object.fromEntries(GROOVE_VOICES.map((voice, index) => [voice, rates.slice(index * STEPS, (index + 1) * STEPS)]));
