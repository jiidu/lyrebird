/* The genre generators by name: electronic music for games. Each takes { seed, key, mode, bpm, era } (all optional) and returns song data. */

import { generateTrance } from './trance.js';
import { generateTechno } from './techno.js';
import { generateHouse } from './house.js';
import { generateAmbientHouse } from './ambient-house.js';
import { generateRallyHouse } from './rally-house.js';
import { generateBreakbeat } from './breakbeat.js';
import { generateLiquidDnb } from './liquid-dnb.js';
import { generateAmbientDnb } from './ambient-dnb.js';
import { generateRallyTheme } from './rally-theme.js';
import { generateAmbient } from './ambient.js';

export const GENRES = {
  ambientDnb: generateAmbientDnb,
  rallyTheme: generateRallyTheme,
  trance: generateTrance,
  techno: generateTechno,
  house: generateHouse,
  ambientHouse: generateAmbientHouse,
  rallyHouse: generateRallyHouse,
  breakbeat: generateBreakbeat,
  liquidDnb: generateLiquidDnb,
  ambient: generateAmbient
};

/**
 * Composes a song in the given genre. The same seed always gives the same song.
 * @param {string} genre A key of GENRES.
 * @param {object} [options] seed, key ('A', 'F#'), mode ('major', 'minor', ...), bpm, era ('ps1', 'ps2' or null).
 */
export function generateSong(genre, options = {}) {
  const generate = GENRES[genre];
  if (!generate) {
    throw new Error(`Unknown genre: ${genre}. Genres: ${Object.keys(GENRES).join(', ')}`);
  }
  return { ...generate(options), round: options.round ?? 0 };
}

/**
 * For music that never repeats itself: a nextRound function for MusicPlayer.play that composes round after
 * round in the same key, tempo and sound. Techno varies its melody by round; the other genres repeat theirs.
 */
export function createRoundComposer(genre, options = {}) {
  return song => generateSong(genre, { ...options, round: song.round + 1 });
}
