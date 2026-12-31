/*
 * The genre generators by name. Others join as their algorithms are ready. A genre with V2 in its name is a version that
 * real music has taught; the original stays beside it, unchanged.
 * Each takes { seed, key, mode, bpm, era, round } (all optional) and returns song data.
 */

import { generateDrumAndBass, generateLiquidDrumAndBass } from './drum-and-bass.js';
import { generateDrumAndBassV2, generateLiquidDrumAndBassV2 } from './drum-and-bass-v2.js';
import { generateHardstyle } from './hardstyle.js';
import { generateHardstyleV2 } from './hardstyle-v2.js';
import { generateHipHop } from './hip-hop.js';
import { generateHipHopV2 } from './hip-hop-v2.js';
import { generateJazz } from './jazz.js';
import { generateJazzV2 } from './jazz-v2.js';
import { generatePsytrance } from './psytrance.js';
import { generatePsytranceV2 } from './psytrance-v2.js';
import { generateRallyHouse } from './rally-house.js';
import { generateRallyHouseV2 } from './rally-house-v2.js';
import { generateTechno } from './techno.js';
import { generateTechnoV2 } from './techno-v2.js';
import { generateTrance } from './trance.js';
import { generateTranceV2 } from './trance-v2.js';

export const GENRES = {
  techno: generateTechno,
  drumAndBass: generateDrumAndBass,
  liquidDrumAndBass: generateLiquidDrumAndBass,
  hardstyle: generateHardstyle,
  trance: generateTrance,
  rallyHouse: generateRallyHouse,
  psytrance: generatePsytrance,
  hipHop: generateHipHop,
  jazz: generateJazz,
  jazzV2: generateJazzV2,
  hipHopV2: generateHipHopV2,
  hardstyleV2: generateHardstyleV2,
  tranceV2: generateTranceV2,
  psytranceV2: generatePsytranceV2,
  technoV2: generateTechnoV2,
  drumAndBassV2: generateDrumAndBassV2,
  liquidDrumAndBassV2: generateLiquidDrumAndBassV2,
  rallyHouseV2: generateRallyHouseV2
};

/**
 * Composes a song in the given genre. The same seed always gives the same song.
 * @param {string} genre A key of GENRES.
 * @param {object} [options] seed, key ('A', 'F#'), mode ('minor', 'phrygian', ...), bpm, era ('ps1', 'ps2' or null).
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
 * round in the same key, tempo and sound.
 */
export function createRoundComposer(genre, options = {}) {
  return song => generateSong(genre, { ...options, round: song.round + 1 });
}
