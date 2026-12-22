import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatSongCode, parseSongCode } from '../../demo/song-code.js';
import { generateSong } from '../../src/index.js';

const compose = ({ algorithm, round }) => generateSong(algorithm.genre, { ...algorithm.options, round });

test('a song code brings back the same round', () => {
  const code = formatSongCode({ name: 'lyre-1', seed: 42, round: 2 });
  assert.equal(code, 'lyre-1.42.3');
  const parsed = parseSongCode(` ${code.toUpperCase()} `);
  assert.equal(parsed.algorithm.options.seed, 42);
  assert.equal(parsed.round, 2);
  assert.deepEqual(compose(parsed), generateSong('techno', { seed: 42, form: 'short', round: 2 }));
  assert.notDeepEqual(compose(parsed).events, compose(parseSongCode('lyre-1.43.3')).events);
});

test('texts that are not song codes are refused', () => {
  for (const text of ['', 'lyre-1', 'lyre-1.6', 'lyre-99.6.1', 'lyre-1.6.0', 'lyre-1.-6.1', 'lyre-1.9999999999.1']) {
    assert.equal(parseSongCode(text), null, text);
  }
});
