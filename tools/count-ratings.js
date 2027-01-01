/* Counts the song ratings in the GitHub issues into demo/rating-counts.js, which orders the genre menu. */

import { writeFile } from 'node:fs/promises';
import { REPORT_TITLE } from '../demo/ratings.js';
import { countRatings } from './rating-reports.js';

const ISSUES_URL = 'https://api.github.com/repos/jiidu/lyrebird/issues?state=all&sort=created&direction=asc';
/** The most that GitHub gives at a time. */
const ISSUES_PER_PAGE = 100;

async function fetchIssues() {
  const issues = [];
  for (let page = 1; ; page++) {
    const response = await fetch(`${ISSUES_URL}&per_page=${ISSUES_PER_PAGE}&page=${page}`);
    if (!response.ok) {
      throw new Error(`GitHub answered ${response.status} ${response.statusText}`);
    }
    const found = await response.json();
    issues.push(...found);
    if (found.length < ISSUES_PER_PAGE) {
      return issues;
    }
  }
}

const reports = (await fetchIssues()).filter(({ title }) => title === REPORT_TITLE);
const counts = countRatings(reports.map(({ body }) => body ?? ''));
const numberOf = name => Number(name.split('-')[1]);
const lines = Object.keys(counts)
  .sort((one, other) => numberOf(one) - numberOf(other))
  .map(name => `  '${name}': { good: ${counts[name].good}, bad: ${counts[name].bad} }`);
await writeFile(
  new URL('../demo/rating-counts.js', import.meta.url),
  `/* Written by tools/count-ratings.js: update it with \`npm run ratings\`. */\n\nexport const RATING_COUNTS = {\n${lines.join(',\n')}\n};\n`
);
console.log(`Counted ${reports.length} reports.`);
