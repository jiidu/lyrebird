/* A synthwave city at night: a neon avenue between towers with lit windows, under a striped sun. */

import { FAR, cssColor, fillPolygon, fogged, mixColor } from './projection.js';
import { scatter } from './scatter.js';

const HAZE = [150, 34, 120];
const SKY_TOP = [10, 6, 34];
const SUN_TOP = [255, 214, 90];
const SUN_BOTTOM = [255, 50, 130];
const SKYLINE = [44, 14, 70];
const GROUND = [16, 8, 36];
const ASPHALT = [22, 16, 44];
const EDGE_LINE = [255, 60, 190];
const GRID_LINE = [110, 34, 150];
const LANE_LINE = [70, 230, 240];
const TOWER_FRONT = [24, 14, 52];
const TOWER_SIDE = [36, 20, 72];
const WINDOW_COLORS = [
  [255, 206, 110],
  [90, 220, 240],
  [255, 110, 200]
];
const SIGN_COLORS = [
  [255, 50, 160],
  [50, 230, 240],
  [170, 90, 255]
];

const ROAD_HALF_WIDTH = 5;
const GROUND_WIDTH = 120;
const SEGMENT_LENGTH = 6;
const LINE_WIDTH = 0.12;
/** One tower stands on each side of every block. */
const BLOCK_LENGTH = 15;
const TOWER_DEPTH = 12;
const TOWER_WIDTH = 13;
const FLOOR_HEIGHT = 2.6;
const WINDOWS_PER_FLOOR = 4;

/** The avenue winds gently, so that the towers slide past one another. */
export function avenueX(z) {
  return 12 * Math.sin(z * 0.008) + 4 * Math.sin(z * 0.021 + 2);
}

export function avenueYaw(z) {
  return Math.atan((avenueX(z + 1) - avenueX(z - 1)) / 2);
}

export function drawNightSky(context, view, bass) {
  const { width, height, horizonY } = view;
  const gradient = context.createLinearGradient(0, 0, 0, horizonY);
  gradient.addColorStop(0, cssColor(SKY_TOP));
  gradient.addColorStop(0.55, cssColor(mixColor(SKY_TOP, HAZE, 0.4)));
  gradient.addColorStop(1, cssColor(HAZE));
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);
  drawStars(context, view);
  drawSun(context, view, bass);
  drawSkyline(context, view);
}

const STARS = 60;

function drawStars(context, { width, horizonY }) {
  for (let index = 0; index < STARS; index++) {
    context.fillStyle = `rgb(255 235 255 / ${0.25 + 0.6 * scatter(index)})`;
    context.fillRect(
      Math.floor(scatter(index + STARS) * width),
      Math.floor(scatter(index + 2 * STARS) * horizonY * 0.6),
      1,
      1
    );
  }
}

/** A setting sun in rows of pixels, with gaps that widen towards the horizon. */
function drawSun(context, { width, height, horizonY, camera }, bass) {
  const radius = Math.round(Math.min(width, height) * (0.24 + 0.02 * bass));
  const centerX = Math.round(width / 2 - camera.yaw * width * 0.4);
  const centerY = Math.round(horizonY - radius * 0.55);
  for (let row = -radius; row < radius; row++) {
    const share = (row + radius) / (2 * radius);
    const stripe = (share * 12) % 1;
    if (share > 0.4 && stripe < (share - 0.3) * 0.6) {
      continue;
    }
    const halfWidth = Math.round(Math.sqrt(radius ** 2 - row ** 2));
    context.fillStyle = cssColor(mixColor(SUN_TOP, SUN_BOTTOM, share));
    context.fillRect(centerX - halfWidth, centerY + row, 2 * halfWidth, 1);
  }
}

/** Far towers as silhouettes; they turn with the camera but never come closer. */
function drawSkyline(context, { width, horizonY, camera }) {
  const TOWER_PIXELS = 11;
  const shift = camera.yaw * width;
  const first = Math.floor(shift / TOWER_PIXELS);
  const count = Math.ceil(width / TOWER_PIXELS) + 1;
  context.fillStyle = cssColor(SKYLINE);
  for (let index = first; index <= first + count; index++) {
    const towerHeight = Math.round(6 + scatter(index) ** 2 * 34);
    context.fillRect(Math.round(index * TOWER_PIXELS - shift), horizonY - towerHeight, TOWER_PIXELS, towerHeight + 1);
  }
}

/** The dark ground with its neon grid, and the avenue with its glowing edges. */
export function drawAvenue(context, view) {
  context.fillStyle = cssColor(GROUND);
  context.fillRect(0, Math.round(view.horizonY), view.width, view.height);
  const nearest = Math.floor(view.camera.z / SEGMENT_LENGTH) - 1;
  const farthest = nearest + Math.floor(FAR / SEGMENT_LENGTH);
  for (let index = farthest; index >= nearest; index--) {
    drawAvenueSegment(context, view, index);
  }
}

