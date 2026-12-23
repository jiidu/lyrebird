/*
 * What leads into the next hard section: a drum roll, a rising effect, or both. Each build-up of a song draws its own
 * pair and never repeats the one before it, because the same roll every time gives the drop away.
 */

/** Rolls as stages: up to each share of the length, one hit every so many beats. Pitches are in semitones. */
export const ROLLS = {
  /** The 90s rave build-up: denser, louder and higher, as when a sampler's pitch is turned while the roll runs. */
  rising: {
    stages: [
      { until: 0.5, spacing: 0.5 },
      { until: 0.875, spacing: 0.25 },
      { until: 1, spacing: 0.125 }
    ],
    pitches: [-4, 9]
  },
  falling: {
    stages: [
      { until: 0.5, spacing: 0.5 },
      { until: 1, spacing: 0.25 }
    ],
    pitches: [6, -8]
  },
  /** Triplets pull against the straight beat. */
  triplets: {
    stages: [
      { until: 0.5, spacing: 1 / 3 },
      { until: 1, spacing: 1 / 6 }
    ],
    pitches: [0, 0]
  },
  /** Stops short: the silence before the drop is what is heard. */
  halting: {
    stages: [
      { until: 0.5, spacing: 0.5 },
      { until: 0.75, spacing: 0.25 }
    ],
    pitches: [-2, 3]
  },
  /** Every third 16th, tumbling over the beat. */
  tumbling: {
    stages: [
      { until: 0.75, spacing: 0.75 },
      { until: 1, spacing: 0.25 }
    ],
    pitches: [5, -5]
  }
};
const VELOCITIES = [0.2, 1];
/** Thirds of a beat do not add up exactly: a hit this close to the end belongs to the next section. */
const TOLERANCE_BEATS = 0.01;
const RISER_VELOCITY = 0.8;
/** The first note of the toms' range: a floor tom. */
const DRUM_NOTE = 48;

/**
 * @param {object} builder
 * @param {{drum:string|null, roll?:object, riser:string|null}} buildUp The channels of the drum and of the effect.
 * @param {number} endBeat Where the next section starts.
 * @param {{rollBeats:number, riserBeats:number}} lengths
 */
export function addBuildUp(builder, { drum, roll, riser }, endBeat, { rollBeats, riserBeats }) {
  if (drum) {
    addRoll(builder, drum, roll, endBeat - rollBeats, rollBeats);
  }
  if (riser) {
    builder.note(riser, endBeat - riserBeats, DRUM_NOTE, riserBeats, RISER_VELOCITY);
  }
}

function addRoll(builder, channel, { stages, pitches: [fromPitch, toPitch] }, startBeat, lengthBeats) {
  const [fromVelocity, toVelocity] = VELOCITIES;
  let offset = 0;
  while (offset < lengthBeats - TOLERANCE_BEATS) {
    const progress = offset / lengthBeats;
    const stage = stages.find(({ until }) => progress < until);
    if (!stage) {
      return;
    }
    const velocity = fromVelocity + (toVelocity - fromVelocity) * progress;
    builder.note(channel, startBeat + offset, DRUM_NOTE, stage.spacing, velocity, {
      pitch: fromPitch + (toPitch - fromPitch) * progress
    });
    offset += stage.spacing;
  }
}

/**
 * Draws build-ups one after another.
 * @param {object} random
 * @param {Array<object>} choices See addBuildUp; at least two.
 * @returns {() => object} The next one, never the same twice in a row.
 */
export function createBuildUps(random, choices) {
  let previous = null;
  return () => {
    previous = random.pick(choices.filter(choice => choice !== previous));
    return previous;
  };
}
