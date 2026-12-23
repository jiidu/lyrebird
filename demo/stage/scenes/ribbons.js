/* Ribbons of light: bundles of threads that swing slowly, each bundle as widely as its part of the spectrum is loud. */

/** Each ribbon's band, its colour, how many waves fit on the screen, and how fast they travel. */
const RIBBONS = [
  { band: 'bass', hue: 285, waves: 0.8, speed: 0.5 },
  { band: 'middle', hue: 190, waves: 1.3, speed: -0.7 },
  { band: 'treble', hue: 45, waves: 1.9, speed: 0.9 }
];
const THREADS = 14;
/** Pixels between the points of a thread. */
const STEP = 8;

export function createRibbonsScene() {
  return {
    draw(context, { width, height, seconds, pulse, levels }) {
      context.fillStyle = '#06040f';
      context.fillRect(0, 0, width, height);
      // Light adds up where the threads cross.
      context.globalCompositeOperation = 'lighter';
      for (const ribbon of RIBBONS) {
        const swing = height * (0.1 + 0.32 * levels[ribbon.band] + 0.03 * pulse);
        for (let thread = 0; thread < THREADS; thread++) {
          const share = thread / (THREADS - 1);
          context.strokeStyle = `hsl(${ribbon.hue + share * 50 + seconds * 6} 90% ${10 + 26 * share}%)`;
          drawThread(context, width, x => height / 2 + swing * waveAt(x / width, share, ribbon, seconds));
        }
      }
    }
  };
}

/** Neighbouring threads lag a little behind each other, which twists the ribbon. */
function waveAt(across, share, { waves, speed }, seconds) {
  const phase = across * waves * Math.PI * 2 + seconds * speed;
  return Math.sin(phase + share * 0.9) * 0.7 + Math.sin(phase * 0.53 - seconds * 0.3 + share * 2.2) * 0.6;
}

function drawThread(context, width, heightAt) {
  context.beginPath();
  for (let x = 0; x <= width + STEP; x += STEP) {
    context.lineTo(x, heightAt(x));
  }
  context.stroke();
}
