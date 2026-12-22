/* The rally stage: an endless gravel road through pines, computed from its distance along the road. */

import { FAR, fillPolygon, fogged, cssColor, mixColor } from './projection.js';

export const HAZE = [178, 92, 58];
const SKY_TOP = [22, 24, 44];
const MOUNTAIN = [74, 48, 60];
const GRASS = [
  [52, 56, 34],
  [44, 48, 30]
];
const GRAVEL = [
  [122, 98, 78],
  [108, 86, 68]
];
const VERGE = [82, 70, 48];
const PINE_LIT = [38, 66, 44];
const PINE_SHADED = [18, 34, 30];

const SEGMENT_LENGTH = 3;
const ROAD_HALF_WIDTH = 3.4;
const VERGE_WIDTH = 0.7;
const GRASS_WIDTH = 90;

/** Bends and crests are sums of sines whose lengths never line up, so the road does not visibly repeat. */
export function roadX(z) {
  return 13 * Math.sin(z * 0.013) + 7 * Math.sin(z * 0.031 + 1);
}

export function roadY(z) {
  return 1.9 * Math.sin(z * 0.021) + 0.8 * Math.sin(z * 0.057);
}

/** The road's heading in radians. */
export function roadYaw(z) {
  return Math.atan((roadX(z + 1) - roadX(z - 1)) / 2);
}

/** The road's slope in radians, uphill positive. */
export function roadPitch(z) {
  return Math.atan((roadY(z + 1) - roadY(z - 1)) / 2);
}

export function drawSky(context, view) {
  const gradient = context.createLinearGradient(0, 0, 0, view.horizonY + 8);
  gradient.addColorStop(0, cssColor(SKY_TOP));
  gradient.addColorStop(0.6, cssColor(mixColor(SKY_TOP, HAZE, 0.45)));
  gradient.addColorStop(1, cssColor(HAZE));
  context.fillStyle = gradient;
  context.fillRect(0, 0, view.width, view.height);
}

export function drawMountains(context, view) {
  const STEP = 26;
  const shift = view.camera.yaw * view.width;
  const first = Math.floor(shift / STEP) - 1;
  const last = Math.ceil((shift + view.width) / STEP) + 1;
  const ridge = [];
  for (let index = first; index <= last; index++) {
    ridge.push([Math.round(index * STEP - shift), Math.round(view.horizonY - 6 - scatter(index) * 26)]);
  }
  fillPolygon(context, [[-STEP, view.height], ...ridge, [view.width + STEP, view.height]], MOUNTAIN);
}

/** Haze along the horizon and plain grass in the foreground, under the strips of drawRoad. */
export function drawGround(context, view) {
  const horizon = Math.round(view.horizonY);
  const foreground = Math.round(view.horizonY + (view.height - view.horizonY) * 0.3);
  context.fillStyle = cssColor(HAZE);
  context.fillRect(0, horizon, view.width, foreground - horizon);
  context.fillStyle = cssColor(GRASS[0]);
  context.fillRect(0, foreground, view.width, view.height - foreground);
}

/** Draws the road and the trees from the haze towards the camera. drawCar(z) runs at the car's place in the order. */
export function drawRoad(context, view, carZ, drawCar) {
  // In a bend the ground beside the camera shows too, so the strips start one behind it.
  const nearest = Math.floor(view.camera.z / SEGMENT_LENGTH) - 1;
  const farthest = nearest + Math.floor(FAR / SEGMENT_LENGTH);
  const carSegment = Math.floor(carZ / SEGMENT_LENGTH);
  for (let index = farthest; index >= nearest; index--) {
    drawSegment(context, view, index);
  }
  for (let index = farthest; index >= nearest; index--) {
    drawTrees(context, view, index);
    if (index === carSegment) {
      drawCar();
    }
  }
}

function drawSegment(context, view, index) {
  const from = index * SEGMENT_LENGTH;
  const to = from + SEGMENT_LENGTH;
  const distance = from - view.camera.z;
  const shade = Math.abs(index) % 2;
  const strip = (left, right, color) => {
    const corner = (z, offset) => [roadX(z) + offset, roadY(z), z];
    const corners = [corner(from, left), corner(from, right), corner(to, right), corner(to, left)];
    fillPolygon(context, view.projectPolygon(corners), fogged(color, HAZE, distance));
  };
  const verge = ROAD_HALF_WIDTH + VERGE_WIDTH;
  strip(-GRASS_WIDTH, GRASS_WIDTH, GRASS[shade]);
  strip(-verge, verge, VERGE);
  strip(-ROAD_HALF_WIDTH, ROAD_HALF_WIDTH, GRAVEL[shade]);
}

function drawTrees(context, view, index) {
  for (const side of [-1, 1]) {
    const chance = scatter(index * 2 + side);
    if (chance < 0.35) {
      continue;
    }
    const z = index * SEGMENT_LENGTH + 1;
    const x = roadX(z) + side * (ROAD_HALF_WIDTH + 2.5 + scatter(index * 7 + side) * 16);
    drawPine(context, view, x, z, 4 + chance * 5);
  }
}

/** Two stacked triangles, each split into a lit and a shaded half. */
function drawPine(context, view, x, z, height) {
  const distance = z - view.camera.z;
  if (distance < 2) {
    return;
  }
  const ground = roadY(z);
  const lit = fogged(PINE_LIT, HAZE, distance);
  const shaded = fogged(PINE_SHADED, HAZE, distance);
  for (const [base, top, halfWidth] of [
    [0.08, 0.7, 0.24],
    [0.42, 1, 0.17]
  ]) {
    const point = (offset, level) => view.project([x + offset * height, ground + level * height, z]);
    fillPolygon(context, [point(-halfWidth, base), point(0, top), point(0, base)], lit);
    fillPolygon(context, [point(0, base), point(0, top), point(halfWidth, base)], shaded);
  }
}

/** A repeatable pseudo-random number in [0, 1) for a whole number: the same place always looks the same. */
function scatter(index) {
  const value = Math.sin(index * 127.1 + 11.7) * 43758.5453;
  return value - Math.floor(value);
}
