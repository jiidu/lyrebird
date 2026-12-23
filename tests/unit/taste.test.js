import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALGORITHMS } from '../../demo/algorithms.js';
import { distanceBetween, suitability, traitsOf, withSeedToTaste } from '../../demo/taste.js';
import { generateSong } from '../../src/index.js';

const compose = ({ genre, options }) => generateSong(genre, options);
/** Draws that always lead to a familiar song, and to a different one. */
const familiar = () => 0.9;
const different = () => 0;
const average = values => values.reduce((sum, value) => sum + value, 0) / values.length;

test('a song is no distance from itself and some distance from another', () => {
  const [one, other] = [6, 7].map(seed => traitsOf(generateSong('techno', { seed, form: 'short' })));
  assert.equal(distanceBetween(one, one), 0);
  assert.ok(distanceBetween(one, other) > 0);
  assert.equal(distanceBetween(one, other), distanceBetween(other, one));
});

for (const algorithm of ALGORITHMS) {
  test(`${algorithm.name}: familiar songs are close to a liked one, and different ones far from it`, () => {
    const liked = traitsOf(compose(algorithm));
    const taste = { good: [liked], bad: [], recent: [] };
    const averageDistance = draw =>
      average(
        Array.from({ length: 12 }, () =>
          distanceBetween(traitsOf(compose(withSeedToTaste(algorithm, taste, compose, draw))), liked)
        )
      );
    assert.ok(averageDistance(familiar) * 1.15 < averageDistance(different));
  });

  test(`${algorithm.name}: after one liked song, new songs do not all sound alike`, () => {
    const taste = { good: [traitsOf(compose(algorithm))], bad: [], recent: [] };
    const partsOf = song => [...new Set(song.events.map(event => event.channel))].sort().join();
    const heard = new Set();
    for (let count = 0; count < 16; count++) {
      const song = compose(withSeedToTaste(algorithm, taste, compose));
      taste.recent = [...taste.recent, traitsOf(song)].slice(-5);
      heard.add(partsOf(song));
    }
    assert.ok(heard.size >= 4, `${heard.size} different sets of parts`);
  });
}

test('without ratings nothing is composed for comparison', () => {
  const refuse = () => assert.fail('composed a candidate');
  const { options } = withSeedToTaste(ALGORITHMS[0], { good: [], bad: [], recent: [] }, refuse, familiar);
  assert.ok(Number.isInteger(options.seed));
});

test('a song suits a taste better the closer it is to good songs and the further from bad ones', () => {
  const [good, bad] = [6, 7].map(seed => traitsOf(generateSong('techno', { seed, form: 'short' })));
  const taste = { good: [good], bad: [bad] };
  assert.ok(suitability(good, taste) > suitability(bad, taste));
  assert.ok(suitability(good, { good: [], bad: [bad] }) > suitability(bad, { good: [], bad: [bad] }));
});
