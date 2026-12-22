/* Helpers shared by the page's canvas views. */

export const CANVAS_FONT = '11px system-ui, "Segoe UI", sans-serif';

/** Sizes a canvas for sharp drawing on the current screen and returns its context, cleared, in CSS pixels. */
export function prepareCanvas(canvas, height) {
  const width = canvas.clientWidth;
  const scale = devicePixelRatio;
  canvas.style.height = `${height}px`;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d');
  context.scale(scale, scale);
  context.font = CANVAS_FONT;
  context.textBaseline = 'middle';
  return { context, width, height };
}
