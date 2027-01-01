import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateSong } from '../../src/genres/index.js';

/** In the form acid (8 bars), ambient (8) and peak (16): the seed starts from another form and comes to it in this round. */
const AMBIENT_IN_THE_MIDDLE = { seed: 6, form: 'short', round: 2 };
const isKick = event => ['kick', 'punchKick', 'deepKick'].includes(event.channel);

test('the techno kick keeps the beat, sometimes hits twice and fills every eighth bar', () => {
  const song = generateSong('technoV2', AMBIENT_IN_THE_MIDDLE);
  const peak = song.markers.find(marker => marker.name === 'peak').beat;
  const hitsInBar = (channel, bar) =>
    song.events
      .filter(
        event =>
          (channel === 'kick' ? isKick(event) : event.channel === channel) &&
          Math.floor((event.beat - peak) / 4) === bar
      )
      .map(event => event.beat - peak - bar * 4);
  const steady = [0, 1, 2, 3];
  assert.deepEqual(hitsInBar('kick', 0), steady);
  for (const bar of [3, 11]) {
    const kicks = hitsInBar('kick', bar);
    assert.ok(steady.every(beat => kicks.includes(beat)));
    assert.equal(kicks.length, steady.length + 1, `bar ${bar} has one extra kick`);
  }
  // Outside the fills the kick and the open hat never hit together.
  for (const bar of [0, 1, 2, 3, 8, 9, 10, 11]) {
    const hats = hitsInBar('openHat', bar);
    assert.ok(!hitsInBar('kick', bar).some(beat => hats.includes(beat)), `kick and hat collide in bar ${bar}`);
  }
  for (const bar of [7, 15]) {
    assert.notDeepEqual(hitsInBar('kick', bar), steady);
    assert.ok(hitsInBar('tom', bar).length > hitsInBar('tom', bar - 1).length, 'toms join the fill');
  }
});

test('the open hat of techno plays halfway between the kicks, and the closed one leaves that place to it', () => {
  const { events } = generateSong('technoV2', AMBIENT_IN_THE_MIDDLE);
  const placesOf = channel => events.filter(event => event.channel === channel).map(event => event.beat % 1);
  assert.ok(placesOf('openHat').length > 0 && placesOf('openHat').every(place => place === 0.5));
  assert.ok(placesOf('closedHat').length > 0 && !placesOf('closedHat').includes(0.5));
});

test('the hats of techno, rally house and drum and bass are the learned ones and differ from song to song', () => {
  for (const genre of ['technoV2', 'rallyHouseV2', 'drumAndBassV2']) {
    const hatsOf = seed =>
      generateSong(genre, { seed, form: 'short' })
        .events.filter(({ channel }) => ['closedHat', 'openHat'].includes(channel))
        .map(({ beat }) => beat)
        .join();
    assert.equal(new Set([1, 2, 3, 4, 5].map(hatsOf)).size, 5, genre);
  }
});

test('the arpeggio of techno answers the stabs at the end of every eight bars, always in the same rhythm', () => {
  const ANSWER_BARS = [6, 7];
  const song = generateSong('technoV2', AMBIENT_IN_THE_MIDDLE);
  const peak = song.markers.find(({ name }) => name === 'peak').beat;
  const answers = {};
  for (const { beat, channel, arpRate } of song.events) {
    if (['stab', 'keysStab'].includes(channel) && arpRate && beat >= peak) {
      const phrase = Math.floor((beat - peak) / 32);
      const place = (beat - peak) % 32;
      assert.ok(ANSWER_BARS.includes(Math.floor(place / 4)), `bar ${place / 4}`);
      (answers[phrase] ??= []).push(place.toFixed(2));
    }
  }
  const rhythms = Object.values(answers).map(places => places.join());
  assert.ok(rhythms.length > 0);
  assert.equal(new Set(rhythms).size, 1);
});
