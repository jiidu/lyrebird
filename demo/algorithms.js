/*
 * The algorithms that the demo page can play. Each has a name of its own (lyre-1, lyre-2, ...) and stands for a
 * genre, a seed and the options that compose its music. The page offers them by the name of the genre.
 */

export const ALGORITHMS = [
  {
    name: 'lyre-1',
    label: 'Techno',
    genre: 'techno',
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
    options: { seed: 545165, form: 'short' }
  },
  {
    name: 'lyre-4',
    label: 'Hardstyle',
    genre: 'hardstyle',
    options: { seed: 6, form: 'short' }
  },
  {
    name: 'lyre-5',
    label: 'Trance',
    genre: 'trance',
    options: { seed: 6, form: 'short' }
  }
];
