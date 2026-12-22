/* A twisting tunnel of coloured rings: the bass pushes the flight forward and the kick widens the rings. */

const RINGS = 26;
const SIDES = 8;
const FULL_TURN = Math.PI * 2;
/** Rings per second when nothing plays, and what a full bass adds. */
const IDLE_SPEED = 1.2;
const BASS_SPEED = 7;
const TWIST_PER_RING = 0.16;
const HUE_PER_RING = 17;

export function createTunnelScene() {
  let travelled = 0;
  return {
    draw(context, { width, height, seconds, elapsed, pulse, levels }) {
      travelled += elapsed * (IDLE_SPEED + BASS_SPEED * levels.bass);
      context.fillStyle = '#05030c';
      context.fillRect(0, 0, width, height);
      const reach = Math.hypot(width, height) * 0.62;
      // From the far end to the viewer, so near rings cover the far ones.
      for (let index = RINGS; index > 0; index--) {
        const depth = index - (travelled % 1);
        const ring = Math.floor(travelled) + index;
        const closeness = 1 / (0.35 + depth * 0.32);
        const drift = (1 - Math.min(1, closeness)) * height * 0.22;
        drawRing(context, {
          x: width / 2 + Math.sin(seconds * 0.7 + depth * 0.12) * drift,
          y: height / 2 + Math.cos(seconds * 0.5 + depth * 0.15) * drift,
          radius: reach * closeness * 0.5 * (1 + pulse * 0.12),
          angle: ring * TWIST_PER_RING + seconds * 0.25,
          lineWidth: Math.max(1, closeness * (3 + 9 * levels.middle)),
          color: `hsl(${(ring * HUE_PER_RING + seconds * 20) % 360} 90% ${Math.min(62, 12 + closeness * 34)}%)`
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
