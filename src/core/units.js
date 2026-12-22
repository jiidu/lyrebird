/* Small numeric helpers shared by every part of the engine. */

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function lerp(from, to, amount) {
  return from + (to - from) * amount;
}

/** Converts decibels to a linear gain factor (0 dB = 1). */
export function dbToGain(db) {
  return Math.pow(10, db / 20);
}

/** Positive modulo: mod(-1, 7) is 6, not -1. */
export function mod(value, divisor) {
  return ((value % divisor) + divisor) % divisor;
}

/** Lowest frequency the engine schedules on filters: the bottom of human hearing. */
export const MIN_FREQUENCY = 20;

/** Keeps a filter or oscillator frequency inside the audible range and below Nyquist for the context. */
export function clampFrequency(frequency, sampleRate) {
  const nyquistSafeLimit = sampleRate * 0.45;
  return clamp(frequency, MIN_FREQUENCY, nyquistSafeLimit);
}
