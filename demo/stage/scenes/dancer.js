/* Ravers on a lit dance floor: they change moves every two bars and step, bounce and pump to the beat. */

import { dancePose } from '../dance-moves.js';
import { drawFigure } from '../figure.js';

/** Where the dancers stand, as a share of the width, and how large they are: the sides stay clear of the player. */
const DANCERS = [
  { x: 0.13, size: 0.6, shirt: '#ff5d3c', moveOffset: 0 },
  { x: 0.87, size: 0.6, shirt: '#37c8e8', moveOffset: 2 },
  { x: 0.5, size: 0.74, shirt: '#ffc93c', moveOffset: 1 }
];
/** On an upright phone only the middle dancer has room. */
const MIN_ASPECT_FOR_CROWD = 1.2;
/** Without music they sway at a slow pace of their own. */
const IDLE_BEATS_PER_SECOND = 0.8;
const IDLE_ENERGY = 0.25;
const HORIZON = 0.62;
const FLOOR_ROWS = 6;
const FLOOR_COLUMNS = 14;
const BEAMS = 6;

export function createDancerScene() {
  return {
    draw(context, frame) {
      const { width, height, seconds, isPlaying, levels } = frame;
      const beat = isPlaying ? frame.beat : seconds * IDLE_BEATS_PER_SECOND;
      const energy = isPlaying ? 0.6 + 0.6 * levels.bass : IDLE_ENERGY;
      drawClub(context, frame, beat);
      const dancers = width / height >= MIN_ASPECT_FOR_CROWD ? DANCERS : DANCERS.slice(-1);
      for (const { x, size, shirt, moveOffset } of dancers) {
        const figureHeight = height * size;
        const pose = dancePose(beat, moveOffset, energy);
        drawFigure(context, { x: width * x, ground: height * 0.94, height: figureHeight, pose, shirt });
      }
    }
  };
}

function drawClub(context, { width, height, seconds, levels }, beat) {
  context.fillStyle = '#0b0718';
  context.fillRect(0, 0, width, height);
  drawBeams(context, { width, height, seconds, levels });
  drawFloor(context, { width, height, levels }, beat);
}

/** Light beams from the ceiling that swing slowly and brighten with the melody. */
function drawBeams(context, { width, height, seconds, levels }) {
  for (let index = 0; index < BEAMS; index++) {
    const x = ((index + 0.5) / BEAMS) * width;
    const swing = Math.sin(seconds * 0.9 + index * 1.7) * width * 0.18;
    const halfWidth = width * 0.035;
    context.fillStyle = `hsl(${(index * 60 + seconds * 25) % 360} 90% 60% / ${0.08 + 0.4 * levels.middle})`;
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x + swing - halfWidth, height * HORIZON);
    context.lineTo(x + swing + halfWidth, height * HORIZON);
    context.closePath();
    context.fill();
  }
}

/** Tiles in perspective; which ones are lit changes on every beat. */
function drawFloor(context, { width, height, levels }, beat) {
  const horizonY = height * HORIZON;
  const rowY = row => horizonY + (height - horizonY) * (row / FLOOR_ROWS) ** 1.7;
  const columnX = (column, y) => {
    const spread = 0.7 + (1.5 * (y - horizonY)) / (height - horizonY);
    return width / 2 + (column / FLOOR_COLUMNS - 0.5) * width * spread * 1.45;
  };
  for (let row = 0; row < FLOOR_ROWS; row++) {
    const [top, bottom] = [rowY(row), rowY(row + 1)];
    for (let column = 0; column < FLOOR_COLUMNS; column++) {
      const isLit = (row + column + Math.floor(beat)) % 2 === 0;
      const lightness = isLit ? 20 + 24 * levels.bass : 9;
      context.fillStyle = `hsl(${(column * 24 + row * 40) % 360} 65% ${lightness}%)`;
      context.beginPath();
      context.moveTo(columnX(column, top), top);
      context.lineTo(columnX(column + 1, top), top);
      context.lineTo(columnX(column + 1, bottom), bottom);
      context.lineTo(columnX(column, bottom), bottom);
      context.closePath();
      context.fill();
    }
  }
}
