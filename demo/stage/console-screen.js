/* The console's picture: 15-bit colour with the ordered dithering that hid its banding. */

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const BAYER_SIZE = 4;
/** Five bits per channel leave steps of eight. */
const COLOR_STEP = 8;

export function ditherToFifteenBits(context, width, height) {
  const image = context.getImageData(0, 0, width, height);
  const { data } = image;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const threshold = (BAYER[(y % BAYER_SIZE) * BAYER_SIZE + (x % BAYER_SIZE)] / BAYER.length) * COLOR_STEP;
      const offset = (y * width + x) * 4;
      for (let channel = offset; channel < offset + 3; channel++) {
        data[channel] = Math.floor((data[channel] + threshold) / COLOR_STEP) * COLOR_STEP;
      }
    }
  }
  context.putImageData(image, 0, 0);
}
