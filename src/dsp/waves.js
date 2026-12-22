/* Custom oscillator waveforms (PeriodicWave), cached per audio context. */

const HARMONIC_COUNT = 64;
const wavesByContext = new WeakMap();

function cachedWave(context, key, buildCoefficients) {
  let waves = wavesByContext.get(context);
  if (!waves) {
    waves = new Map();
    wavesByContext.set(context, waves);
  }
  if (!waves.has(key)) {
    const { real, imag } = buildCoefficients();
    waves.set(key, context.createPeriodicWave(real, imag));
  }
  return waves.get(key);
}

/** A pulse wave with the given duty cycle (0.5 is a square, 0.125 the thin NES pulse). */
export function getPulseWave(context, duty) {
  return cachedWave(context, `pulse:${duty}`, () => {
    const real = new Float32Array(HARMONIC_COUNT);
    const imag = new Float32Array(HARMONIC_COUNT);
    for (let harmonic = 1; harmonic < HARMONIC_COUNT; harmonic++) {
      real[harmonic] = (2 / (harmonic * Math.PI)) * Math.sin(harmonic * Math.PI * duty);
    }
    return { real, imag };
  });
}

/** A wave from harmonic amplitudes: [1, 0.5, 0.25] is the fundamental, 2nd and 3rd harmonics. */
export function getHarmonicWave(context, amplitudes) {
  return cachedWave(context, `harmonics:${amplitudes.join(',')}`, () => {
    const real = new Float32Array(amplitudes.length + 1);
    const imag = new Float32Array(amplitudes.length + 1);
    amplitudes.forEach((amplitude, index) => {
      imag[index + 1] = amplitude;
    });
    return { real, imag };
  });
}

/** Gives an OscillatorNode the named wave: a built-in type, 'pulse25', 'pulse12' or harmonics. */
export function applyWave(oscillator, wave) {
  const context = oscillator.context;
  if (Array.isArray(wave)) {
    oscillator.setPeriodicWave(getHarmonicWave(context, wave));
  } else if (wave === 'pulse25') {
    oscillator.setPeriodicWave(getPulseWave(context, 0.25));
  } else if (wave === 'pulse12') {
    oscillator.setPeriodicWave(getPulseWave(context, 0.125));
  } else {
    oscillator.type = wave;
  }
}
