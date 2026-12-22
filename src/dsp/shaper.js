/* Waveshaper curves for saturation and bit crushing, cached because they never change. */

const CURVE_LENGTH = 4096;
const curveCache = new Map();

function cached(key, build) {
  if (!curveCache.has(key)) {
    curveCache.set(key, build());
  }
  return curveCache.get(key);
}

/**
 * Soft saturation (tanh), normalised so full-scale input stays at full scale. drive 1 is barely
 * audible warmth, 3–5 clearly driven, 10+ distortion.
 */
export function getSaturationCurve(drive) {
  const roundedDrive = Math.max(0.1, Math.round(drive * 10) / 10);
  return cached(`tanh:${roundedDrive}`, () => {
    const curve = new Float32Array(CURVE_LENGTH);
    const normaliser = Math.tanh(roundedDrive);
    for (let index = 0; index < CURVE_LENGTH; index++) {
      const input = (index / (CURVE_LENGTH - 1)) * 2 - 1;
      curve[index] = Math.tanh(input * roundedDrive) / normaliser;
    }
    return curve;
  });
}

/** Quantises the signal to the given bit depth: the gritty sound of old consoles. */
export function getBitCrushCurve(bits) {
  const roundedBits = Math.max(1, Math.round(bits));
  return cached(`crush:${roundedBits}`, () => {
    const curve = new Float32Array(CURVE_LENGTH);
    const levels = Math.pow(2, roundedBits - 1);
    for (let index = 0; index < CURVE_LENGTH; index++) {
      const input = (index / (CURVE_LENGTH - 1)) * 2 - 1;
      curve[index] = Math.round(input * levels) / levels;
    }
    return curve;
  });
}

/** A saturating WaveShaperNode. Oversampling keeps the added harmonics from folding back as harsh aliasing. */
export function createSaturator(context, drive, oversample = '4x') {
  const shaper = context.createWaveShaper();
  shaper.curve = getSaturationCurve(drive);
  shaper.oversample = oversample;
  return shaper;
}
