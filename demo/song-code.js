/*
 * Song codes: a round of music as a short text, such as lyre-1.6.3, which stands for the algorithm, the seed and
 * the round. The same code composes the same notes for everyone who has the same version of Lyrebird.
 */

import { ALGORITHMS } from './algorithms.js';

const CODE_PATTERN = /^([a-z]+-\d+)\.(\d{1,10})\.(\d{1,4})$/;
/** The page address's parameter for a song code: ?song=lyre-1.6.3 */
const SONG_PARAMETER = 'song';
const LARGEST_SEED = 2 ** 32 - 1;
/** New songs get seeds of at most six digits, so that their codes stay easy to read out and type. */
const NEW_SEED_COUNT = 1_000_000;

/** @param {{name:string, seed:number, round:number}} parts round counts from 0; people count from 1. */
export function formatSongCode({ name, seed, round }) {
  return `${name}.${seed}.${round + 1}`;
}

/** The same algorithm with a seed drawn at random: a new song. */
export function withNewSeed(algorithm) {
  const seed = Math.floor(Math.random() * NEW_SEED_COUNT);
  return { ...algorithm, options: { ...algorithm.options, seed } };
}

/**
 * @param {string} text
 * @returns {{algorithm:object, round:number}|null} The algorithm with the code's seed among its options, or null
 *   if the text is not a code of a known algorithm.
 */
export function parseSongCode(text) {
  const match = CODE_PATTERN.exec(text.trim().toLowerCase());
  const algorithm = ALGORITHMS.find(({ name }) => name === match?.[1]);
  const seed = Number(match?.[2]);
  const round = Number(match?.[3]) - 1;
  if (!algorithm || seed > LARGEST_SEED || round < 0) {
    return null;
  }
  return { algorithm: { ...algorithm, options: { ...algorithm.options, seed } }, round };
}

/** The song code in a page address, or an empty text. */
export function codeInAddress(address) {
  return new URL(address).searchParams.get(SONG_PARAMETER) ?? '';
}

/** The page's address with a song code in it, so that opening it plays the song. */
export function addressWithCode(address, code) {
  const url = new URL(address);
  url.searchParams.set(SONG_PARAMETER, code);
  return url.href;
}
