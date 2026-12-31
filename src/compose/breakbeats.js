/*
 * Breakbeat drum patterns: the syncopated kick and snare shapes of a funk break, with ghost notes (g) between the backbeats. Each part is two bars
 * of 16ths in the pattern notation of music/notation.js.
 */

import { FUNK_DRUMS } from '../learned/funk-drums.js';
import { parsePattern } from '../music/notation.js';
import { playDrumBar, touch, vary } from './drummer.js';

export const BREAKBEATS = {
  /**
   * The Amen-style jungle break: a doubled kick, snares on 2 and 4 with ghost notes leaning into them,
   * and a kick that answers late in the first bar. Played under a ride-like hat line.
   */
  amen: {
    kick: 'X.X.......XX.... X.X.......X.....',
    snare: '....X..g.g..X..g ....X..g.g....X.',
    hat: 'x.o.x.o.x.o.x.o. x.o.x.o.x.o.x.oo'
  },
  /** A chopped edit of the Amen: kicks shuffled, snares stuttering into the next bar, for every fourth bar. */
  amenEdit: {
    kick: 'X.X...X...X..... X.....X.X.......',
    snare: '....X..g.gX.X..g .g..X..gX.g.XgXg',
    hat: 'x.o.x.o.x.o.x.o. x.o.x.o.x.o.xoxo'
  }
};

/** Fill bars that end a phrase: snare rushes towards the next downbeat. */
const FILLS = {
  kick: 'X.........X.....',
  snare: '....X..gX.gXX.XX'
};

const BARS_PER_PATTERN = 2;
const BEATS_PER_BAR = 4;
/** A snare hit softer than this in a pattern is a ghost note. */
const GHOST_BELOW = 0.5;

/**
 * Writes a breakbeat into kick, snare and hat channels.
 * @param {object} builder
 * @param {object} pattern One of BREAKBEATS.
 * @param {{kick:string, snare:string, hat?:string}} channels Channel names; leave hat out to skip it.
 * @param {number} startBar
 * @param {number} bars
 * @param {{fillEvery?:number, variation?:object, variationEvery?:number, pitch?:number, isPlayedByHand?:boolean}} [options]
 *   fillEvery: a fill in the last bar of every n bars (0 for none). variation: another of BREAKBEATS played
 *   in the last bar of every variationEvery bars, the way jungle producers re-chop a break between phrases.
 *   pitch: semitones to re-tune the snare and hats by, as producers re-pitched a sampled break; the kick
 *   keeps its tuning so the low end stays put. isPlayedByHand: as funk drummers play, so that some steps change from bar
 *   to bar and every hit has a touch of its own (see src/learned/funk-drums.js).
 */
export function addBreakbeat(
  builder,
  pattern,
  channels,
  startBar,
  bars,
  { fillEvery = 8, variation = null, variationEvery = 4, pitch = 0, isPlayedByHand = false } = {}
) {
  const tuned = pitch === 0 ? {} : { pitch };
  const playBar = isPlayedByHand ? createHand(builder, `break of ${channels.snare} at ${startBar}`) : playAsWritten;
  for (let bar = 0; bar < bars; bar++) {
    const isFill = fillEvery > 0 && (bar + 1) % fillEvery === 0;
    const isVariation = variation !== null && (bar + 1) % variationEvery === 0;
    const source = isVariation ? variation : pattern;
    const half = bar % BARS_PER_PATTERN;
    const written = {
      kick: isFill ? FILLS.kick : barOf(source.kick, half),
      snare: isFill ? FILLS.snare : barOf(source.snare, half),
      hat: barOf(source.hat, half)
    };
    playBar(builder, (startBar + bar) * BEATS_PER_BAR, written, channels, tuned);
  }
}

function playAsWritten(builder, beat, { kick, snare, hat }, channels, extra) {
  builder.pattern(channels.kick, beat, kick);
  builder.pattern(channels.snare, beat, snare, { extra });
  if (channels.hat) {
    builder.pattern(channels.hat, beat, hat, { extra });
  }
}

/** Has a random generator of its own, so that the rest of the song does not depend on how the break is played. */
function createHand(builder, label) {
  const random = builder.random.fork(label);
  return (_, beat, written, channels, extra) => {
    const { kick, ...tunedVoices } = playedByHand(random, written);
    playDrumBar(builder, beat, { kick }, channels);
    playDrumBar(builder, beat, tunedVoices, { snare: channels.snare, ghost: channels.snare, hat: channels.hat }, extra);
  };
}

/** The velocities of a bar of a break by voice, with the changes and the touch of a drummer. */
function playedByHand(random, { kick, snare, hat }) {
  const { rates, hold } = FUNK_DRUMS;
  const written = {
    kick: hitsOf(kick),
    snare: hitsOf(snare, velocity => velocity >= GHOST_BELOW),
    ghost: hitsOf(snare, velocity => velocity < GHOST_BELOW),
    hat: hitsOf(hat)
  };
  const bar = Object.fromEntries(
    Object.entries(written).map(([voice, hits]) => [voice, vary(random, hits, rates[voice], hold[voice])])
  );
  bar.ghost = bar.ghost.map((isHit, step) => isHit && !bar.snare[step]);
  return Object.fromEntries(
    Object.entries(bar).map(([voice, hits]) => [
      voice,
      hits.map((isHit, step) => (isHit ? touch(random, voice, step, FUNK_DRUMS) : 0))
    ])
  );
}

/** True for each 16th of a one-bar pattern that has a hit of the wanted velocity. */
function hitsOf(pattern, isWanted = () => true) {
  const wanted = parsePattern(pattern).filter(({ velocity }) => isWanted(velocity));
  return Array.from(pattern, (_, step) => wanted.some(hit => hit.step === step));
}

/** One bar (the first or second half) of a two-bar pattern string. */
function barOf(pattern, half) {
  const steps = pattern.replace(/[ |]/g, '');
  const barSteps = steps.length / BARS_PER_PATTERN;
  return steps.slice(half * barSteps, (half + 1) * barSteps);
}
