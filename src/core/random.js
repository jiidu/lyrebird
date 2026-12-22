/* Seeded random numbers, so that the same seed always composes the same song. */

const UINT32_RANGE = 4294967296;

/** Turns any string or number into a 32-bit seed. */
export function toSeed(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value >>> 0;
  }
  const text = String(value ?? '');
  // FNV-1a: a short, well-spread string hash.
  let hash = 2166136261;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Creates a random number generator (mulberry32) with helpers for musical choices.
 * @param {number|string} seed
 */
export function createRandom(seed = Date.now()) {
  let state = toSeed(seed);

  function next() {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / UINT32_RANGE;
  }

  function float(min = 0, max = 1) {
    return min + next() * (max - min);
  }

  /** Integer between min and max, both included. */
  function int(min, max) {
    return Math.floor(float(min, max + 1));
  }

  function chance(probability) {
    return next() < probability;
  }

  function pick(items) {
    if (items.length === 0) {
      throw new Error('Cannot pick from an empty list');
    }
    return items[Math.floor(next() * items.length)];
  }

  /** Picks from [{ value, weight }] or from parallel arrays (values, weights). */
  function weighted(itemsOrValues, weights) {
    const values = weights ? itemsOrValues : itemsOrValues.map(item => item.value);
    const itemWeights = weights ?? itemsOrValues.map(item => item.weight);
    const total = itemWeights.reduce((sum, weight) => sum + Math.max(0, weight), 0);
    if (total <= 0) {
      return pick(values);
    }
    let remaining = next() * total;
    for (let index = 0; index < values.length; index++) {
      remaining -= Math.max(0, itemWeights[index]);
      if (remaining < 0) {
        return values[index];
      }
    }
    return values[values.length - 1];
  }

  function shuffle(items) {
    const copy = [...items];
    for (let index = copy.length - 1; index > 0; index--) {
      const swapIndex = Math.floor(next() * (index + 1));
      [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
    }
    return copy;
  }

  /** A new independent generator, so one part of a song can change without shifting the rest. */
  function fork(label) {
    return createRandom(toSeed(`${state}:${label}`));
  }

  return { next, float, int, chance, pick, weighted, shuffle, fork };
}
