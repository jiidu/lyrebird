/* A tiny 3D camera and polygon painter in the manner of a 1990s console: integer vertices, flat colours, fog. */

/** Points closer than this are pulled onto it, so polygons beside the camera do not flip over. */
export const NEAR = 1.1;
/** Everything has faded into the haze by this distance. */
export const FAR = 150;
const FOCAL_SHARE = 0.95;

export function createView(width, height, camera) {
  const focal = Math.min(width, height) * FOCAL_SHARE;
  const horizonY = height * 0.42;
  const cos = Math.cos(camera.yaw);
  const sin = Math.sin(camera.yaw);
  return {
    width,
    height,
    horizonY,
    camera,
    /** World point to screen pixel. Rounding to whole pixels gives the era's jittering vertices. */
    project([x, y, z]) {
      const relativeX = x - camera.x;
      const relativeZ = z - camera.z;
      const depth = Math.max(NEAR, relativeX * sin + relativeZ * cos);
      const across = relativeX * cos - relativeZ * sin;
      return [
        Math.round(width / 2 + (across * focal) / depth),
        Math.round(horizonY - ((y - camera.y) * focal) / depth)
      ];
    }
  };
}

export function mixColor(from, to, amount) {
  return from.map((channel, index) => channel + (to[index] - channel) * amount);
}

export function cssColor(color) {
  return `rgb(${color.map(Math.round).join(' ')})`;
}

export function fogged(color, haze, distance) {
  const amount = Math.min(1, Math.max(0, distance / FAR));
  return mixColor(color, haze, amount * amount);
}

/** Fills a polygon of screen points. The matching outline closes the hairline gaps between neighbours. */
export function fillPolygon(context, points, color) {
  context.fillStyle = cssColor(color);
  context.strokeStyle = context.fillStyle;
  context.beginPath();
  points.forEach(([x, y], index) => (index === 0 ? context.moveTo(x, y) : context.lineTo(x, y)));
  context.closePath();
  context.fill();
  context.stroke();
}
