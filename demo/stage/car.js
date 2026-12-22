/* A low-poly rally hatchback seen from behind, and the dust it throws up. */

import { fillPolygon } from './projection.js';

const PAINT = [206, 202, 188];
const STRIPE = [216, 38, 28];
const GLASS = [26, 30, 40];
const RUBBER = [18, 18, 20];
const LIGHT_DIM = [120, 16, 14];
const LIGHT_BRIGHT = [255, 74, 40];
const DUST = '190 150 116';

/** Light on each face of a box, as a multiplier of its colour. */
const SHADE = { back: 0.82, top: 1.1, left: 0.62, right: 0.5 };

/**
 * Boxes from the ground up: [half width at the bottom, half width at the top], [bottom, top],
 * [rear, front] at the bottom and [rear, front] at the top, colour. Metres, the car's centre at zero.
 */
const WHEELS = [-0.72, 0.72].flatMap(x =>
  [1.25, -1.3].map(z => ({ x, widths: [0.16, 0.16], heights: [0, 0.6], bottom: [z - 0.3, z + 0.3], color: RUBBER }))
);
const BODY = [
  { widths: [0.86, 0.9], heights: [0.28, 0.62], bottom: [-1.95, 1.95], color: PAINT },
  { widths: [0.9, 0.84], heights: [0.62, 0.92], bottom: [-1.95, 1.9], top: [-1.9, 1.7], color: STRIPE },
  { widths: [0.8, 0.62], heights: [0.92, 1.36], bottom: [-1.8, 0.8], top: [-1.35, 0.2], color: GLASS },
  { widths: [0.64, 0.6], heights: [1.36, 1.42], bottom: [-1.4, 0.25], color: PAINT },
  { widths: [0.7, 0.7], heights: [1.44, 1.52], bottom: [-1.85, -1.4], color: STRIPE }
];
/** Flat details on the back of the car: [left, right, bottom, top]. */
const TAIL_LIGHTS = [
  [-0.84, -0.54, 0.66, 0.86],
  [0.54, 0.84, 0.66, 0.86]
];
const NUMBER_PLATE = [-0.27, 0.27, 0.4, 0.56];
const REAR = -1.97;

/** @param {{x:number, y:number, z:number, yaw:number}} pose @param {number} glow Tail light brightness, 0–1. */
export function drawCar(context, view, pose, glow) {
  const cos = Math.cos(pose.yaw);
  const sin = Math.sin(pose.yaw);
  const place = (x, y, z) => view.project([pose.x + x * cos + z * sin, pose.y + y, pose.z - x * sin + z * cos]);
  drawShadow(context, place);
  for (const box of [...WHEELS, ...BODY]) {
    drawBox(context, place, box, pose.yaw - view.camera.yaw);
  }
  const lights = LIGHT_DIM.map((channel, index) => channel + (LIGHT_BRIGHT[index] - channel) * glow);
  TAIL_LIGHTS.forEach(panel => drawRearPanel(context, place, panel, lights));
  drawRearPanel(context, place, NUMBER_PLATE, [226, 190, 60]);
}

function drawShadow(context, place) {
  fillPolygon(
    context,
    [place(-1.05, 0, -2.1), place(1.05, 0, -2.1), place(1.05, 0, 2), place(-1.05, 0, 2)],
    [74, 58, 48]
  );
}

function drawBox(context, place, { x = 0, widths, heights, bottom, top = bottom, color }, relativeYaw) {
  const corner = (side, level, end) =>
    place(x + side * widths[level], heights[level], (level === 0 ? bottom : top)[end]);
  const face = (points, shade) =>
    fillPolygon(
      context,
      points,
      color.map(channel => Math.min(255, channel * shade))
    );
  // Only the side turned towards the camera shows; which one depends on where the car points.
  const side = relativeYaw > 0 ? -1 : 1;
  face(
    [corner(side, 0, 0), corner(side, 0, 1), corner(side, 1, 1), corner(side, 1, 0)],
    side < 0 ? SHADE.left : SHADE.right
  );
  face([corner(-1, 1, 0), corner(1, 1, 0), corner(1, 1, 1), corner(-1, 1, 1)], SHADE.top);
  face([corner(-1, 0, 0), corner(1, 0, 0), corner(1, 1, 0), corner(-1, 1, 0)], SHADE.back);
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
  for (let index = 0; index < DUST_PUFFS; index++) {
    const age = (seconds * 1.7 + index / DUST_PUFFS) % 1;
    const side = index % 2 === 0 ? -0.75 : 0.75;
    const drift = Math.sin(index * 12.9) * age;
    const [x, y] = view.project([pose.x + side + drift, pose.y + 0.15 + age * 0.9, pose.z - 1.9 - age * 1.6]);
    const size = Math.round(view.height * (0.02 + age * 0.07));
    context.fillStyle = `rgb(${DUST} / ${(1 - age) * 0.4 * amount})`;
    context.fillRect(x - size / 2, y - size / 2, size, size);
  }
}
