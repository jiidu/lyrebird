/* A rally stage: the car idles along until the music starts, then races, its lights following the kick. */

import { createView } from '../projection.js';
import { drawGround, drawMountains, drawRoad, drawSky, roadPitch, roadX, roadY, roadYaw } from '../landscape.js';
import { drawCar, drawDust, drawShadow } from '../car.js';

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

/** The camera follows the road behind the car and looks where the car is heading. */
export function cameraAt(z, pulse) {
  return {
    x: roadX(z),
    y: roadY(z) + CAMERA_HEIGHT + pulse * 0.06,
    z,
    yaw: roadYaw(z + CAR_DISTANCE)
  };
}

/** The car lies along the road, drifts to the outside of a bend and turns its nose in. */
export function carPoseAt(cameraZ, pulse) {
  const z = cameraZ + CAR_DISTANCE;
  const slide = roadYaw(z + 14) - roadYaw(z);
  return {
    x: roadX(z) + slide * 2.5,
    y: roadY(z) + (1 - pulse) * 0.04,
    z,
    yaw: roadYaw(z) + slide * 0.9,
    pitch: roadPitch(z)
  };
}

function drawStage(context, { width, height, pulse }, state) {
  const view = createView(width, height, cameraAt(state.z, pulse));
  const pose = carPoseAt(state.z, pulse);
  drawSky(context, view);
  drawMountains(context, view);
  drawGround(context, view);
  drawRoad(context, view, pose.z, () => {
    drawShadow(context, view, pose);
    // The dust stays behind the car's outline, or it would blot out the wheels.
    drawDust(context, view, pose, state.seconds, state.speed / RACING_KMH);
    drawCar(context, view, pose, pulse);
  });
}
