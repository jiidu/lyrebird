/*
 * The algorithms that the demo page can play. Each has a name of its own (lyre-1, lyre-2, ...) and stands for a
 * genre, a seed and the options that compose its music. The page offers them by the name of the genre. The hidden ones
 * wait for a better sound: only their song codes still play them.
 */

export const ALGORITHMS = [
  {
    name: 'lyre-1',
    label: 'Techno',
    genre: 'techno',
    isHidden: true,
    options: { seed: 6, form: 'short' }
  },
  {
    name: 'lyre-2',
    label: 'Drum and bass',
    genre: 'drumAndBass',
    isHidden: true,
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
    isHidden: true,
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
  }
];
