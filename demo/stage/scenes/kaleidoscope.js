/* A kaleidoscope: petals mirrored around the centre, each layer opening with its own part of the spectrum. */

const SEGMENTS = 12;
const FULL_TURN = Math.PI * 2;
/** From the outside in: the band a layer follows, its size, its turning speed and its hue. */
const LAYERS = [
  { band: 'bass', size: 0.95, turn: 0.1, hue: 265 },
  { band: 'middle', size: 0.72, turn: -0.16, hue: 320 },
  { band: 'treble', size: 0.52, turn: 0.23, hue: 185 },
  { band: 'middle', size: 0.34, turn: -0.3, hue: 45 },
  { band: 'bass', size: 0.18, turn: 0.4, hue: 10 }
];

export function createKaleidoscopeScene() {
  return {
    draw(context, { width, height, seconds, pulse, levels }) {
      context.fillStyle = '#07040f';
      context.fillRect(0, 0, width, height);
      const reach = Math.hypot(width, height) / 2;
      for (const layer of LAYERS) {
        const level = levels[layer.band];
        const length = reach * layer.size * (0.7 + 0.45 * level + 0.08 * pulse);
        const hue = layer.hue + seconds * 14;
        for (let segment = 0; segment < SEGMENTS; segment++) {
          context.save();
          context.translate(width / 2, height / 2);
          context.rotate((segment / SEGMENTS) * FULL_TURN + seconds * layer.turn);
          // Every other petal is a mirror image, as between the mirrors of a real kaleidoscope.
          context.scale(1, segment % 2 === 0 ? 1 : -1);
          drawPetal(context, length, level, `hsl(${(hue + (segment % 2) * 28) % 360} 85% ${28 + 30 * level}%)`);
          context.restore();
        }
      }
    }
  };
}

function drawPetal(context, length, level, color) {
  const bend = length * (0.1 + 0.22 * level);
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(length * 0.15, 0);
  context.lineTo(length * 0.55, bend);
  context.lineTo(length, bend * 0.2);
  context.lineTo(length * 0.62, -bend * 0.35);
  context.closePath();
  context.fill();
  context.fillRect(length * 0.8, -bend * 0.6, length * 0.06, length * 0.06);
}
