/* Pictures that are computed point by point, in large blocks: it suits their look and saves work. */

/** The width and height of a block in pixels. */
const BLOCK = 4;
const OPAQUE = 255;

/**
 * @returns {(context:CanvasRenderingContext2D, width:number, height:number,
 *   colorAt:(x:number, y:number) => number[]) => void} Fills the picture. colorAt gets a place measured from the
 *   middle in picture heights, and returns red, green and blue, 0–1.
 */
export function createBlockPainter() {
  const buffer = document.createElement('canvas');
  const bufferContext = buffer.getContext('2d');
  return (context, width, height, colorAt) => {
    buffer.width = Math.ceil(width / BLOCK);
    buffer.height = Math.ceil(height / BLOCK);
    const image = bufferContext.createImageData(buffer.width, buffer.height);
    for (let y = 0; y < buffer.height; y++) {
      for (let x = 0; x < buffer.width; x++) {
        const offset = (y * buffer.width + x) * 4;
        const color = colorAt((x - buffer.width / 2) / buffer.height, y / buffer.height - 0.5);
        color.forEach((channel, index) => {
          image.data[offset + index] = channel * OPAQUE;
        });
        image.data[offset + 3] = OPAQUE;
      }
    }
    bufferContext.putImageData(image, 0, 0);
    context.imageSmoothingEnabled = false;
    context.drawImage(buffer, 0, 0, buffer.width * BLOCK, buffer.height * BLOCK);
  };
}
