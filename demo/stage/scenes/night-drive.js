/* A synthwave drive through a city at night: the bass sets the speed, and the windows and signs follow the music. */

import { drawCar } from '../car.js';
import { avenueX, avenueYaw, drawAvenue, drawNightSky, drawTowers } from '../night-city.js';
import { createView } from '../projection.js';

/** Metres per second when nothing plays, with music, and what a full bass adds. */
const IDLE_SPEED = 6;
const CRUISING_SPEED = 17;
const BASS_SPEED = 9;
/** How quickly the car gets up to speed, as a share of the difference per second. */
const ACCELERATION = 0.9;
const CAMERA_HEIGHT = 2.1;
const CAR_DISTANCE = 7.2;
/** The car keeps to the right-hand lane. */
const LANE_X = 1.6;
const PAINT = { body: [60, 40, 120], stripe: [230, 40, 150], glass: [20, 16, 44], rubber: [10, 8, 20] };

export function createNightDriveScene() {
  let z = 0;
  let speed = IDLE_SPEED;
  return {
    draw(context, { width, height, elapsed, isPlaying, pulse, levels }) {
      const target = isPlaying ? CRUISING_SPEED + BASS_SPEED * levels.bass : IDLE_SPEED;
      speed += (target - speed) * Math.min(1, ACCELERATION * elapsed);
      z += speed * elapsed;
      const camera = { x: avenueX(z) + LANE_X * 0.6, y: CAMERA_HEIGHT, z, yaw: avenueYaw(z + CAR_DISTANCE) };
      const view = createView(width, height, camera);
      const carZ = z + CAR_DISTANCE;
      const pose = { x: avenueX(carZ) + LANE_X, y: 0, z: carZ, yaw: avenueYaw(carZ), pitch: 0 };
      drawNightSky(context, view, levels.bass);
      drawAvenue(context, view);
      drawTowers(context, view, levels, pulse);
      drawCar(context, view, pose, pulse, PAINT);
    }
  };
}
