import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateSong } from '../../src/genres/index.js';
import { addEnvelopeMoves } from '../../src/compose/envelope-moves.js';
import { createRandom } from '../../src/core/random.js';
import { SongBuilder } from '../../src/music/song-builder.js';
import { validateSong } from '../../src/music/session.js';
import { effectMoves, formatEffectValue } from '../../demo/effects.js';

const TOTAL_BARS = 32;
const ATTACK = [0.004, 0.04];
const RELEASE = [0.1, 0.8];

function songWithMoves(seed) {
  const builder = new SongBuilder({ bpm: 120 });
  builder.channel('arp', { instrument: 'arpSynth' }).channel('bass', { instrument: 'rollingBass' });
  for (let beat = 0; beat < TOTAL_BARS * 4; beat += 0.5) {
    builder.note('arp', beat, 60, 0.25).note('bass', beat, 36, 0.25);
  }
  addEnvelopeMoves(builder, {
    moves: { arp: { attack: ATTACK, release: RELEASE } },
    totalBars: TOTAL_BARS,
    random: createRandom(seed)
  });
  return builder.build({ lengthBeats: TOTAL_BARS * 4 });
}

test('the attack and release of a layer move within their ranges, and rest in between', () => {
  const arp = songWithMoves(1).events.filter(({ channel }) => channel === 'arp');
  for (const [knob, [shortest, longest]] of Object.entries({ attack: ATTACK, release: RELEASE })) {
    const times = arp.map(note => note[knob]).filter(time => time !== undefined);
    assert.ok(times.every(time => time > shortest && time <= longest));
    assert.ok(new Set(times).size > 5, `${knob} keeps moving`);
    assert.ok(times.length < arp.length, `${knob} leaves the instrument alone at times`);
  }
});

test('envelope moves only touch the layers they are given', () => {
  const bass = songWithMoves(1).events.filter(({ channel }) => channel === 'bass');
  assert.ok(bass.every(note => note.attack === undefined && note.release === undefined));
});

test('trance, psychedelic trance and rally house move their envelopes in every round', () => {
  for (const genre of ['trance', 'psytrance', 'rallyHouse']) {
    for (const round of [0, 1, 2]) {
      const { events } = generateSong(genre, { seed: 6, form: 'short', round });
      assert.ok(
        events.some(({ release }) => release !== undefined),
        `${genre} round ${round}`
      );
    }
  }
});

test('an attack or release that is not a time is refused', () => {
  for (const [field, value] of [
    ['attack', -0.1],
    ['release', NaN],
    ['release', '1']
  ]) {
    const builder = new SongBuilder({ bpm: 120 }).channel('arp', { instrument: 'arpSynth' });
    builder.note('arp', 0, 60, 1, 0.8, { [field]: value });
    assert.throws(() => validateSong(builder.build({ lengthBeats: 4 })), new RegExp(field));
  }
});

test('the demo page shows the times of the notes in milliseconds', () => {
  const builder = new SongBuilder({ bpm: 120 }).channel('arp', { instrument: 'arpSynth' });
  builder.note('arp', 0, 60, 1, 0.8, { attack: 0.03, release: 0.5, glide: 0.06 });
  const moves = effectMoves(builder.build({ lengthBeats: 4 }), 'arp');
  const texts = moves.map(({ effect, level }) => `${effect} ${formatEffectValue(effect, level)}`);
  assert.deepEqual(texts.sort(), ['attack 30 ms', 'glide 60 ms', 'release 500 ms']);
});
