import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALGORITHMS, byLikes } from '../../demo/algorithms.js';
import { reportAddress } from '../../demo/ratings.js';
import { countRatings } from '../../tools/rating-reports.js';

const rating = (code, verdict, { version = '0.1.0', comment = '' } = {}) => ({ code, verdict, version, comment });
const reportOf = ratings => new URL(reportAddress(ratings)).searchParams.get('body');

test('the ratings are counted from the reports that the page writes', () => {
  const report = reportOf([
    rating('lyre-1.1.1', 'good'),
    rating('lyre-1.2.1', 'good', { comment: 'nice' }),
    rating('lyre-1.3.1', 'bad'),
    rating('lyre-10.1.1', 'bad')
  ]);
  assert.deepEqual(countRatings([report]), { 'lyre-1': { good: 2, bad: 1 }, 'lyre-10': { good: 0, bad: 1 } });
});

test('a song that is sent again counts once, by its latest rating, but another version of it is another song', () => {
  const reports = [
    reportOf([rating('lyre-1.1.1', 'good')]),
    reportOf([rating('lyre-1.1.1', 'bad'), rating('lyre-1.1.1', 'good', { version: '0.2.0' })])
  ];
  assert.deepEqual(countRatings(reports), { 'lyre-1': { good: 1, bad: 1 } });
});

test('the most liked come first, and of equals the one with fewer bad ratings', () => {
  const counts = { a: { good: 1, bad: 2 }, b: { good: 5, bad: 9 }, c: { good: 1, bad: 0 }, e: { good: 0, bad: 1 } };
  const names = byLikes(
    ['a', 'b', 'c', 'e', 'd'].map(name => ({ name })),
    counts
  ).map(({ name }) => name);
  assert.deepEqual(names, ['b', 'c', 'a', 'd', 'e']);
  assert.equal(byLikes(ALGORITHMS).length, ALGORITHMS.length);
});
