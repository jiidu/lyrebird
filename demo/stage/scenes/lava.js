/* A lava lamp: glowing drops that rise, sink and melt together, swelling with the bass. */

import { createBlockPainter } from '../pixel-blocks.js';
import { scatter } from '../scatter.js';

const DROPS = 9;
/** How strongly the drops have to add up at a place for it to be lava. */
const SURFACE = 1;
/** The glow around the drops, up to the surface. */
const LIQUID = [0.13, 0.03, 0.24];
const GLOW = [0.55, 0.05, 0.4];
const EDGE = [0.95, 0.2, 0.25];
const CORE = [1, 0.75, 0.25];

export function createLavaScene() {
  const paintBlocks = createBlockPainter();
  let phase = 0;
  return {
    draw(context, { width, height, elapsed, pulse, levels }) {
      phase += elapsed * (0.25 + 0.6 * levels.middle);
      const size = 0.75 + 0.5 * levels.bass + 0.08 * pulse;
      const drops = Array.from({ length: DROPS }, (_, index) => dropAt(index, phase, size, width / height));
      paintBlocks(context, width, height, (x, y) => colorOf(heatAt(x, y, drops)));
    }
  };
}

/** Every drop wanders at its own pace around its own column. */
function dropAt(index, phase, size, aspect) {
  const pace = 0.5 + scatter(index) * 0.7;
  const column = ((index + 0.5) / DROPS - 0.5) * aspect;
  return {
    x: column + 0.12 * Math.sin(phase * pace * 0.8 + index * 2.4),
    y: 0.48 * Math.sin(phase * pace + index * 1.9),
    radius: (0.06 + 0.07 * scatter(index + 50)) * size
  };
}

function heatAt(x, y, drops) {
  return drops.reduce((heat, drop) => heat + drop.radius ** 2 / ((x - drop.x) ** 2 + (y - drop.y) ** 2 + 0.0001), 0);
}

function colorOf(heat) {
  return heat < SURFACE ? blend(LIQUID, GLOW, (heat / SURFACE) ** 2) : blend(EDGE, CORE, heat - SURFACE);
}

function blend(from, to, amount) {
  const share = Math.min(1, amount);
  return from.map((channel, index) => channel + (to[index] - channel) * share);
}
