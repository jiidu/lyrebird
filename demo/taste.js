/*
 * The visitor's taste, as numbers: how much each part of a song plays and how long its notes are. New songs are drawn
 * from several candidates, preferring one that is like the good songs and unlike the bad ones. The composing itself does not
 * change, so a song code still means the same music for everyone.
 */

import { withNewSeed } from './song-code.js';

/** Composing one takes some milliseconds, so this many do not make the page wait. */
const CANDIDATE_COUNT = 12;
/** How often a new song is drawn freely all the same, so that there is always something new to like. */
const SURPRISE_CHANCE = 0.25;

/** @returns {Object<string, number>} The traits of a song: its tempo, and each part's notes per beat and their length. */
export function traitsOf(song) {
  const traits = { bpm: song.bpm };
  for (const channel of Object.keys(song.channels)) {
    const notes = song.events.filter(event => event.channel === channel);
    if (notes.length > 0) {
      const totalLength = notes.reduce((sum, { duration }) => sum + duration, 0);
      traits[`${channel} notes`] = notes.length / song.lengthBeats;
      traits[`${channel} length`] = totalLength / notes.length;
    }
  }
  return traits;
}

/** How different two songs are: 0 for the same traits, 1 for nothing in common. */
export function distanceBetween(traits, otherTraits) {
  const names = [...new Set([...Object.keys(traits), ...Object.keys(otherTraits)])];
  const differences = names.map(name => {
    const [value, other] = [traits[name] ?? 0, otherTraits[name] ?? 0];
    return Math.abs(value - other) / Math.max(value, other);
  });
  return differences.reduce((sum, difference) => sum + difference, 0) / names.length;
}

/**
 * How well a song suits a taste; the larger, the better. It is compared with the closest rated song, not with the
 * average: a taste for two styles is not one for their mix.
 */
export function suitability(traits, { good, bad }) {
  const nearest = songs => (songs.length === 0 ? 0 : Math.min(...songs.map(song => distanceBetween(traits, song))));
  return nearest(bad) - nearest(good);
}

/**
 * The algorithm with the seed of a new song.
 * @param {object} algorithm
 * @param {{good:Array<object>, bad:Array<object>}} taste The traits of the songs rated in the same genre.
 * @param {(algorithm:object) => object} compose Composes the first round.
 * @param {() => number} [random]
 */
export function withSeedToTaste(algorithm, taste, compose, random = Math.random) {
  const hasTaste = taste.good.length + taste.bad.length > 0;
  if (!hasTaste || random() < SURPRISE_CHANCE) {
    return withNewSeed(algorithm);
  }
  const candidates = Array.from({ length: CANDIDATE_COUNT }, () => {
    const candidate = withNewSeed(algorithm);
    return { candidate, score: suitability(traitsOf(compose(candidate)), taste) };
  });
  return candidates.reduce((best, other) => (other.score > best.score ? other : best)).candidate;
}
