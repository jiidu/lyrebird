import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALGORITHMS } from '../../demo/algorithms.js';
import { distanceBetween, suitability, traitsOf, withSeedToTaste } from '../../demo/taste.js';
import { generateSong } from '../../src/index.js';

const compose = ({ genre, options }) => generateSong(genre, options);
const never = () => 1;
const always = () => 0;
const average = values => values.reduce((sum, value) => sum + value, 0) / values.length;

test('a song is no distance from itself and some distance from another', () => {
  const [one, other] = [6, 7].map(seed => traitsOf(generateSong('techno', { seed, form: 'short' })));
  assert.equal(distanceBetween(one, one), 0);
  assert.ok(distanceBetween(one, other) > 0);
  assert.equal(distanceBetween(one, other), distanceBetween(other, one));
});

for (const algorithm of ALGORITHMS) {
  test(`${algorithm.name}: new songs are closer to a liked one than songs drawn freely`, () => {
    const liked = traitsOf(compose(algorithm));
    const taste = { good: [liked], bad: [] };
    const distances = random =>
      Array.from({ length: 12 }, () => {
        const song = compose(withSeedToTaste(algorithm, taste, compose, random));
        return distanceBetween(traitsOf(song), liked);
      });
    assert.ok(average(distances(never)) < average(distances(always)));
  });
}

test('without ratings nothing is composed for comparison', () => {
  const refuse = () => assert.fail('composed a candidate');
  const { options } = withSeedToTaste(ALGORITHMS[0], { good: [], bad: [] }, refuse, never);
  assert.ok(Number.isInteger(options.seed));
});

test('a song suits a taste better the closer it is to good songs and the further from bad ones', () => {
  const [good, bad] = [6, 7].map(seed => traitsOf(generateSong('techno', { seed, form: 'short' })));
  const taste = { good: [good], bad: [bad] };
  assert.ok(suitability(good, taste) > suitability(bad, taste));
  assert.ok(suitability(good, { good: [], bad: [bad] }) > suitability(bad, { good: [], bad: [bad] }));
});
