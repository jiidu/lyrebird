/* A low-poly raver: a cap, sunglasses, a bright shirt, wide trousers and a glow stick in each hand. */

const SKIN = '#c98d63';
const TROUSERS = ['#39406b', '#2c3257'];
const SHOE = '#f1f2f5';
const CAP = '#20222e';
const GLOW_STICKS = ['#8dff4a', '#ff4ad8'];

/** Body measures as shares of the dancer's height. */
const HIP = 0.47;
const SHOULDER = 0.79;
const HEAD = 0.9;
const HALF_HIP = 0.055;
const HALF_SHOULDER = 0.1;
const UPPER_ARM = 0.16;
const FOREARM = 0.16;
const THIGH = 0.24;
const SHIN = 0.24;

/**
 * @param {CanvasRenderingContext2D} context
 * @param {{x:number, ground:number, height:number, pose:object, shirt:string}} figure Pixels; see dance-moves.js.
 */
export function drawFigure(context, { x, ground, height, pose, shirt }) {
  const at = (across, up) => [Math.round(x + across * height), Math.round(ground - up * height)];
  const hipX = pose.sway;
  const hipY = HIP - pose.crouch;
  // The shoulders lag a little behind the hips, which makes the body lean into its steps.
  const shoulderX = pose.sway * 0.6;
  const shoulderY = SHOULDER - pose.crouch;
  const brush = { context, at, height };

  drawShadow(brush, hipX);
  [-1, 1].forEach((side, index) => {
    const [footX, footY] = pose.feet[index];
    const hip = [hipX + side * HALF_HIP, hipY];
    const foot = [hipX * 0.5 + footX, footY + 0.03];
    const knee = bend(hip, foot, THIGH, SHIN, side);
    drawLimb(brush, [hip, knee, foot], [0.105, 0.1, 0.12], TROUSERS[index]);
    drawBox(brush, foot[0] + side * 0.02, foot[1] - 0.012, 0.115, 0.04, SHOE);
  });
  drawTorso(brush, { hipX, hipY, shoulderX, shoulderY, shirt });
  drawHead(brush, shoulderX, HEAD - pose.crouch);
  [-1, 1].forEach((side, index) => {
    const shoulder = [shoulderX + side * HALF_SHOULDER, shoulderY - 0.02];
    const hand = [shoulder[0] + pose.hands[index][0], shoulder[1] + pose.hands[index][1]];
    const elbow = bend(shoulder, hand, UPPER_ARM, FOREARM, side);
    drawLimb(brush, [shoulder, elbow], [0.065, 0.05], shirt);
    drawLimb(brush, [elbow, hand], [0.042, 0.036], SKIN);
    drawGlowStick(brush, hand, side, GLOW_STICKS[index]);
  });
}

/**
 * Where the elbow or the knee goes when a two-part limb reaches from start to end: the law of cosines.
 * side tells which way it points.
 */
function bend(start, end, upper, lower, side) {
  const [dx, dy] = [end[0] - start[0], end[1] - start[1]];
  const distance = Math.max(0.001, Math.hypot(dx, dy));
  const reach = Math.min(distance, upper + lower);
  const along = (upper ** 2 - lower ** 2 + reach ** 2) / (2 * reach);
  const outward = Math.sqrt(Math.max(0, upper ** 2 - along ** 2));
  const middle = [start[0] + (dx / distance) * along, start[1] + (dy / distance) * along];
  const normal = [-dy / distance, dx / distance];
  const direction = normal[0] * side >= 0 ? 1 : -1;
  return [middle[0] + normal[0] * outward * direction, middle[1] + normal[1] * outward * direction];
}

/** Joins the points with straight pieces that taper from one width to the next. */
function drawLimb({ context, at, height }, points, widths, color) {
  context.fillStyle = color;
  for (let index = 0; index < points.length - 1; index++) {
    const [from, to] = [at(...points[index]), at(...points[index + 1])];
    const length = Math.max(1, Math.hypot(to[0] - from[0], to[1] - from[1]));
    const normal = [-(to[1] - from[1]) / length, (to[0] - from[0]) / length];
    const corner = ([x, y], width, side) => [
      x + (normal[0] * width * height * side) / 2,
      y + (normal[1] * width * height * side) / 2
    ];
    fillShape(context, [
      corner(from, widths[index], 1),
      corner(to, widths[index + 1], 1),
      corner(to, widths[index + 1], -1),
      corner(from, widths[index], -1)
    ]);
    // A round joint closes the gap on the outside of the bend.
    context.beginPath();
    context.arc(...to, (widths[index + 1] * height) / 2, 0, Math.PI * 2);
    context.fill();
  }
}

function drawTorso({ context, at }, { hipX, hipY, shoulderX, shoulderY, shirt }) {
  context.fillStyle = shirt;
  fillShape(context, [
    at(shoulderX - HALF_SHOULDER - 0.02, shoulderY),
    at(shoulderX + HALF_SHOULDER + 0.02, shoulderY),
    at(hipX + HALF_HIP + 0.045, hipY - 0.03),
    at(hipX - HALF_HIP - 0.045, hipY - 0.03)
  ]);
  // The side turned from the light.
  context.fillStyle = 'rgb(0 0 0 / 22%)';
  fillShape(context, [
    at(shoulderX + 0.03, shoulderY),
    at(shoulderX + HALF_SHOULDER + 0.02, shoulderY),
    at(hipX + HALF_HIP + 0.045, hipY - 0.03),
    at(hipX + 0.03, hipY - 0.03)
  ]);
}

function drawHead(brush, x, y) {
  drawBox(brush, x, y - 0.085, 0.05, 0.06, SKIN);
  drawBox(brush, x, y, 0.105, 0.13, SKIN);
  drawBox(brush, x, y + 0.055, 0.12, 0.05, CAP);
  drawBox(brush, x + 0.035, y + 0.032, 0.12, 0.014, CAP);
  drawBox(brush, x, y + 0.004, 0.1, 0.026, '#05060a');
}

/** A box centred on a point, all measures as shares of the dancer's height. */
function drawBox({ context, at, height }, x, y, width, boxHeight, color) {
  const [centerX, centerY] = at(x, y);
  context.fillStyle = color;
  context.fillRect(
    Math.round(centerX - (width * height) / 2),
    Math.round(centerY - (boxHeight * height) / 2),
    Math.max(1, Math.round(width * height)),
    Math.max(1, Math.round(boxHeight * height))
  );
}

function drawGlowStick({ context, at, height }, [x, y], side, color) {
  context.strokeStyle = color;
  context.lineCap = 'round';
  // A wide faint line under a thin bright one looks like a glow.
  for (const [width, opacity] of [
    [0.05, 0.25],
    [0.018, 1]
  ]) {
    context.globalAlpha = opacity;
    context.lineWidth = width * height;
    context.beginPath();
    context.moveTo(...at(x - side * 0.02, y - 0.035));
    context.lineTo(...at(x + side * 0.05, y + 0.08));
    context.stroke();
  }
  context.globalAlpha = 1;
}

function drawShadow({ context, at, height }, x) {
  context.fillStyle = 'rgb(0 0 0 / 45%)';
  context.beginPath();
  context.ellipse(...at(x * 0.5, 0), height * 0.2, height * 0.03, 0, 0, Math.PI * 2);
  context.fill();
}

function fillShape(context, points) {
  context.beginPath();
  points.forEach(point => context.lineTo(...point));
  context.closePath();
  context.fill();
}
