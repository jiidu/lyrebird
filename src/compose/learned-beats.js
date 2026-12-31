/*
 * Rhythms put together from what has been learned of real music (see learned/electronic-rhythms.js): a bar of four beats,
 * each filled as often in one way or another as the recordings fill it, and bars that vary as much as theirs do.
 */

const STEPS_PER_BEAT = 4;
const STEPS_PER_BAR = 16;
const BEATS_PER_BAR = 4;
const STEP_BEATS = 1 / STEPS_PER_BEAT;
const HIT = 'x';
/** The 16th of a beat where the open hat of dance music answers the kick. */
const HALFWAY_STEP = 2;
/** Drums have no pitch of their own to give. */
const DRUM_NOTE = 60;
/** A swing of 1 delays every second 16th by a third of a 16th (see music/song-builder.js). */
const FULL_SWING_16THS = 1 / 3;

/** Bass rhythms: two of two bars, which share their first bar. */
const BASS_BARS = 4;
const BASS_TRIES = 200;
const FEWEST_BASS_NOTES = 3;
const OFFBEATS = [2, 6, 10, 14];
/** Steps at least this strong, next to the strongest step of the lows, are accented. */
const BASS_ACCENT = 0.55;

/**
 * How likely a beat has to be copied for it to be the same as often as measured: a beat that is drawn anew is now and
 * then the same by chance.
 */
function chanceToCopy(measuredShare, cells) {
  const weights = Object.values(cells);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const byChance = weights.reduce((sum, weight) => sum + (weight / total) ** 2, 0);
  return Math.max(0, (measuredShare - byChance) / (1 - byChance));
}

/** One beat after another, each often the same as the one before it. */
function drawBar(random, { cells, alike }) {
  const bar = [];
  cells.forEach((beatCells, beat) => {
    const isCopy = beat > 0 && random.chance(chanceToCopy(alike, beatCells));
    bar.push(isCopy ? bar[beat - 1] : random.weighted(beatCells));
  });
  return bar;
}

const stepsOf = bar =>
  bar.flatMap((cell, beat) =>
    [...cell].flatMap((symbol, step) => (symbol === HIT ? [beat * STEPS_PER_BEAT + step] : []))
  );

/**
 * A rhythm in one band of the sound. It has a home bar that it keeps coming back to, and each beat leaves it now and then.
 * @param {object} random
 * @param {object} genreRhythms One of ELECTRONIC_RHYTHMS.
 * @param {'low'|'mid'|'high'} band
 * @returns {() => number[]} Gives the 16ths of the next bar that are heard, 0–15. The first bar is the home bar.
 */
export function createLearnedRhythm(random, genreRhythms, band) {
  const table = {
    cells: genreRhythms.cells[band],
    alike: genreRhythms.alike[band],
    kept: genreRhythms.kept[band]
  };
  const home = drawBar(random, table);
  let isFirst = true;
  return () => {
    if (isFirst) {
      isFirst = false;
      return stepsOf(home);
    }
    const bar = home.map((cell, beat) => {
      const beatCells = table.cells[beat];
      // Two bars in a row are the same when both of them are at home.
      return random.chance(Math.sqrt(chanceToCopy(table.kept, beatCells))) ? cell : random.weighted(beatCells);
    });
    return stepsOf(bar);
  };
}

/** How hard each 16th of a bar is played, from soft to 1, by how strong it is in the recordings. */
export function learnedVelocities(genreRhythms, band, { soft = 0.45 } = {}) {
  const accents = genreRhythms.accents[band];
  const strongest = Math.max(...accents);
  return accents.map(accent => soft + (1 - soft) * (accent / strongest));
}

/** How much a song swings, for the swing of a SongBuilder: drawn from what the recordings do, most of them hardly at all. */
export function drawSwing(random, genreRhythms) {
  return Math.min(1, random.pick(genreRhythms.swing) / FULL_SWING_16THS);
}

/**
 * How well a pattern suits the recordings, by where they are heard: a weight for random.weighted. It is the likelihood of
 * one of its beats on the average; that of the whole bar would leave only the likeliest pattern to choose from.
 * @param {string} pattern One bar in the notation of music/notation.js.
 */
