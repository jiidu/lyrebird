/* A low-poly rally hatchback seen from behind, and the dust it throws up. */

import { fillPolygon } from './projection.js';

/** The colours of the parts, which the boxes below refer to by name. */
const RALLY_PAINT = { body: [206, 202, 188], stripe: [216, 38, 28], glass: [26, 30, 40], rubber: [18, 18, 20] };
const LIGHT_DIM = [150, 20, 16];
const LIGHT_BRIGHT = [255, 96, 60];
const LIGHT_FRAME = [40, 10, 12];
const DUST = '190 150 116';

/** Light on each face of a box, as a multiplier of its colour. */
const SHADE = { back: 0.82, top: 1.1, left: 0.62, right: 0.5 };

/**
 * Boxes from the ground up: [half width at the bottom, half width at the top], [bottom, top],
 * [rear, front] at the bottom and [rear, front] at the top, and the part whose colour it has. Metres, the car's centre at zero.
 */
const WHEELS = [-0.74, 0.74].flatMap(x =>
  [1.25, -1.3].map(z => ({ x, widths: [0.16, 0.16], heights: [0, 0.6], bottom: [z - 0.3, z + 0.3], part: 'rubber' }))
);
const BODY = [
  { widths: [0.86, 0.9], heights: [0.28, 0.62], bottom: [-1.95, 1.95], part: 'body' },
  { widths: [0.9, 0.84], heights: [0.62, 0.92], bottom: [-1.95, 1.9], top: [-1.9, 1.7], part: 'stripe' },
  { widths: [0.8, 0.62], heights: [0.92, 1.36], bottom: [-1.8, 0.8], top: [-1.35, 0.2], part: 'glass' },
  { widths: [0.64, 0.6], heights: [1.36, 1.42], bottom: [-1.4, 0.25], part: 'body' },
  // The spoiler stands on two posts at the top of the rear window.
  ...[-0.5, 0.5].map(x => ({ x, widths: [0.05, 0.05], heights: [1.2, 1.46], bottom: [-1.62, -1.45], part: 'stripe' })),
  { widths: [0.7, 0.7], heights: [1.44, 1.52], bottom: [-1.85, -1.4], part: 'stripe' }
];
/** Flat details on the back of the car: [left, right, bottom, top]. */
const TAIL_LIGHTS = [
  [-0.82, -0.46, 0.66, 0.86],
  [0.46, 0.82, 0.66, 0.86]
];
const NUMBER_PLATE = [-0.27, 0.27, 0.4, 0.56];
const REAR = -1.97;

/**
 * @param {{x:number, y:number, z:number, yaw:number, pitch:number}} pose pitch is the slope of the road under the
 *   car, in radians, uphill positive.
 * @param {number} glow Tail light brightness, 0–1.
 * @param {object} [paint] The colours of the parts.
 */
export function drawCar(context, view, pose, glow, paint = RALLY_PAINT) {
  const place = createPlacer(view, pose);
  for (const box of [...WHEELS, ...BODY]) {
    drawBox(context, place, { ...box, color: paint[box.part] });
  }
  const lights = LIGHT_DIM.map((channel, index) => channel + (LIGHT_BRIGHT[index] - channel) * glow);
  for (const [left, right, bottom, top] of TAIL_LIGHTS) {
    drawRearPanel(context, place, [left - 0.04, right + 0.04, bottom - 0.03, top + 0.03], LIGHT_FRAME);
    drawRearPanel(context, place, [left, right, bottom, top], lights);
  }
  drawRearPanel(context, place, NUMBER_PLATE, [226, 190, 60]);
}

/** Turns a point of the car, in metres from its centre on the ground, into a screen pixel. */
function createPlacer(view, { x: carX, y: carY, z: carZ, yaw, pitch }) {
  const [cosYaw, sinYaw] = [Math.cos(yaw), Math.sin(yaw)];
  const [cosPitch, sinPitch] = [Math.cos(pitch), Math.sin(pitch)];
  return (x, y, z) => {
    const up = y * cosPitch + z * sinPitch;
    const along = z * cosPitch - y * sinPitch;
    return view.project([carX + x * cosYaw + along * sinYaw, carY + up, carZ - x * sinYaw + along * cosYaw]);
  };
}

/** The shadow lies under the dust as well as under the car, so it is drawn on its own, first. */
export function drawShadow(context, view, pose) {
  const place = createPlacer(view, pose);
  fillPolygon(
    context,
    [place(-1.05, 0, -2.1), place(1.05, 0, -2.1), place(1.05, 0, 2), place(-1.05, 0, 2)],
    [74, 58, 48]
  );
}

/** Paints the sides of a box that face the camera. The corners of each go clockwise as seen from outside. */
function drawBox(context, place, { x = 0, widths, heights, bottom, top = bottom, color }) {
  const corner = (side, level, end) =>
    place(x + side * widths[level], heights[level], (level === 0 ? bottom : top)[end]);
  const face = (points, shade) => {
    if (facesCamera(points)) {
      fillPolygon(
        context,
        points,
        color.map(channel => Math.min(255, channel * shade))
      );
    }
  };
  face([corner(-1, 0, 1), corner(-1, 1, 1), corner(-1, 1, 0), corner(-1, 0, 0)], SHADE.left);
  face([corner(1, 0, 0), corner(1, 1, 0), corner(1, 1, 1), corner(1, 0, 1)], SHADE.right);
  face([corner(-1, 1, 0), corner(-1, 1, 1), corner(1, 1, 1), corner(1, 1, 0)], SHADE.top);
  face([corner(-1, 0, 0), corner(-1, 1, 0), corner(1, 1, 0), corner(1, 0, 0)], SHADE.back);
}

/** Whether screen points run clockwise: the far sides of a box appear the other way round. */
function facesCamera(points) {
  const doubledArea = points.reduce((sum, [x, y], index) => {
    const [nextX, nextY] = points[(index + 1) % points.length];
    return sum + x * nextY - nextX * y;
  }, 0);
  return doubledArea > 0;
}

function drawRearPanel(context, place, [left, right, bottom, top], color) {
  const points = [
    place(left, bottom, REAR),
    place(right, bottom, REAR),
    place(right, top, REAR),
    place(left, top, REAR)
  ];
  fillPolygon(context, points, color);
}

const DUST_PUFFS = 14;

/** Square dust sprites that rise and thin out behind the wheels. */
export function drawDust(context, view, pose, seconds, amount) {
  const place = createPlacer(view, pose);
  for (let index = 0; index < DUST_PUFFS; index++) {
    const age = (seconds * 1.7 + index / DUST_PUFFS) % 1;
    const side = index % 2 === 0 ? -0.75 : 0.75;
    const drift = Math.sin(index * 12.9) * age;
    const [x, y] = place(side + drift, 0.1 + age * 0.9, -2 - age * 1.6);
    const size = Math.round(view.height * (0.02 + age * 0.07));
    const opacity = (1 - age) * 0.4 * amount;
    context.fillStyle = `rgb(${DUST} / ${opacity})`;
    context.fillRect(x - size / 2, y - size / 2, size, size);
  }
}
