/* What drummers do with a groove: how it changes from bar to bar, its fills, and the touch and timing of every voice. */

import { PHRASE_BARS, STEPS, isHit, mean, median, range, sum, weightOf } from './drum-bars.js';

const BEATS = 4;
const STEPS_PER_BEAT = STEPS / BEATS;
/** Grooves are two bars long, and phrases eight. */
const GROOVE_BARS = 2;
const LONG_PHRASE_BARS = 2 * PHRASE_BARS;
/** A fill has at least this many snare and tom hits that are not in the groove. */
const FEWEST_FILL_HITS = 3;
const LONGEST_REST = 3;
/** How many bars of evidence a context needs before it is trusted more than its step alone. */
const TRUST_BARS = 6;
/** The spread of fewer hits than this says little. */
const FEWEST_FOR_SPREAD = 8;
/** Turns the median distance from the median into a standard deviation, without letting flams and slips decide it. */
const DEVIATION_FROM_MEDIAN = 1.48;

const isLineHit = (bar, step) => isHit(bar, 'snare', step) || isHit(bar, 'tom', step);

/** The groove of a recording: what most of its bars do, one bar for odd and one for even bars. */
function usualLine(recording) {
  return range(GROOVE_BARS).map(half => {
    const bars = recording.bars.filter((_, index) => index % GROOVE_BARS === half);
    return range(STEPS).map(step => mean(bars.map(bar => (isLineHit(bar, step) ? 1 : 0))) > 0.5);
  });
}

/** The beat from which a bar leaves its groove for a fill that lasts to the end of the bar, or null. */
function fillStart(bar, usual) {
  const added = range(BEATS).map(
    beat =>
      range(STEPS_PER_BEAT).filter(offset => {
        const step = beat * STEPS_PER_BEAT + offset;
        return isLineHit(bar, step) && !usual[step];
      }).length
  );
  let start = BEATS;
  while (start > 0 && added[start - 1] > 0) {
    start--;
  }
  return sum(added.slice(start)) >= FEWEST_FILL_HITS ? start : null;
}

/** The recordings with the start of the fill of each bar. */
export function markFills(recordings) {
  return recordings.map(recording => {
    const usual = usualLine(recording);
    return { ...recording, fills: recording.bars.map((bar, index) => fillStart(bar, usual[index % GROOVE_BARS])) };
  });
}

/** How often each bar of eight has a fill, on which beat fills start, and what is played in them. */
export function learnFills(recordings) {
  const bars = recordings.flatMap(recording =>
    recording.bars.map((bar, index) => ({
      bar,
      start: recording.fills[index],
      place: index % LONG_PHRASE_BARS,
      weight: weightOf(recording)
    }))
  );
  const fills = bars.filter(({ start }) => start !== null);
  const share = (all, isWanted) =>
    sum(all.filter(isWanted).map(({ weight }) => weight)) / sum(all.map(({ weight }) => weight));
  const inFill = step => fills.filter(({ start }) => step >= start * STEPS_PER_BEAT);
  const rates = voice => range(STEPS).map(step => share(inFill(step), ({ bar }) => isHit(bar, voice, step)) || 0);
  return {
    count: fills.length,
    chances: range(LONG_PHRASE_BARS).map(place =>
      share(
        bars.filter(bar => bar.place === place),
        ({ start }) => start !== null
      )
    ),
    starts: range(BEATS).map(beat => share(fills, ({ start }) => start === beat)),
    line: range(STEPS).map(step => lineChances(inFill(step), step, share)),
    tomShare: range(STEPS).map(
      step =>
        share(
          inFill(step).filter(({ bar }) => isLineHit(bar, step)),
          ({ bar }) => isHit(bar, 'tom', step)
        ) || 0
    ),
    rates: Object.fromEntries(['kick', 'ghost', 'hat', 'openHat'].map(voice => [voice, rates(voice)]))
  };
}

/** The chance of a hit on the snare or a tom after a rest of 1, 2 and 3 or more steps. */
function lineChances(bars, step, share) {
  const hits = ({ bar }) => isLineHit(bar, step);
  const atThisStep = share(bars, hits) || 0;
  return range(LONGEST_REST).map(index => {
    const after = bars.filter(({ bar }) => restBefore(bar, step) === index + 1);
    const weight = sum(after.map(bar => bar.weight));
    return ((share(after, hits) || 0) * weight + TRUST_BARS * atThisStep) / (weight + TRUST_BARS);
  });
}

function restBefore(bar, step) {
  const rest = range(LONGEST_REST - 1).findIndex(index => step - index - 1 >= 0 && isLineHit(bar, step - index - 1));
  return rest < 0 ? LONGEST_REST : rest + 1;
}

/**
 * How much of its groove a bar holds on to: each step does what the groove does with this chance, and is otherwise played
 * anew. Two bars of the same groove are then alike by the square of it. alike tells the same of the two bars of a groove.
 * ratesOf gives the rates of the style that a recording belongs to.
 */
export function learnHold(recordings, voice, ratesOf) {
  const likeness = lag => {
    let together = 0;
    let alone = 0;
    for (const recording of recordings) {
      const rates = ratesOf(recording)[voice];
      for (let index = lag; index < recording.bars.length; index++) {
        if (recording.fills[index] !== null || recording.fills[index - lag] !== null) {
          continue;
        }
        rates.forEach((rate, step) => {
          const [now, before] = [index, index - lag].map(
            bar => (isHit(recording.bars[bar], voice, step) ? 1 : 0) - rate
          );
          together += weightOf(recording) * now * before;
          alone += (weightOf(recording) * (now ** 2 + before ** 2)) / 2;
        });
      }
    }
    return Math.max(0, together / alone);
  };
  const repeated = likeness(PHRASE_BARS);
  return { hold: Math.sqrt(repeated), alike: Math.min(1, likeness(1) / repeated) };
}

/** The usual velocity at each step, each recording counting the same, and how much it differs from bar to bar. */
export function learnVelocities(recordings, voice) {
  const spreads = [];
  const usual = range(STEPS).map(step => {
    const levels = recordings.flatMap(({ bars }) => {
      const velocities = bars.filter(bar => isHit(bar, voice, step)).map(bar => bar[voice][step]);
      if (velocities.length === 0) {
        return [];
      }
      if (velocities.length >= FEWEST_FOR_SPREAD) {
        spreads.push(
          Math.sqrt(mean(velocities.map(velocity => (velocity - mean(velocities)) ** 2))) / mean(velocities)
        );
      }
      return [mean(velocities)];
    });
    return levels.length > 0 ? mean(levels) : null;
  });
  const average = mean(usual.filter(level => level !== null));
  return { usual: usual.map(level => level ?? average), spread: median(spreads) };
}

/** In beats: how late a voice is in the kit, and the standard deviation of that within a recording. */
export function learnTiming(recordings, voice) {
  const own = recordings.map(({ lateness }) => lateness[voice]).filter(values => values.length >= FEWEST_FOR_SPREAD);
  const spread = values => {
    const usual = median(values);
    return DEVIATION_FROM_MEDIAN * median(values.map(value => Math.abs(value - usual)));
  };
  return { late: median(own.map(median)) / STEPS_PER_BEAT, spread: median(own.map(spread)) / STEPS_PER_BEAT };
}
