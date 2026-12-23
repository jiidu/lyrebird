/*
 * Song codes: a round of music as a short text, such as lyre-1.6.3, which stands for the algorithm, the seed and
 * the round. The same code composes the same notes for everyone who has the same version of Lyrebird.
 */

import { ALGORITHMS } from './algorithms.js';

const CODE_PATTERN = /^([a-z]+-\d+)\.(\d{1,10})\.(\d{1,4})$/;
/** The page address's parameter for a song code: ?song=lyre-1.6.3 */
const SONG_PARAMETER = 'song';
const TEMPO_PATTERN = /^\d{2,3}$/;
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

/**
 * What a page address says about the song to open.
 * @returns {{code:string, tempo:number|null, version:string|null}} code is empty if the address has none.
 */
export function songInAddress(address) {
  const { searchParams } = new URL(address);
  const tempo = searchParams.get('tempo') ?? '';
  return {
    code: searchParams.get(SONG_PARAMETER) ?? '',
    tempo: TEMPO_PATTERN.test(tempo) ? Number(tempo) : null,
    version: searchParams.get('version')
  };
}

/**
 * The page's address with a song in it, so that opening it plays the song.
 * @param {string} address
 * @param {{code:string, genre:string, tempo:number, version:string}} song The code alone decides the music; genre is
 *   there for people to read, and version tells whether the algorithms have changed since.
 */
export function addressWithSong(address, { code, genre, tempo, version }) {
  const url = new URL(address);
  for (const [name, value] of Object.entries({ [SONG_PARAMETER]: code, genre, tempo, version })) {
    url.searchParams.set(name, String(value));
  }
  return url.href;
}

/** The page's address without the details that addressWithSong adds. */
export function addressWithoutSong(address) {
  const url = new URL(address);
  for (const name of [SONG_PARAMETER, 'genre', 'tempo', 'version']) {
    url.searchParams.delete(name);
  }
  return url.href;
}