export function likelihoodOf(pattern, genreRhythms, band) {
  const ofBar = [...pattern].reduce((product, symbol, step) => {
    const share = genreRhythms.hits[band][step];
    return product * (symbol === '.' ? 1 - share : share);
  }, 1);
  return ofBar ** (1 / BEATS_PER_BAR);
}

/**
 * Closed hats, and an open one halfway between two kicks, as often and as hard as in the recordings.
 * @param {object} builder
 * @param {object} options
 * @param {{startBar:number, bars:number}} options.section
 * @param {object} options.genreRhythms
 * @param {() => number[]} options.nextBar From createLearnedRhythm. Shared by the sections, so that the groove goes on.
 * @param {string} options.closed Channel name.
 * @param {string} [options.open] Channel name. Without it the closed hat plays those steps too.
 * @param {number} [options.velocity]
 */
export function addLearnedHats(builder, { section, genreRhythms, nextBar, closed, open = closed, velocity = 1 }) {
  const velocities = learnedVelocities(genreRhythms, 'high');
  forEachHit(section, nextBar, (beat, step) => {
    const channel = step % STEPS_PER_BEAT === HALFWAY_STEP ? open : closed;
    builder.note(channel, beat, DRUM_NOTE, STEP_BEATS, velocities[step] * velocity);
  });
}

/**
 * Percussion or ghost notes on the 16ths where the middle of the recordings is heard, apart from those that other drums
 * of the song already play.
 * @param {object} builder
 * @param {object} options As for addLearnedHats, with the channel and leaveOut, the 16ths of the other drums.
 */
export function addLearnedPercussion(
  builder,
  { section, genreRhythms, nextBar, channel, leaveOut, soft, velocity = 1 }
) {
  const velocities = learnedVelocities(genreRhythms, 'mid', { soft });
  forEachHit(section, nextBar, (beat, step) => {
    if (!leaveOut.includes(step)) {
      builder.note(channel, beat, DRUM_NOTE, STEP_BEATS, velocities[step] * velocity);
    }
  });
}

function forEachHit({ startBar, bars }, nextBar, play) {
  for (let bar = startBar; bar < startBar + bars; bar++) {
    for (const step of nextBar()) {
      play(bar * BEATS_PER_BAR + step * STEP_BEATS, step);
    }
  }
}

/**
 * Two-bar bass rhythms for compose/bass-phrases.js, from where the lows of the recordings are heard besides the kick.
 * @param {object} random
 * @param {object} genreRhythms
 * @param {{leaveOut?:number[], startsOnRoot?:boolean}} options leaveOut: the 16ths of a bar that belong to the drums.
 *   startsOnRoot: the first bar has a note on its first step whatever is drawn, for basses that carry the harmony.
 * @returns {string[]} The rhythm that repeats and the one that ends every phrase.
 */
export function drawBassRhythms(random, genreRhythms, { leaveOut = [], startsOnRoot = false }) {
  const nextBar = createLearnedRhythm(random, genreRhythms, 'low');
  const velocities = learnedVelocities(genreRhythms, 'low', { soft: 0 });
  const bars = [];
  for (let tries = 0; bars.length < BASS_BARS && tries < BASS_TRIES; tries++) {
    const steps = nextBar().filter(step => !leaveOut.includes(step));
    // Bars where only the kick was heard say nothing about a bass.
    if (steps.length >= FEWEST_BASS_NOTES) {
      bars.push(steps);
    }
  }
  while (bars.length < BASS_BARS) {
    bars.push(OFFBEATS);
  }
  const written = bars.map((steps, index) => {
    const isStart = startsOnRoot && index % 2 === 0;
    return Array.from({ length: STEPS_PER_BAR }, (_, step) => {
      if (!steps.includes(step) && !(isStart && step === 0)) {
        return '.';
      }
      return velocities[step] > BASS_ACCENT ? 'X' : 'x';
    }).join('');
  });
  return [`${written[0]}  ${written[1]}`, `${written[0]}  ${written[3]}`];
}
