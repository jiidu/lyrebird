/*
 * A drummer who has learned from human ones (see src/learned). It draws a groove of two bars in one of their styles, and
 * then plays it over and over the way they do: most of it stays, some of it is played anew, and now and then comes a fill.
 * A bar has the velocities of each voice by the 16th, 0 for a rest.
 */

const STEPS_PER_BAR = 16;
const STEP_BEATS = 0.25;
const STEPS_PER_BEAT = 4;
const BEATS_PER_BAR = 4;
const GROOVE_VOICES = ['kick', 'snare', 'ghost', 'hat', 'openHat'];
/** A groove without these would be a mistake of chance: every bar needs something to move on and something to answer it. */
const FEWEST_KICKS = 2;
const FEWEST_SNARES = 1;
const MOST_ATTEMPTS = 50;
/** Toms are tuned; the other drums have no pitch of their own. */
const TOM_NOTE = 45;
const UNPITCHED_NOTE = 60;
/** The softest hit that is still heard. */
const SOFTEST = 0.12;

const steps = Array.from({ length: STEPS_PER_BAR }, (_, step) => step);
const isBar = bar =>
  bar.kick.filter(Boolean).length >= FEWEST_KICKS && bar.snare.filter(Boolean).length >= FEWEST_SNARES;

/**
 * @param {object} random
 * @param {object} lessons What has been learned of a style of music, such as HIP_HOP_DRUMS. Its backbone, if it has one,
 *   is { kick, snare, hat }: the steps that these voices hit in every bar, outside the fills.
 * @returns {{groove: object[], barAt: (bar:number) => object}} The two bars of the groove, and a new version of it for a
 *   bar counted from the start of a section.
 */
export function createDrummer(random, lessons) {
  const { rates } = lessons.styles[random.weighted(lessons.styles.map(({ weight }) => weight))];
  const { backbone } = lessons;
  const first = withBackbone(
    drawBar(random, voice => playAnew(random, rates[voice])),
    backbone
  );
  const second = withBackbone(
    drawBar(random, voice => vary(random, first[voice], rates[voice], lessons.alike[voice])),
    backbone
  );
  const groove = [first, second];

  function barAt(index) {
    const usual = groove[index % groove.length];
    const { chances } = lessons.fills;
    const varied = eachVoice(voice => vary(random, usual[voice], rates[voice], lessons.hold[voice]));
    const played = withBackbone(varied, backbone);
    const bar = random.chance(chances[index % chances.length]) ? withFill(random, played, lessons.fills) : played;
    return withTouch(random, onePerHand(bar), lessons);
  }

  return { groove, barAt };
}

const eachVoice = play => Object.fromEntries(GROOVE_VOICES.map(voice => [voice, play(voice)]));

function drawBar(random, play) {
  let bar = eachVoice(play);
  for (let attempt = 1; attempt < MOST_ATTEMPTS && !isBar(bar); attempt++) {
    bar = eachVoice(play);
  }
  return bar;
}

/**
 * The hits that a listener counts the bar by. The snare has no others: the ones that were drawn elsewhere become ghost
 * notes, since a loud one hides where the beat is.
 */
function withBackbone(bar, backbone) {
  if (!backbone) {
    return bar;
  }
  const isBackbeat = step => backbone.snare.includes(step);
  return {
    ...bar,
    kick: bar.kick.map((isHit, step) => isHit || backbone.kick.includes(step)),
    snare: bar.snare.map((_, step) => isBackbeat(step)),
    ghost: bar.ghost.map((isHit, step) => isHit || (bar.snare[step] && !isBackbeat(step))),
    hat: bar.hat.map((isHit, step) => isHit || backbone.hat.includes(step))
  };
}

const playAnew = (random, rates) => rates.map(rate => random.chance(rate));

/** Holds on to each step of a voice, hit or rest, with the given chance, and plays the others anew. */
export function vary(random, usual, rates, hold) {
  return usual.map((isHit, step) => (random.chance(hold) ? isHit : random.chance(rates[step])));
}

/** A fill takes over from one of the beats to the end of the bar: a line on the snare and the toms. */
function withFill(random, bar, { starts, line, tomShare, rates }) {
  const start = Number(random.weighted(starts)) * STEPS_PER_BEAT;
  const filled = { ...bar, tom: steps.map(() => false) };
  for (const voice of GROOVE_VOICES) {
    filled[voice] = bar[voice].map((isHit, step) => (step < start ? isHit : random.chance(rates[voice]?.[step] ?? 0)));
  }
  let rest = line[0].length;
  for (const step of steps.slice(start)) {
    const isHit = random.chance(line[step][rest - 1]);
    if (isHit) {
      filled[random.chance(tomShare[step]) ? 'tom' : 'snare'][step] = true;
    }
    rest = isHit ? 1 : Math.min(rest + 1, line[0].length);
  }
  return filled;
}

/** The snare is hit once at a time, and a hat is either open or closed. */
function onePerHand(bar) {
  return {
    ...bar,
    ghost: bar.ghost.map((isHit, step) => isHit && !bar.snare[step]),
    hat: bar.hat.map((isHit, step) => isHit && !bar.openHat[step])
  };
}

/** The velocities of a bar, no two hits quite the same. */
function withTouch(random, bar, lessons) {
  return Object.fromEntries(
    Object.entries(bar).map(([voice, hits]) => [
      voice,
      hits.map((isHit, step) => (isHit ? touch(random, voice, step, lessons) : 0))
    ])
  );
}

/** The velocity of a hit: what is usual for its voice and step, give or take what drummers do. */
export function touch(random, voice, step, { velocities, spreads }) {
  const velocity = velocities[voice][step] * (1 + random.float(-spreads[voice], spreads[voice]));
  return Math.min(1, Math.max(SOFTEST, velocity));
}

/** Plays a bar. channels names the channel of each voice; voices without one are left out. */
export function playDrumBar(builder, startBeat, bar, channels, extra = {}) {
  for (const [voice, velocities] of Object.entries(bar)) {
    if (!channels[voice]) {
      continue;
    }
    const note = voice === 'tom' ? TOM_NOTE : UNPITCHED_NOTE;
    velocities.forEach((velocity, step) => {
      if (velocity > 0) {
        builder.note(channels[voice], startBeat + step * STEP_BEATS, note, STEP_BEATS, velocity, extra);
      }
    });
  }
}

/** Where a voice of the groove hits in its two bars, as { offset, beats, velocity }: each hit is held until the next. */
export function hitsOfGroove({ groove }, voice, { velocities }) {
  const hits = groove.flatMap((bar, index) =>
    steps
      .filter(step => bar[voice][step])
      .map(step => ({ offset: index * BEATS_PER_BAR + step * STEP_BEATS, velocity: velocities[voice][step] }))
  );
  const end = groove.length * BEATS_PER_BAR;
  return hits.map((hit, index) => ({ ...hit, beats: (hits[index + 1]?.offset ?? end) - hit.offset }));
}
