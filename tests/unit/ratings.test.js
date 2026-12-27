import { test } from 'node:test';
import assert from 'node:assert/strict';
import { latestThatFit, reportAddress } from '../../demo/ratings.js';

/** GitHub answers longer addresses with an error. */
const GITHUB_LIMIT = 8000;
const ratingsWith = (count, comment) =>
  Array.from({ length: count }, (_, seed) => ({
    code: `lyre-1.${seed}.1`,
    version: '0.0.1',
    verdict: 'good',
    comment
  }));

test('a comment follows its song in the report, and a song without one has none', () => {
  const [commented, plain] = [...ratingsWith(1, 'Great bass'), ...ratingsWith(1, '')];
  const body = new URL(reportAddress([commented, plain])).searchParams.get('body');
  assert.ok(body.includes('- `lyre-1.0.1` (version 0.0.1): Great bass\n- `lyre-1.0.1` (version 0.0.1)\n'));
});

test('a report keeps the latest ratings that GitHub accepts in one address', () => {
  const few = ratingsWith(3, 'Hyvä');
  assert.deepEqual(latestThatFit(few), few);
  const many = ratingsWith(80, 'ä'.repeat(200));
  const report = latestThatFit(many);
  assert.ok(report.length > 1 && report.length < many.length);
  assert.equal(report.at(-1), many.at(-1));
  assert.ok(reportAddress(report).length < GITHUB_LIMIT);
});
