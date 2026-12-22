/* The genre generators by name. Each takes { seed, key, mode, bpm, era } (all optional) and returns song data. */

import { generateTrance } from './trance.js';
import { generateTechno } from './techno.js';
import { generateHouse } from './house.js';
import { generateAmbientHouse } from './ambient-house.js';
import { generateRallyHouse } from './rally-house.js';
import { generateGranTurismo } from './gran-turismo.js';
import { generateBreakbeat } from './breakbeat.js';
import { generateLiquidDnb } from './liquid-dnb.js';
import { generateClassical } from './classical.js';
import { generateAmbient } from './ambient.js';
import { generateChiptune } from './chiptune.js';

export const GENRES = {
  trance: generateTrance,
  techno: generateTechno,
  house: generateHouse,
  ambientHouse: generateAmbientHouse,
  rallyHouse: generateRallyHouse,
  granTurismo: generateGranTurismo,
  breakbeat: generateBreakbeat,
  liquidDnb: generateLiquidDnb,
  classical: generateClassical,
  ambient: generateAmbient,
  chiptune: generateChiptune
};

/**
 * Composes a song in the given genre. The same seed always gives the same song.
 * @param {string} genre A key of GENRES.
 * @param {object} [options] seed, key ('A', 'F#'), mode ('major', 'minor', ...), bpm, era ('ps1', 'ps2' or null);
 *   classical also takes ensemble ('piano', 'strings', 'orchestra') and waltz.
 */
export function generateSong(genre, options = {}) {
  const generate = GENRES[genre];
  if (!generate) {
    throw new Error(`Unknown genre: ${genre}. Genres: ${Object.keys(GENRES).join(', ')}`);
  }
  return generate(options);
}
