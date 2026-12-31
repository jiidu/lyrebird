import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createLearnedRhythm,
  drawBassRhythms,
  drawSwing,
  learnedVelocities,
  likelihoodOf
} from '../../src/compose/learned-beats.js';
import { createRandom } from '../../src/core/random.js';
import { ELECTRONIC_RHYTHMS } from '../../src/learned/electronic-rhythms.js';

const KICK_STEPS = [0, 4, 8, 12];
const SONGS = 400;
const BARS = 16;
const GENRES = Object.entries(ELECTRONIC_RHYTHMS);

test('the learned rhythms hit every 16th about as often as the recordings do', () => {
  for (const [genre, rhythms] of GENRES) {
    for (const band of ['low', 'mid', 'high']) {
      const counts = Array(16).fill(0);
      for (let seed = 0; seed < SONGS; seed++) {
        const nextBar = createLearnedRhythm(createRandom(seed), rhythms, band);
        for (let bar = 0; bar < BARS; bar++) {
          nextBar().forEach(step => counts[step]++);
        }
      }
      counts.forEach((count, step) => {
        const share = count / (SONGS * BARS);
        // Beats copied from the one before them, and rare ones that are left out of the table, move this a little.
        assert.ok(Math.abs(share - rhythms.hits[band][step]) < 0.15, `${genre} ${band} ${step}: ${share.toFixed(2)}`);
      });
    }
  }
});

test('a learned rhythm keeps coming back to its first bar', () => {
  for (const [genre, rhythms] of GENRES) {
    const nextBar = createLearnedRhythm(createRandom(genre), rhythms, 'high');
    const [home, ...later] = Array.from({ length: BARS * 4 }, () => nextBar());
    const beatsAtHome = later.flatMap(bar =>
      KICK_STEPS.map(start => {
        const beatOf = steps => steps.filter(step => step >= start && step < start + 4).join();
        return beatOf(bar) === beatOf(home);
      })
    );
    assert.ok(beatsAtHome.filter(Boolean).length > beatsAtHome.length / 2, genre);
  }
});

test('the learned bass leaves the drums their steps, and always has something to play', () => {
  for (const [genre, rhythms] of GENRES) {
    for (let seed = 0; seed < SONGS; seed++) {
      const patterns = drawBassRhythms(createRandom(seed), rhythms, { leaveOut: KICK_STEPS });
      assert.equal(patterns.length, 2);
      for (const bar of patterns.flatMap(pattern => pattern.split('  '))) {
        assert.equal(bar.length, 16);
        assert.ok(
          KICK_STEPS.every(step => bar[step] === '.'),
          `${genre}: ${bar}`
        );
        assert.ok(bar.replaceAll('.', '').length >= 3, `${genre}: ${bar}`);
      }
    }
    const [first] = drawBassRhythms(createRandom(1), rhythms, { leaveOut: KICK_STEPS, startsOnRoot: true });
    assert.notEqual(first[0], '.');
  }
});

test('most learned songs hardly swing, none swings more than a triplet, and accents fit in a velocity', () => {
  for (const [, rhythms] of GENRES) {
    const swings = Array.from({ length: SONGS }, (_, seed) => drawSwing(createRandom(seed), rhythms));
    assert.ok(swings.every(swing => swing >= 0 && swing <= 1));
    assert.ok(swings.filter(swing => swing < 0.4).length > SONGS / 2);
    assert.ok(learnedVelocities(rhythms, 'high').every(velocity => velocity > 0 && velocity <= 1));
  }
});

test('a kick on the downbeat is likelier than one that is late', () => {
  for (const [, rhythms] of GENRES) {
    const [onBeat, late] = ['X.........X.....', '.X.........X....'].map(kick => likelihoodOf(kick, rhythms, 'low'));
    assert.ok(onBeat > late);
  }
});
