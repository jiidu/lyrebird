/* Shared noise buffers, generated once per audio context. */

const NOISE_SECONDS = 2;
const buffersByContext = new WeakMap();

function generateWhite(length) {
  const data = new Float32Array(length);
  for (let index = 0; index < length; index++) {
    data[index] = Math.random() * 2 - 1;
  }
  return data;
}

/** Pink noise (equal energy per octave) with Paul Kellet's refined filter: softer and more natural than white. */
function generatePink(length) {
  const data = new Float32Array(length);
  let b0 = 0,
    b1 = 0,
    b2 = 0,
    b3 = 0,
    b4 = 0,
    b5 = 0,
    b6 = 0;
  for (let index = 0; index < length; index++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    data[index] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
  }
  return data;
}

const GENERATORS = { white: generateWhite, pink: generatePink };

export function getNoiseBuffer(context, color = 'white') {
  let buffers = buffersByContext.get(context);
  if (!buffers) {
    buffers = {};
    buffersByContext.set(context, buffers);
  }
  if (!buffers[color]) {
    const generate = GENERATORS[color];
    if (!generate) {
      throw new Error(`Unknown noise color: ${color}`);
    }
    const length = Math.floor(context.sampleRate * NOISE_SECONDS);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    buffer.copyToChannel(generate(length), 0);
    buffers[color] = buffer;
  }
  return buffers[color];
}

/** A looping noise source. Start it with startNoise so that repeated hits do not sound identical. */
export function createNoiseSource(context, color = 'white') {
  const source = context.createBufferSource();
  source.buffer = getNoiseBuffer(context, color);
  source.loop = true;
  return source;
}

/** Starts a noise source at a random point of its buffer. */
export function startNoise(source, time) {
  source.start(time, Math.random() * NOISE_SECONDS);
}
