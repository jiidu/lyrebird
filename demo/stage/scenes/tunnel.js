/*
 * A twisting tunnel of coloured rings. The flight is steady and never jerks to the beat: the music only makes the rings
 * thicker, and that slowly.
 */

const RINGS = 26;
const SIDES = 8;
const FULL_TURN = Math.PI * 2;
const RINGS_PER_SECOND = 2.8;
/** How long the thickness of the rings takes to follow the music: longer than a bar, so that single beats do not show. */
const FOLLOW_SECONDS = 3;
const TWIST_PER_RING = 0.16;
const HUE_PER_RING = 17;

export function createTunnelScene() {
  let travelled = 0;
  let fullness = 0;
  return {
    draw(context, { width, height, seconds, elapsed, levels }) {
      travelled += elapsed * RINGS_PER_SECOND;
      fullness += (levels.middle - fullness) * (1 - Math.exp(-elapsed / FOLLOW_SECONDS));
      context.fillStyle = '#05030c';
      context.fillRect(0, 0, width, height);
      const reach = Math.hypot(width, height) * 0.62;
      // From the far end to the viewer, so near rings cover the far ones.
      for (let index = RINGS; index > 0; index--) {
        const depth = index - (travelled % 1);
        const ring = Math.floor(travelled) + index;
        // A new ring fades in at the far end instead of popping up.
        const opacity = Math.min(1, RINGS - depth);
        const closeness = 1 / (0.35 + depth * 0.32);
        const drift = (1 - Math.min(1, closeness)) * height * 0.22;
        drawRing(context, {
          x: width / 2 + Math.sin(seconds * 0.7 + depth * 0.12) * drift,
          y: height / 2 + Math.cos(seconds * 0.5 + depth * 0.15) * drift,
          radius: reach * closeness * 0.5,
          angle: ring * TWIST_PER_RING + seconds * 0.25,
          lineWidth: Math.max(1, closeness * (3 + 9 * fullness)),
          color: `hsl(${(ring * HUE_PER_RING + seconds * 20) % 360} 90% ${Math.min(62, 12 + closeness * 34)}% / ${opacity})`
        });
      }
    }
  };
}

function drawRing(context, { x, y, radius, angle, lineWidth, color }) {
  context.strokeStyle = color;
  context.lineWidth = lineWidth;
  context.beginPath();
  for (let side = 0; side < SIDES; side++) {
    const direction = angle + (side / SIDES) * FULL_TURN;
    context.lineTo(x + Math.cos(direction) * radius, y + Math.sin(direction) * radius);
  }
  context.closePath();
  context.stroke();
}
