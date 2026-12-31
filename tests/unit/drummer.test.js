import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addBreakbeat, BREAKBEATS } from '../../src/compose/breakbeats.js';
import { createDrummer, hitsOfGroove } from '../../src/compose/drummer.js';
import { createRandom } from '../../src/core/random.js';
import { HIP_HOP_DRUMS } from '../../src/learned/hip-hop-drums.js';
import { SongBuilder } from '../../src/music/song-builder.js';

const STEPS = 16;
const SEEDS = Array.from({ length: 60 }, (_, seed) => seed);
const drummerOf = seed => createDrummer(createRandom(seed), HIP_HOP_DRUMS);
const barsOf = (drummer, count) => Array.from({ length: count }, (_, bar) => drummer.barAt(bar));
const countHits = steps => steps.filter(Boolean).length;
const differences = (one, other) => one.filter((hit, step) => Boolean(hit) !== Boolean(other[step])).length;

test('the same seed always plays the same drums', () => {
  assert.deepEqual(barsOf(drummerOf(5), 8), barsOf(drummerOf(5), 8));
});

test('every bar of a groove has kicks and a snare', () => {
  for (const seed of SEEDS) {
    for (const bar of drummerOf(seed).groove) {
      assert.ok(countHits(bar.kick) >= 2 && countHits(bar.snare) >= 1, `seed ${seed}`);
    }
  }
});

test('a bar is closer to its own groove than to that of another drummer, but seldom quite the same', () => {
  let [own, others, same] = [0, 0, 0];
  for (const seed of SEEDS) {
    const drummer = drummerOf(seed);
    const other = drummerOf(seed + 1);
    for (const [index, bar] of barsOf(drummer, 8).entries()) {
      const change = differences(bar.kick, drummer.groove[index % 2].kick);
      own += change;
      same += change === 0 ? 1 : 0;
      others += differences(bar.kick, other.groove[index % 2].kick);
    }
  }
  assert.ok(own < others / 2, `${own} and ${others}`);
  assert.ok(same < (SEEDS.length * 8) / 2);
});

test('the snare never plays two hits at once, nor do the hats, and every hit can be heard', () => {
  for (const seed of SEEDS) {
    for (const bar of barsOf(drummerOf(seed), 8)) {
      for (let step = 0; step < STEPS; step++) {
        assert.ok(!(bar.snare[step] && bar.ghost[step]) && !(bar.hat[step] && bar.openHat[step]));
      }
      const played = Object.values(bar).flat().filter(Boolean);
      assert.ok(played.every(velocity => velocity >= 0.1 && velocity <= 1));
    }
  }
});

test('the hits of a groove last until the next one and fill its two bars', () => {
  const drummer = drummerOf(2);
  const hits = hitsOfGroove(drummer, 'kick', HIP_HOP_DRUMS);
  assert.equal(hits.length, countHits(drummer.groove[0].kick) + countHits(drummer.groove[1].kick));
  hits.slice(1).forEach(({ offset }, index) => assert.equal(hits[index].offset + hits[index].beats, offset));
  assert.equal(hits.at(-1).offset + hits.at(-1).beats, 8);
});

test('a break stays recognisable while its bars change', () => {
  const builder = new SongBuilder({ title: 'Break', bpm: 170, seed: 1 });
  const channels = { kick: 'breakKick', snare: 'breakSnare', hat: 'breakHat' };
  Object.values(channels).forEach(name => builder.channel(name, { instrument: name }));
  const bars = 32;
  addBreakbeat(builder, BREAKBEATS.amen, channels, 0, bars, { fillEvery: 0, isPlayedByHand: true, pitch: 3 });
  const { events } = builder.build({ lengthBeats: bars * 4 });
  assert.ok(events.every(({ channel, pitch }) => pitch === (channel === 'breakKick' ? undefined : 3)));
  const barOf = (channel, bar) =>
    events.filter(event => event.channel === channel && Math.floor(event.beat / 4) === bar).map(({ beat }) => beat % 4);
  const backbeats = Array.from({ length: bars }, (_, bar) => barOf('breakSnare', bar).includes(1));
  assert.ok(countHits(backbeats) > bars * 0.8);
  const kicks = Array.from({ length: bars / 2 }, (_, pair) => barOf('breakKick', pair * 2).join());
  assert.ok(new Set(kicks).size > 1 && new Set(kicks).size < kicks.length);
});
