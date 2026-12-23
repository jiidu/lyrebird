/* Ridges of sound: every moment of the music becomes a jagged line that drifts from the horizon towards the viewer. */

import { scatter } from '../scatter.js';

const ROWS = 26;
const POINTS = 56;
const ROWS_PER_SECOND = 7;
/** Without music the ridges are low hills. */
const SILENT_HEIGHT = 0.08;

export function createRidgesScene() {
  let travelled = 0;
  /** The newest ridge first. */
  let ridges = Array.from({ length: ROWS }, (_, index) => createRidge(-index, { bass: 0, middle: 0, treble: 0 }));
  return {
    draw(context, { width, height, seconds, elapsed, levels }) {
      const previousRow = Math.floor(travelled);
      travelled += elapsed * ROWS_PER_SECOND;
      for (let row = previousRow + 1; row <= Math.floor(travelled); row++) {
        ridges = [createRidge(row, levels), ...ridges].slice(0, ROWS);
      }
      context.fillStyle = '#05040c';
      context.fillRect(0, 0, width, height);
      ridges.forEach((ridge, index) => {
        const closeness = (index + (travelled % 1)) / ROWS;
        drawRidge(context, { width, height, ridge, closeness, hue: 200 + 120 * closeness + seconds * 8 });
      });
    }
  };
}

/** Heights from side to side, 0–1: the bass raises the middle, the treble the outer slopes. */
function createRidge(row, levels) {
  return Array.from({ length: POINTS }, (_, point) => {
    const fromMiddle = Math.abs(point / (POINTS - 1) - 0.5) * 2;
    const loudness =
      levels.bass * bump(fromMiddle, 0) +
      levels.middle * bump(fromMiddle, 0.35) +
      levels.treble * bump(fromMiddle, 0.65);
    return (SILENT_HEIGHT * bump(fromMiddle, 0) + loudness) * (0.35 + 0.65 * scatter(row * POINTS + point));
  });
}

/** A smooth hill around a place. */
function bump(position, center) {
  return Math.exp(-(((position - center) / 0.2) ** 2));
}

function drawRidge(context, { width, height, ridge, closeness, hue }) {
  const baseline = height * (0.3 + 0.75 * closeness ** 1.4);
  const spread = width * (0.45 + 0.75 * closeness);
  const lift = height * (0.12 + 0.28 * closeness);
  context.beginPath();
  ridge.forEach((level, point) => {
    context.lineTo(width / 2 + (point / (POINTS - 1) - 0.5) * spread, baseline - level * lift);
  });
  // The dark face of a ridge hides the ones behind it.
  context.fill();
  context.strokeStyle = `hsl(${hue} 85% ${18 + 48 * closeness}%)`;
  context.stroke();
}
