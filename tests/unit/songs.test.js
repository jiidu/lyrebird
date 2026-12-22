import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GENRES, generateSong } from '../../src/genres/index.js';
import { validateSong } from '../../src/music/session.js';
import { resolvePreset } from '../../src/instruments/index.js';
import { INSERT_TYPES } from '../../src/effects/inserts.js';
import { REVERB_PRESETS } from '../../src/effects/reverb.js';

const SEEDS = [1, 2, 3, 17, 'game'];
const AUTOMATABLE = ['cutoff', 'highpass', 'volume', 'pan', 'reverb', 'delay'];

for (const genre of Object.keys(GENRES)) {
  test(`${genre}: songs are valid, sorted and use known instruments and effects`, () => {
    for (const seed of SEEDS) {
      const song = generateSong(genre, { seed });
      validateSong(song);
      assert.ok(song.events.length > 100, `${seed}: only ${song.events.length} events`);
      for (let index = 1; index < song.events.length; index++) {
        assert.ok(song.events[index].beat >= song.events[index - 1].beat, 'events are sorted');
      }
      for (const event of song.events) {
        assert.ok(event.beat >= 0 && event.beat < song.lengthBeats);
        assert.ok(event.duration > 0, `${event.channel} has a note without length`);
        assert.ok(event.velocity > 0 && event.velocity <= 1, `${event.channel} velocity ${event.velocity}`);
        assert.ok(
          Number.isInteger(event.midi) && event.midi >= 12 && event.midi <= 108,
          `${event.channel} midi ${event.midi}`
        );
      }
      for (const item of song.automation) {
        assert.ok(AUTOMATABLE.includes(item.param), `unknown automation ${item.param}`);
      }
      for (const config of Object.values(song.channels)) {
        resolvePreset(config.instrument);
        for (const insert of config.inserts ?? []) {
          assert.ok(INSERT_TYPES.includes(insert.type));
        }
      }
      assert.ok(REVERB_PRESETS[song.reverb], `unknown reverb ${song.reverb}`);
    }
  });

  test(`${genre}: the same seed composes the same song, another seed a different one`, () => {
    const first = JSON.stringify(generateSong(genre, { seed: 5 }));
    assert.equal(first, JSON.stringify(generateSong(genre, { seed: 5 })));
    assert.notEqual(first, JSON.stringify(generateSong(genre, { seed: 6 })));
  });
}

test('dance genres last several minutes and loop after the intro', () => {
  for (const genre of ['trance', 'techno', 'house']) {
    const song = generateSong(genre, { seed: 1 });
    const minutes = (song.lengthBeats * 60) / song.bpm / 60;
    assert.ok(minutes > 3.5, `${genre} is ${minutes.toFixed(1)} minutes`);
    assert.ok(song.loopStartBeat > 0);
  }
});

test('racing genres carry console era colouring that options can change or remove', () => {
  assert.equal(generateSong('rallyHouse', { seed: 1 }).era, 'ps1');
  assert.equal(generateSong('granTurismo', { seed: 1 }).era, 'ps2');
  assert.equal(generateSong('liquidDnb', { seed: 1, era: null }).era, null);
  assert.equal(generateSong('trance', { seed: 1, era: 'ps1' }).era, 'ps1');
});

test('the showroom fusion piece modulates up a whole step for its last theme', () => {
  const song = generateSong('granTurismo', { seed: 4 });
  const theme3 = song.markers.find(marker => marker.name === 'theme3');
  const theme = song.markers.find(marker => marker.name === 'theme');
  const bassAt = beat => song.events.find(event => event.channel === 'bass' && Math.abs(event.beat - beat) < 0.05).midi;
  assert.equal((bassAt(theme3.beat) - bassAt(theme.beat) + 12) % 12, 2);
});

test('classical pieces honour the ensemble and meter options', () => {
  const waltz = generateSong('classical', { seed: 1, ensemble: 'piano', waltz: true });
  assert.equal(waltz.beatsPerBar, 3);
  const quartet = generateSong('classical', { seed: 1, ensemble: 'strings' });
  assert.ok(quartet.channels.pizzicato);
  assert.throws(() => generateSong('classical', { ensemble: 'kazoo' }));
  assert.throws(() => generateSong('polka'));
});
