/* A flight through the stars: the bass sets the speed and the treble makes the stars shine. */

import { scatter } from '../scatter.js';

const STARS = 260;
const FULL_TURN = Math.PI * 2;
/** Lengths of the star field per second when nothing plays, and what a full bass adds. */
const IDLE_SPEED = 0.06;
const BASS_SPEED = 0.55;
/** How far behind itself a star's streak reaches, in seconds of flight. */
const STREAK_SECONDS = 0.09;
/** Stars closer than this have flown past; the division by the distance must not reach zero. */
const NEAREST = 0.04;
const TURNS_PER_SECOND = 0.012;

export function createWarpScene() {
  let travelled = 0;
  return {
    draw(context, { width, height, seconds, elapsed, pulse, levels }) {
      const speed = IDLE_SPEED + BASS_SPEED * levels.bass;
      travelled += elapsed * speed;
      context.fillStyle = '#04030d';
      context.fillRect(0, 0, width, height);
      context.translate(width / 2, height / 2);
      context.rotate(seconds * TURNS_PER_SECOND * FULL_TURN);
      context.lineCap = 'round';
      const reach = Math.hypot(width, height) * 0.12;
      for (let index = 0; index < STARS; index++) {
        const distance = 1 - ((travelled + scatter(index)) % 1);
        if (distance > NEAREST) {
          const lightness = Math.min(88, (1 - distance) * (60 + 40 * levels.treble) + 8 * pulse);
          drawStreak(context, {
            angle: scatter(index + STARS) * FULL_TURN,
            from: ((0.15 + scatter(index + 2 * STARS)) * reach) / (distance + speed * STREAK_SECONDS),
            to: ((0.15 + scatter(index + 2 * STARS)) * reach) / distance,
            lineWidth: 0.6 + (1 - distance) * 2,
            color: `hsl(${190 + scatter(index + 3 * STARS) * 130} 85% ${lightness}%)`
          });
        }
      }
    }
  };
}

function drawStreak(context, { angle, from, to, lineWidth, color }) {
  const [across, down] = [Math.cos(angle), Math.sin(angle)];
  context.strokeStyle = color;
  context.lineWidth = lineWidth;
  context.beginPath();
  context.moveTo(across * from, down * from);
  context.lineTo(across * to, down * to);
  context.stroke();
}
