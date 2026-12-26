/* Click-free envelopes scheduled on AudioParams. */

/** setTargetAtTime reaches -60 dB of the remaining distance after this many time constants (ln 1000). */
export const TIME_CONSTANTS_TO_SILENCE = 6.9;
/** A decay stage counts as done when 98 % of the way to the sustain level (ln 50 ≈ 4). */
const TIME_CONSTANTS_TO_SUSTAIN = 4;
/** Shortest stage time: anything faster clicks audibly. */
const MIN_STAGE_SECONDS = 0.002;

/**
 * Schedules a full ADSR for a note whose length is known in advance.
 * Values move from floor up to peak, decay to floor + (peak - floor) * sustain and release back to floor.
 * The level at note-off is computed analytically, so the release starts exactly where the envelope is
 * (cancelAndHoldAtTime would do this, but Firefox does not support it).
 * @returns {number} The time the release reaches silence.
 */
export function scheduleAdsr(param, { start, end, attack, decay, sustain, release, peak = 1, floor = 0 }) {
  const attackTime = Math.max(MIN_STAGE_SECONDS, attack);
  const decayConstant = Math.max(MIN_STAGE_SECONDS, decay) / TIME_CONSTANTS_TO_SUSTAIN;
  const releaseTime = Math.max(MIN_STAGE_SECONDS, release);
  const attackEnd = start + attackTime;
  const sustainLevel = floor + (peak - floor) * sustain;

  param.setValueAtTime(floor, start);
  if (end <= attackEnd) {
    const reached = floor + ((peak - floor) * (end - start)) / attackTime;
    param.linearRampToValueAtTime(reached, end);
  } else {
    param.linearRampToValueAtTime(peak, attackEnd);
    param.setTargetAtTime(sustainLevel, attackEnd, decayConstant);
    const levelAtEnd = sustainLevel + (peak - sustainLevel) * Math.exp(-(end - attackEnd) / decayConstant);
    param.setValueAtTime(levelAtEnd, end);
  }
  param.setTargetAtTime(floor, end, releaseTime / TIME_CONSTANTS_TO_SILENCE);
  return end + releaseTime;
}

/** The instrument's amplitude envelope with the attack and release that a note brings along, if any. */
export function withNoteTimes(amp, { attack = amp.attack, release = amp.release }) {
  return { ...amp, attack, release };
}

/** A percussive envelope: fast attack, then an exponential decay to silence. Returns the end time. */
export function schedulePercussive(param, { start, attack = 0.002, hold = 0, decay, peak = 1 }) {
  const attackEnd = start + Math.max(MIN_STAGE_SECONDS, attack);
  param.setValueAtTime(0, start);
  param.linearRampToValueAtTime(peak, attackEnd);
  param.setValueAtTime(peak, attackEnd + hold);
  param.setTargetAtTime(0, attackEnd + hold, Math.max(MIN_STAGE_SECONDS, decay) / TIME_CONSTANTS_TO_SILENCE);
  return attackEnd + hold + decay;
}

/** Ramps a frequency param exponentially, which our ears hear as an even sweep. */
export function sweepFrequency(param, { start, end, from, to }) {
  param.setValueAtTime(Math.max(1, from), start);
  param.exponentialRampToValueAtTime(Math.max(1, to), Math.max(start + MIN_STAGE_SECONDS, end));
}

/** Velocity (0–1) to gain. sensitivity 0 ignores velocity, 1 follows a curve close to how loudness is heard. */
export function velocityToGain(velocity, sensitivity = 0.8) {
  const perceptualCurve = Math.pow(velocity, 1.6);
  return 1 - sensitivity + sensitivity * perceptualCurve;
}

/** Disconnects every node once the given source has stopped, so finished voices are garbage collected. */
export function disconnectWhenEnded(source, nodes) {
  source.onended = () => {
    for (const node of nodes) {
      node.disconnect();
    }
  };
}
