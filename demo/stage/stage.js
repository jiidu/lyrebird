/*
 * The page's moving backdrop: a rally stage drawn at a console's resolution and frame rate and scaled up.
 * The car idles along until the music starts, then races, and its lights and suspension follow the kick.
 */

import { createView } from './projection.js';
import { drawGround, drawMountains, drawRoad, drawSky, roadX, roadY, roadYaw } from './landscape.js';
import { drawCar, drawDust } from './car.js';
import { ditherToFifteenBits } from './console-screen.js';

/** The shorter side of the picture in pixels, as on a console. */
const SHORT_SIDE = 240;
const MAX_LONG_SIDE = 560;
const FRAME_SECONDS = 1 / 30;
const IDLE_KMH = 38;
const RACING_KMH = 164;
/** How quickly the car gets up to speed, as a share of the difference per second. */
const ACCELERATION = 0.9;
/** The scenery moves slower than the speed suggests, or the trees would only flicker past. */
const METRES_PER_SECOND_PER_KMH = 0.17;
const CAMERA_HEIGHT = 2.3;
const CAR_DISTANCE = 7.6;

/**
 * @param {HTMLCanvasElement} canvas
 * @param {() => number|null} getBeat The song's position in beats, or null when nothing plays.
 */
export function startStage(canvas, getBeat) {
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const state = { z: 0, speed: IDLE_KMH, seconds: 0 };
  const resize = () => {
    fitToWindow(canvas);
    drawFrame(context, canvas, state, getBeat());
  };
  addEventListener('resize', resize);
  resize();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }
  let previous = performance.now();
  const loop = now => {
    const elapsed = (now - previous) / 1000;
    if (elapsed >= FRAME_SECONDS) {
      previous = now;
      const beat = getBeat();
      // A page left in the background returns with a huge gap: never jump more than a few frames.
      advance(state, Math.min(elapsed, FRAME_SECONDS * 4), beat !== null);
      drawFrame(context, canvas, state, beat);
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

function fitToWindow(canvas) {
  const aspect = innerWidth / Math.max(1, innerHeight);
  const longSide = Math.min(MAX_LONG_SIDE, Math.round(SHORT_SIDE * Math.max(aspect, 1 / aspect)));
  canvas.width = aspect >= 1 ? longSide : SHORT_SIDE;
  canvas.height = aspect >= 1 ? SHORT_SIDE : longSide;
}

function advance(state, seconds, isRacing) {
  const target = isRacing ? RACING_KMH + 14 * Math.sin(state.z * 0.02) : IDLE_KMH;
  state.speed += (target - state.speed) * Math.min(1, ACCELERATION * seconds);
  state.z += state.speed * METRES_PER_SECOND_PER_KMH * seconds;
  state.seconds += seconds;
}

function drawFrame(context, canvas, state, beat) {
  const { width, height } = canvas;
  // 1 on the kick, falling to 0 before the next one.
  const pulse = beat === null ? 0 : Math.pow(1 - (((beat % 1) + 1) % 1), 2);
  const carZ = state.z + CAR_DISTANCE;
  const camera = {
    x: roadX(state.z),
    y: roadY(state.z) + CAMERA_HEIGHT + pulse * 0.06,
    z: state.z,
    yaw: roadYaw(state.z + CAR_DISTANCE)
  };
  const view = createView(width, height, camera);
  const slide = roadYaw(carZ + 14) - roadYaw(carZ);
  const pose = {
    x: roadX(carZ) + slide * 2.5,
    y: roadY(carZ) + (1 - pulse) * 0.04,
    z: carZ,
    yaw: roadYaw(carZ) + slide * 0.9
  };

  drawSky(context, view);
  drawMountains(context, view);
  drawGround(context, view);
  drawRoad(context, view, carZ, () => {
    drawCar(context, view, pose, pulse);
    drawDust(context, view, pose, state.seconds, state.speed / RACING_KMH);
  });
  ditherToFifteenBits(context, width, height);
}
