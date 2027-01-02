/*
 * The algorithms that the demo page can play. Each has a name of its own (lyre-1, lyre-2, ...) and stands for a
 * genre, a seed and the options that compose its music. The page offers them by the name of the genre. The
 * unfinished ones wait for a better sound, and the menu keeps them in a group of their own.
 */

import { RATING_COUNTS } from './rating-counts.js';

export const ALGORITHMS = [
  {
    name: 'lyre-1',
    label: 'Techno',
    genre: 'techno',
    isUnfinished: true,
    options: { seed: 6, form: 'short' }
  },
  {
    name: 'lyre-2',
    label: 'Drum and bass',
    genre: 'drumAndBass',
    options: { seed: 6, form: 'short' }
  },
  {
    name: 'lyre-3',
    label: 'Liquid drum and bass',
    genre: 'liquidDrumAndBass',
    isUnfinished: true,
    options: { seed: 545165, form: 'short' }
  },
  {
    name: 'lyre-4',
    label: 'Hardstyle',
    genre: 'hardstyle',
    isUnfinished: true,
    options: { seed: 6, form: 'short' }
  },
  {
    name: 'lyre-5',
    label: 'Trance',
    genre: 'trance',
    options: { seed: 6, form: 'short' }
  },
  {
    name: 'lyre-6',
    label: 'Rally house',
    genre: 'rallyHouse',
    options: { seed: 6, form: 'short' }
  },
  {
    name: 'lyre-7',
    label: 'Psychedelic trance',
    genre: 'psytrance',
    options: { seed: 6, form: 'short' }
  },
  {
    name: 'lyre-8',
    label: 'Hip hop',
    genre: 'hipHop',
    options: { seed: 6, form: 'short' }
  },
  {
    name: 'lyre-9',
    label: 'Jazz',
    genre: 'jazz',
    options: { seed: 6, form: 'short' }
  },
  {
    name: 'lyre-10',
    label: 'Jazz (v2)',
    genre: 'jazzV2',
    isUnfinished: true,
    options: { seed: 6, form: 'short' }
  },
  {
    name: 'lyre-11',
    label: 'Hip hop (v2)',
    genre: 'hipHopV2',
    isUnfinished: true,
    options: { seed: 6, form: 'short' }
  },
  {
    name: 'lyre-12',
    label: 'Hardstyle (v2)',
    genre: 'hardstyleV2',
    isUnfinished: true,
    options: { seed: 6, form: 'short' }
  },
  {
    name: 'lyre-13',
    label: 'Trance (v2)',
    genre: 'tranceV2',
    options: { seed: 6, form: 'short' }
  },
  {
    name: 'lyre-14',
    label: 'Psychedelic trance (v2)',
    genre: 'psytranceV2',
    isUnfinished: true,
    options: { seed: 6, form: 'short' }
  },
  {
    name: 'lyre-15',
    label: 'Techno (v2)',
    genre: 'technoV2',
    isUnfinished: true,
    options: { seed: 6, form: 'short' }
  },
  {
    name: 'lyre-16',
    label: 'Drum and bass (v2)',
    genre: 'drumAndBassV2',
    isUnfinished: true,
    options: { seed: 6, form: 'short' }
  },
  {
    name: 'lyre-17',
    label: 'Liquid drum and bass (v2)',
    genre: 'liquidDrumAndBassV2',
    isUnfinished: true,
    options: { seed: 6, form: 'short' }
  },
  {
    name: 'lyre-18',
    label: 'Rally house (v2)',
    genre: 'rallyHouseV2',
    options: { seed: 6, form: 'short' }
  }
];

/** The page always opens with a new song of this genre: Rally house, the one that works best. */
export const OPENING_ALGORITHM = ALGORITHMS.find(({ name }) => name === 'lyre-6');

const UNRATED = { good: 0, bad: 0 };

/** The algorithms from the most liked to the least: by their good ratings, and of equals the one with fewer bad ones first. */
export function byLikes(algorithms, counts = RATING_COUNTS) {
  const countsOf = ({ name }) => counts[name] ?? UNRATED;
  return algorithms.toSorted((one, other) => {
    const [ratings, otherRatings] = [countsOf(one), countsOf(other)];
    return otherRatings.good - ratings.good || ratings.bad - otherRatings.bad;
  });
}
