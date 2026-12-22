/* Demoscene plasma: overlapping sine waves as flowing colour, bent by the bass and lit by the treble. */

/** The plasma is computed for blocks of this many pixels, which suits its look and saves work. */
const BLOCK = 4;
const OPAQUE = 255;

export function createPlasmaScene() {
  const buffer = document.createElement('canvas');
  const bufferContext = buffer.getContext('2d');
  let phase = 0;
  return {
    draw(context, { width, height, elapsed, pulse, levels }) {
      phase += elapsed * (0.5 + 2.2 * levels.middle);
      buffer.width = Math.ceil(width / BLOCK);
      buffer.height = Math.ceil(height / BLOCK);
      const image = bufferContext.createImageData(buffer.width, buffer.height);
      const bend = 1.4 + 2.2 * levels.bass + 0.5 * pulse;
      const brightness = 0.55 + 0.4 * levels.treble;
      for (let y = 0; y < buffer.height; y++) {
        for (let x = 0; x < buffer.width; x++) {
          const value = plasmaAt((x - buffer.width / 2) / buffer.height, y / buffer.height - 0.5, phase, bend);
          paint(image.data, (y * buffer.width + x) * 4, value * 2 + phase * 0.4, brightness);
        }
      }
      bufferContext.putImageData(image, 0, 0);
      context.imageSmoothingEnabled = false;
      context.drawImage(buffer, 0, 0, buffer.width * BLOCK, buffer.height * BLOCK);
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
function paint(data, offset, value, brightness) {
  for (let channel = 0; channel < 3; channel++) {
    data[offset + channel] = OPAQUE * brightness * (0.5 + 0.5 * Math.sin(value + channel * 2.1));
  }
  data[offset + 3] = OPAQUE;
}
