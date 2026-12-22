/* Drum patterns as text: one character per 16th note. */

/** Steps per beat in a drum pattern string: 16th notes. */
export const PATTERN_STEPS_PER_BEAT = 4;

const PATTERN_VELOCITIES = { X: 1, x: 0.78, o: 0.55, g: 0.32 };

/**
 * Drum pattern strings, one character per 16th note: X accent, x normal, o soft, g ghost, . or - rest.
 * Spaces and | are ignored, so 'x... x... x... x...' is a four-on-the-floor bar.
 * @returns {Array<{step:number, velocity:number}>}
 */
export function parsePattern(pattern) {
  const hits = [];
  let step = 0;
  for (const symbol of pattern) {
    if (symbol === ' ' || symbol === '|') {
      continue;
    }
    if (PATTERN_VELOCITIES[symbol] !== undefined) {
      hits.push({ step, velocity: PATTERN_VELOCITIES[symbol] });
    } else if (symbol !== '.' && symbol !== '-') {
      throw new Error(`Unknown drum pattern symbol "${symbol}" in "${pattern}". Use X x o g for hits and . for rests.`);
    }
    step++;
  }
  return hits;
}

/** Number of 16th steps in a pattern string. */
export function patternLength(pattern) {
  return pattern.replace(/[ |]/g, '').length;
}
