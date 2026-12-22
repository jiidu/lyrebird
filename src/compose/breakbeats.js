/*
 * Breakbeat drum patterns: the syncopated kick and snare shapes of funk breaks that big beat, nu-skool
 * breaks and drum & bass are built on, with ghost notes (g) between the backbeats. Each part is two bars
 * of 16ths in the pattern notation of music/notation.js.
 */

export const BREAKBEATS = {
  /** Big beat (Chemical Brothers era): heavy, straight-ahead, a dragging kick in the second bar. */
  bigBeat: {
    kick: 'X.....x...x..... X.x.......x.....',
    snare: '....X..g.g..X... ....X..g....X..g',
    hat: 'x.o.x.o.x.o.x.o. x.o.x.o.x.o.x.oo'
  },
  /** Nu-skool breaks: busier hats, kicks pushed off the beat. */
  nuSkool: {
    kick: 'X......x..x..... X.....x....x....',
    snare: '....X.......X... ....X..g.g..X.g.',
    hat: 'xoxoxoxoxoxoxoxo xoxoxoxoxoxoxoxo'
  },
  /** A funk break: kicks answering each other, ghost snares everywhere. */
  funky: {
    kick: 'X..x......X..x.. X.....x...X.....',
    snare: '....X..g.g..X..g ..g.X..g....X...',
    hat: 'x.x.x.x.x.x.x.x. x.x.x.x.x.x.xxx.'
  },
  /** Drum & bass two-step: kick on 1 and the "and" of 3, snare on 2 and 4. */
  twoStep: {
    kick: 'X.........X..... X.........X.....',
    snare: '....X.......X... ....X.......X...',
    hat: 'x.ox.ox.x.ox.ox. x.ox.ox.x.ox.oxo'
  },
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
  },
  /** A rolling, Amen-flavoured variation of the two-step with doubled kicks and ghost snares. */
  rolling: {
    kick: 'X.X.......X..... X.........XX....',
    snare: '....X..g.g..X..g .g..X..g.g..X...',
    hat: 'x.ox.ox.x.ox.ox. x.ox.ox.x.ox.oxo'
  }
};

/** Fill bars that end a phrase: snare rushes towards the next downbeat. */
const FILLS = {
  kick: 'X.........X.....',
  snare: '....X..gX.gXX.XX'
};

const BARS_PER_PATTERN = 2;
const BEATS_PER_BAR = 4;

/**
 * Writes a breakbeat into kick, snare and hat channels.
 * @param {object} builder
 * @param {object} pattern One of BREAKBEATS.
 * @param {{kick:string, snare:string, hat?:string}} channels Channel names; leave hat out to skip it.
 * @param {number} startBar
 * @param {number} bars
 * @param {{fillEvery?:number, variation?:object, variationEvery?:number, pitch?:number}} [options]
 *   fillEvery: a fill in the last bar of every n bars (0 for none). variation: another of BREAKBEATS played
 *   in the last bar of every variationEvery bars, the way jungle producers re-chop a break between phrases.
 *   pitch: semitones to re-tune the snare and hats by, as producers re-pitched a sampled break; the kick
 *   keeps its tuning so the low end stays put.
 */
export function addBreakbeat(
  builder,
  pattern,
  channels,
  startBar,
  bars,
  { fillEvery = 8, variation = null, variationEvery = 4, pitch = 0 } = {}
) {
  const tuned = pitch === 0 ? {} : { extra: { pitch } };
  for (let bar = 0; bar < bars; bar++) {
    const beat = (startBar + bar) * BEATS_PER_BAR;
    const isFill = fillEvery > 0 && (bar + 1) % fillEvery === 0;
    const isVariation = variation !== null && (bar + 1) % variationEvery === 0;
    const source = isVariation ? variation : pattern;
    const half = bar % BARS_PER_PATTERN;
    builder.pattern(channels.kick, beat, isFill ? FILLS.kick : barOf(source.kick, half));
    builder.pattern(channels.snare, beat, isFill ? FILLS.snare : barOf(source.snare, half), tuned);
    if (channels.hat) {
      builder.pattern(channels.hat, beat, barOf(source.hat, half), tuned);
    }
  }
}

/** One bar (the first or second half) of a two-bar pattern string. */
function barOf(pattern, half) {
  const steps = pattern.replace(/[ |]/g, '');
  const barSteps = steps.length / BARS_PER_PATTERN;
  return steps.slice(half * barSteps, (half + 1) * barSteps);
}
