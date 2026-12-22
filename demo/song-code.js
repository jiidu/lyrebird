/*
 * Song codes: a round of music as a short text, such as lyre-1.6.3, which stands for the algorithm, the seed and
 * the round. The same code composes the same notes for everyone who has the same version of Lyrebird.
 */

import { ALGORITHMS } from './algorithms.js';

const CODE_PATTERN = /^([a-z]+-\d+)\.(\d{1,10})\.(\d{1,4})$/;
const LARGEST_SEED = 2 ** 32 - 1;

/** @param {{name:string, seed:number, round:number}} parts round counts from 0; people count from 1. */
export function formatSongCode({ name, seed, round }) {
  return `${name}.${seed}.${round + 1}`;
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
