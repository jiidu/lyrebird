/*
 * Dance moves as poses: where the hands and the feet are at a moment of the beat. Lengths are shares of
 * the dancer's height, x to the right and y up; hands are measured from the shoulders, feet from the floor
 * under the hips. The figure bends its own elbows and knees to reach them (see figure.js).
 */

const BEATS_PER_MOVE = 8;
/** A new move takes over during its first beat. */
const BLEND_BEATS = 1;
const HALF_TURN = Math.PI;

/** Weight shifts from one foot to the other: +1 and -1 on alternating beats. */
const swayAt = beat => Math.cos(beat * HALF_TURN);
/** The foot without weight lifts between the beats. */
const liftAt = (beat, side) => Math.max(0, side * Math.sin(beat * HALF_TURN));

const MOVES = [
  function fistPump(beat, energy) {
    const pump = 0.5 + 0.5 * Math.cos(beat * 2 * HALF_TURN);
    return {
      sway: swayAt(beat) * 0.03,
      hands: [
        [-0.13, -0.16 + 0.03 * pump],
        [0.07, 0.16 + 0.15 * energy * (1 - pump)]
      ],
      feet: [
        [-0.09, 0.05 * liftAt(beat, 1)],
        [0.09, 0.05 * liftAt(beat, -1)]
      ]
    };
  },
  function runningMan(beat, energy) {
    const stride = swayAt(beat);
    return {
      sway: 0,
      hands: [
        [0.08 * stride - 0.04, -0.1 + 0.12 * energy * stride],
        [0.08 * stride + 0.04, -0.1 - 0.12 * energy * stride]
      ],
      feet: [
        [-0.13 * stride, 0.16 * energy * liftAt(beat, 1)],
        [0.13 * stride, 0.16 * energy * liftAt(beat, -1)]
      ]
    };
  },
  function handsInTheAir(beat, energy) {
    const wave = Math.sin(beat * HALF_TURN) * 0.12 * energy;
    return {
      sway: swayAt(beat) * 0.05,
      hands: [
        [-0.08 + wave, 0.27],
        [0.08 + wave, 0.27]
      ],
      feet: [
        [-0.11, 0.03 * liftAt(beat, 1)],
        [0.11, 0.03 * liftAt(beat, -1)]
      ]
    };
  },
  /** Big box, little box: the hands draw boxes in the air, as at every rave of the 90s. */
  function boxes(beat, energy) {
    const isBig = Math.floor(beat) % 2 === 0;
    const reach = (isBig ? 0.17 : 0.05) * (0.6 + 0.4 * energy);
    const raise = Math.floor(beat / 2) % 2 === 0 ? 0.02 : -0.12;
    const upright = Math.floor(beat) % 4 < 2 ? 0 : 0.07;
    return {
      sway: swayAt(beat / 2) * 0.03,
      hands: [
        [-reach + 0.05, raise + upright],
        [reach - 0.05, raise - upright]
      ],
      feet: [
        [-0.12, 0.04 * liftAt(beat, 1)],
        [0.12, 0.04 * liftAt(beat, -1)]
      ]
    };
  },
  function sideStep(beat, energy) {
    const step = Math.sin((beat * HALF_TURN) / 2);
    return {
      sway: step * 0.12,
      hands: [
        [-0.17, -0.02 + 0.14 * energy * step],
        [0.17, -0.02 - 0.14 * energy * step]
      ],
      feet: [
        [-0.08 + 0.05 * step, 0.06 * liftAt(beat, 1)],
        [0.08 + 0.05 * step, 0.06 * liftAt(beat, -1)]
      ]
    };
  }
];

/**
 * @param {number} beat
 * @param {number} moveOffset Which move the dancer starts from, so that a crowd does not move as one.
 * @param {number} energy 0-1 and a little over: how far the arms and the legs go.
 * @returns {{sway:number, crouch:number, hands:Array<[number, number]>, feet:Array<[number, number]>}} Left first.
 */
export function dancePose(beat, moveOffset, energy) {
  const turn = Math.floor(beat / BEATS_PER_MOVE);
  const moveAt = index => MOVES[(index + moveOffset) % MOVES.length](beat, energy);
  const share = Math.min(1, (beat - turn * BEATS_PER_MOVE) / BLEND_BEATS);
  const pose = turn === 0 ? moveAt(0) : blend(moveAt(turn - 1), moveAt(turn), share);
  // The knees give way on every beat, whatever the move.
  return { ...pose, crouch: (0.5 + 0.5 * Math.cos(beat * 2 * HALF_TURN)) * 0.05 * energy };
}

function blend(from, to, share) {
  const mix = (a, b) => a + (b - a) * share;
  const mixPoints = (a, b) => a.map((point, index) => point.map((value, axis) => mix(value, b[index][axis])));
  return { sway: mix(from.sway, to.sway), hands: mixPoints(from.hands, to.hands), feet: mixPoints(from.feet, to.feet) };
}
