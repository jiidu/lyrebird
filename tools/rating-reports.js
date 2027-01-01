/* Reads the song ratings that visitors have sent as GitHub issues (see demo/ratings.js, which writes them). */

import { VERDICTS } from '../demo/ratings.js';

const RATED_SONG = /^- `((lyre-\d+)\.\d+\.\d+)` \(version ([\d.]+)\)/;

/** @returns {Array<{song:string, name:string, verdict:string}>} name is that of the algorithm. */
function readReport(body) {
  const ratings = [];
  let verdict = null;
  for (const line of body.split(/\r?\n/)) {
    verdict = Object.keys(VERDICTS).find(name => VERDICTS[name] === line.trim()) ?? verdict;
    const [, code, name, version] = line.match(RATED_SONG) ?? [];
    if (verdict && code) {
      ratings.push({ song: `${code} ${version}`, name, verdict });
    }
  }
  return ratings;
}

/**
 * Counts the good and the bad ratings of each algorithm. The same song may be sent many times, for example when its
 * comment changes: only the latest rating of it counts.
 * @param {string[]} bodies The texts of the issues, the oldest first.
 * @returns {Object<string, {good:number, bad:number}>} By the name of the algorithm.
 */
export function countRatings(bodies) {
  const latest = new Map(bodies.flatMap(readReport).map(rating => [rating.song, rating]));
  const counts = {};
  for (const { name, verdict } of latest.values()) {
    counts[name] ??= { good: 0, bad: 0 };
    counts[name][verdict]++;
  }
  return counts;
}
