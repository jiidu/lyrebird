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
    /** World point to screen pixel. */
    project(point) {
      const [across, up, depth] = toCamera(point);
      return toScreen([across, up, Math.max(NEAR, depth)]);
    },
    /**
     * World polygon to screen, cut off at the near plane. Large polygons that reach behind the camera need
     * the cut: pulling their corners forward instead would tilt their edges across the picture.
     */
    projectPolygon(points) {
      return clipToNearPlane(points.map(toCamera)).map(toScreen);
    }
  };

  /** World point to [across, up, depth] as the camera sees it. */
  function toCamera([x, y, z]) {
    const relativeX = x - camera.x;
    const relativeZ = z - camera.z;
    return [relativeX * cos - relativeZ * sin, y - camera.y, relativeX * sin + relativeZ * cos];
  }

  /** Rounding to whole pixels gives the era's jittering vertices. */
  function toScreen([across, up, depth]) {
    return [Math.round(width / 2 + (across * focal) / depth), Math.round(horizonY - (up * focal) / depth)];
  }
}

/** Keeps the part of a polygon in front of the near plane, with new corners where its edges cross it. */
function clipToNearPlane(points) {
  return points.flatMap((point, index) => {
    const previous = points.at(index - 1);
    const isInside = point[2] >= NEAR;
    const crosses = isInside !== previous[2] >= NEAR;
    const share = (NEAR - previous[2]) / (point[2] - previous[2]);
    const crossing = crosses ? [previous.map((value, axis) => value + (point[axis] - value) * share)] : [];
    return isInside ? [...crossing, point] : crossing;
  });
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
  if (points.length === 0) {
    return;
  }
  context.fillStyle = cssColor(color);
  context.strokeStyle = context.fillStyle;
  // Pointed joins would shoot out of the sharp corners of thin polygons.
  context.lineJoin = 'round';
  context.beginPath();
  points.forEach(([x, y], index) => (index === 0 ? context.moveTo(x, y) : context.lineTo(x, y)));
  context.closePath();
  context.fill();
  context.stroke();
}
