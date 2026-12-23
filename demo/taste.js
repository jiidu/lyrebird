/*
 * The visitor's taste, as numbers: how much each part of a song plays and how long its notes are. New songs are drawn
 * from several candidates. Every other one or so resembles the good songs, and the rest are as unlike the latest songs
 * as possible: otherwise the first liked song would decide everything that is heard after it. The composing itself does
 * not change, so a song code still means the same music for everyone.
 */

import { withNewSeed } from './song-code.js';

/** Composing one takes some milliseconds, so this many do not make the page wait. */
const CANDIDATE_COUNT = 12;
/** How often a new song is chosen for being different. */
const DIFFERENT_CHANCE = 0.5;
/** A familiar song is any of this many best candidates: always taking the best one would make them all alike. */
const FAMILIAR_CHOICES = 4;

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

/** How far a song is from the closest of some others. It is not compared with their average: two styles are not one mix. */
function distanceToNearest(traits, others) {
  return Math.min(...others.map(other => distanceBetween(traits, other)));
}

/** How well a song suits a taste; the larger, the better. */
export function suitability(traits, { good, bad }) {
  const nearest = songs => (songs.length === 0 ? 0 : distanceToNearest(traits, songs));
  return nearest(bad) - nearest(good);
}

/**
 * The algorithm with the seed of a new song.
 * @param {object} algorithm
 * @param {{good:Array<object>, bad:Array<object>, recent:Array<object>}} taste The traits of the songs rated in the
 *   same genre and of those heard last.
 * @param {(algorithm:object) => object} compose Composes the first round.
 * @param {() => number} [random]
 */
export function withSeedToTaste(algorithm, taste, compose, random = Math.random) {
  if (taste.good.length + taste.bad.length === 0) {
    return withNewSeed(algorithm);
  }
  const candidates = Array.from({ length: CANDIDATE_COUNT }, () => {
    const candidate = withNewSeed(algorithm);
    return { candidate, traits: traitsOf(compose(candidate)) };
  });
  const chosen =
    random() < DIFFERENT_CHANCE ? mostDifferent(candidates, taste) : oneOfFamiliar(candidates, taste, random);
  return chosen.candidate;
}

/** The candidate farthest from everything that has been liked or heard lately, but not one of those near a bad song. */
function mostDifferent(candidates, { good, bad, recent }) {
  const acceptable = bestBy(candidates, ({ traits }) => suitability(traits, { good: [], bad })).slice(
    0,
    CANDIDATE_COUNT / 2
  );
  const known = [...good, ...recent];
  return known.length === 0 ? acceptable[0] : bestBy(acceptable, ({ traits }) => distanceToNearest(traits, known))[0];
}

function oneOfFamiliar(candidates, taste, random) {
  const familiar = bestBy(candidates, ({ traits }) => suitability(traits, taste)).slice(0, FAMILIAR_CHOICES);
  return familiar[Math.floor(random() * familiar.length)];
}

/** The items from the highest score to the lowest. */
function bestBy(items, scoreOf) {
  return items
    .map(item => ({ item, score: scoreOf(item) }))
    .sort((one, other) => other.score - one.score)
    .map(({ item }) => item);
}
