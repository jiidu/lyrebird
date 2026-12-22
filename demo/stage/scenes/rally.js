/* A rally stage: the car idles along until the music starts, then races, its lights following the kick. */

import { createView } from '../projection.js';
import { drawGround, drawMountains, drawRoad, drawSky, roadX, roadY, roadYaw } from '../landscape.js';
import { drawCar, drawDust } from '../car.js';

const IDLE_KMH = 38;
const RACING_KMH = 164;
/** How quickly the car gets up to speed, as a share of the difference per second. */
const ACCELERATION = 0.9;
/** The scenery moves slower than the speed suggests, or the trees would only flicker past. */
const METRES_PER_SECOND_PER_KMH = 0.17;
const CAMERA_HEIGHT = 2.3;
const CAR_DISTANCE = 7.6;

export function createRallyScene() {
  const state = { z: 0, speed: IDLE_KMH, seconds: 0 };
  return {
    draw(context, frame) {
      advance(state, frame.elapsed, frame.isPlaying);
      drawStage(context, frame, state);
    }
  };
}

function advance(state, seconds, isRacing) {
  const target = isRacing ? RACING_KMH + 14 * Math.sin(state.z * 0.02) : IDLE_KMH;
  state.speed += (target - state.speed) * Math.min(1, ACCELERATION * seconds);
  state.z += state.speed * METRES_PER_SECOND_PER_KMH * seconds;
  state.seconds += seconds;
}

function drawStage(context, { width, height, pulse }, state) {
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
}
