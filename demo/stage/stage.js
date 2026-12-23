/*
 * The page's moving backdrop: one of several visualizers, drawn at a console's resolution and frame rate
 * and scaled up. Every scene gets the same frame: its size, the beat and how loud the music is per band.
 */

import { ditherToFifteenBits } from './console-screen.js';
import { createLevelMeter } from './levels.js';
import { createKaleidoscopeScene } from './scenes/kaleidoscope.js';
import { createLavaScene } from './scenes/lava.js';
import { createNightDriveScene } from './scenes/night-drive.js';
import { createPlasmaScene } from './scenes/plasma.js';
import { createRallyScene } from './scenes/rally.js';
import { createRandomScene } from './scenes/random.js';
import { createRibbonsScene } from './scenes/ribbons.js';
import { createRidgesScene } from './scenes/ridges.js';
import { createTunnelScene } from './scenes/tunnel.js';
import { createWarpScene } from './scenes/warp.js';

const FIXED_SCENES = {
  rally: { label: 'Rally', create: createRallyScene },
  nightDrive: { label: 'Night drive', create: createNightDriveScene },
  tunnel: { label: 'Tunnel', create: createTunnelScene },
  kaleidoscope: { label: 'Kaleidoscope', create: createKaleidoscopeScene },
  plasma: { label: 'Plasma', create: createPlasmaScene },
  lava: { label: 'Lava', create: createLavaScene },
  warp: { label: 'Warp', create: createWarpScene },
  ribbons: { label: 'Ribbons', create: createRibbonsScene },
  ridges: { label: 'Ridges', create: createRidgesScene }
};
/** The visualizers in the order the page offers them; the first one shows until another is chosen. */
export const SCENES = {
  random: {
    label: 'Random',
    create: () => createRandomScene(Object.values(FIXED_SCENES).map(({ create }) => create))
  },
  ...FIXED_SCENES
};

/** The shorter side of the picture in pixels, as on a console. */
const SHORT_SIDE = 240;
const MAX_LONG_SIDE = 560;
const FRAME_SECONDS = 1 / 30;
/** A page left in the background returns with a huge gap: never jump more than a few frames. */
const LONGEST_STEP_SECONDS = FRAME_SECONDS * 4;

/**
 * @param {HTMLCanvasElement} canvas
 * @param {object} options
 * @param {() => number|null} options.getBeat The song's position in beats, or null when nothing plays.
 * @param {AnalyserNode} options.analyser
 * @returns {{show: (sceneName:string) => void}}
 */
export function startStage(canvas, { getBeat, analyser }) {
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const readLevels = createLevelMeter(analyser);
  let scene = Object.values(SCENES)[0].create();
  let seconds = 0;

  function drawFrame(elapsed) {
    seconds += elapsed;
    const { width, height } = canvas;
    const beat = getBeat();
    // The scenes share this canvas: whatever line widths and the like one sets must not reach the next.
    context.save();
    scene.draw(context, {
      width,
      height,
      seconds,
      elapsed,
      beat: beat ?? 0,
      isPlaying: beat !== null,
      pulse: beat === null ? 0 : beatPulse(beat),
      levels: readLevels()
    });
    context.restore();
    ditherToFifteenBits(context, width, height);
  }

  function resize() {
    fitToWindow(canvas);
    drawFrame(0);
  }

  addEventListener('resize', resize);
  resize();
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    runAtFrameRate(drawFrame);
  }
  return {
    show(sceneName) {
      scene = SCENES[sceneName].create();
      drawFrame(0);
    }
  };
}

function runAtFrameRate(drawFrame) {
  let previous = performance.now();
  const loop = now => {
    const elapsed = (now - previous) / 1000;
    if (elapsed >= FRAME_SECONDS) {
      previous = now;
      drawFrame(Math.min(elapsed, LONGEST_STEP_SECONDS));
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

/** 1 on the kick, falling to 0 before the next one. */
function beatPulse(beat) {
  return (1 - (((beat % 1) + 1) % 1)) ** 2;
}

function fitToWindow(canvas) {
  const aspect = innerWidth / Math.max(1, innerHeight);
  const longSide = Math.min(MAX_LONG_SIDE, Math.round(SHORT_SIDE * Math.max(aspect, 1 / aspect)));
  canvas.width = aspect >= 1 ? longSide : SHORT_SIDE;
  canvas.height = aspect >= 1 ? SHORT_SIDE : longSide;
}
