/* Demoscene plasma: overlapping sine waves as flowing colour, bent by the bass and lit by the treble. */

import { createBlockPainter } from '../pixel-blocks.js';

export function createPlasmaScene() {
  const paintBlocks = createBlockPainter();
  let phase = 0;
  return {
    draw(context, { width, height, elapsed, pulse, levels }) {
      phase += elapsed * (0.5 + 2.2 * levels.middle);
      const bend = 1.4 + 2.2 * levels.bass + 0.5 * pulse;
      const brightness = 0.55 + 0.4 * levels.treble;
      paintBlocks(context, width, height, (x, y) => rainbow(plasmaAt(x, y, phase, bend) * 2 + phase * 0.4, brightness));
    }
  };
}

/** The sum of three waves: slanted, turning, and rings from a wandering centre. */
function plasmaAt(x, y, phase, bend) {
  const slanted = Math.sin(x * 5 + y * 3 + phase);
  const turning = Math.sin((x * Math.sin(phase * 0.4) + y * Math.cos(phase * 0.3)) * 7 + phase * 0.8);
  const distance = Math.hypot(x + 0.5 * Math.sin(phase * 0.3), y + 0.4 * Math.cos(phase * 0.5));
  return slanted + turning + bend * Math.sin(distance * 8 - phase * 1.3) * 0.7;
}

/** Red, green and blue follow the same wave a third of a turn apart, which runs through the whole rainbow. */
function rainbow(value, brightness) {
  return [0, 1, 2].map(channel => brightness * (0.5 + 0.5 * Math.sin(value + channel * 2.1)));
}