function drawAvenueSegment(context, view, index) {
  const from = index * SEGMENT_LENGTH;
  const strip = (left, right, start, end, color) => {
    const corners = [
      [avenueX(start) + left, 0, start],
      [avenueX(start) + right, 0, start],
      [avenueX(end) + right, 0, end],
      [avenueX(end) + left, 0, end]
    ];
    fillPolygon(context, view.projectPolygon(corners), fogged(color, HAZE, start - view.camera.z));
  };
  const to = from + SEGMENT_LENGTH;
  strip(-GROUND_WIDTH, GROUND_WIDTH, from, from + LINE_WIDTH, GRID_LINE);
  strip(-ROAD_HALF_WIDTH, ROAD_HALF_WIDTH, from, to, ASPHALT);
  for (const side of [-1, 1]) {
    strip(side * ROAD_HALF_WIDTH - LINE_WIDTH, side * ROAD_HALF_WIDTH + LINE_WIDTH, from, to, EDGE_LINE);
  }
  strip(-LINE_WIDTH, LINE_WIDTH, from, from + SEGMENT_LENGTH / 2, LANE_LINE);
}

/**
 * The towers from the haze towards the camera.
 * @param {{middle:number}} levels The louder the middle of the spectrum, the more windows are lit.
 * @param {number} pulse Lights the neon signs on the kick, 0–1.
 */
export function drawTowers(context, view, levels, pulse) {
  const nearest = Math.floor(view.camera.z / BLOCK_LENGTH) - 1;
  const farthest = nearest + Math.floor(FAR / BLOCK_LENGTH);
  for (let block = farthest; block >= nearest; block--) {
    for (const side of [-1, 1]) {
      drawTower(context, view, { block, side, litShare: 0.25 + 0.45 * levels.middle, pulse });
    }
  }
}

function drawTower(context, view, { block, side, litShare, pulse }) {
  const id = block * 2 + (side > 0 ? 1 : 0);
  const near = block * BLOCK_LENGTH;
  const far = near + TOWER_DEPTH;
  const inner = avenueX(near) + side * (ROAD_HALF_WIDTH + 3 + scatter(id) * 4);
  const outer = inner + side * TOWER_WIDTH;
  const floors = 4 + Math.floor(scatter(id + 1000) ** 2 * 13);
  const distance = near - view.camera.z;
  const windowColor = fogged(WINDOW_COLORS[Math.floor(scatter(id + 4000) * WINDOW_COLORS.length)], HAZE, distance);
  const front = (across, up) => [inner + (outer - inner) * across, up * floors * FLOOR_HEIGHT, near];
  const roadside = (across, up) => [inner, up * floors * FLOOR_HEIGHT, near + (far - near) * across];
  for (const [wallIndex, [wall, color]] of [
    [roadside, TOWER_SIDE],
    [front, TOWER_FRONT]
  ].entries()) {
    fillPolygon(context, projectPanel(view, wall, [0, 1, 0, 1]), fogged(color, HAZE, distance));
    drawWindows(context, view, { wall, floors, litShare, color: windowColor, seed: id * 200 + wallIndex * 100 });
  }
  if (scatter(id + 2000) > 0.45) {
    const signColor = SIGN_COLORS[Math.floor(scatter(id + 3000) * SIGN_COLORS.length)];
    const lit = mixColor(TOWER_SIDE, signColor, 0.65 + 0.35 * pulse);
    fillPolygon(context, projectPanel(view, roadside, [0.08, 0.2, 0.3, 0.85]), fogged(lit, HAZE, distance));
  }
}

/** A part of a wall on the screen: [left, right, bottom, top] as shares of the wall. */
function projectPanel(view, wall, [left, right, bottom, top]) {
  return view.projectPolygon([wall(left, bottom), wall(left, top), wall(right, top), wall(right, bottom)]);
}

/** All the lit windows of a wall are one path: much cheaper than hundreds of small polygons. */
function drawWindows(context, view, { wall, floors, litShare, color, seed }) {
  context.fillStyle = cssColor(color);
  context.beginPath();
  for (let floor = 0; floor < floors; floor++) {
    for (let column = 0; column < WINDOWS_PER_FLOOR; column++) {
      if (scatter(seed + floor * WINDOWS_PER_FLOOR + column) < litShare) {
        const left = (column + 0.3) / WINDOWS_PER_FLOOR;
        const bottom = (floor + 0.35) / floors;
        const panel = [left, left + 0.45 / WINDOWS_PER_FLOOR, bottom, bottom + 0.4 / floors];
        projectPanel(view, wall, panel).forEach(([x, y], index) =>
          index === 0 ? context.moveTo(x, y) : context.lineTo(x, y)
        );
        context.closePath();
      }
    }
  }
  context.fill();
}
