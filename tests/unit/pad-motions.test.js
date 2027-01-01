import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAD_MOTIONS, holdPads } from '../../src/compose/pad-motions.js';
import { generateSong } from '../../src/genres/index.js';

const CHORD = { beat: 32, duration: 16, notes: [57, 53, 60, 64] };
const pitchClassesOf = notes => [...new Set(notes.map(midi => midi % 12))].sort();

test('every motion plays the whole chord, within its time, and no note over itself', () => {
  for (const play of [...PAD_MOTIONS, holdPads]) {
    const played = play(CHORD);
    assert.deepEqual(pitchClassesOf(played.map(({ midi }) => midi)), pitchClassesOf(CHORD.notes), play.name);
    assert.equal(Math.min(...played.map(({ beat }) => beat)), CHORD.beat);
    for (const note of played) {
      assert.ok(note.duration > 0 && note.beat + note.duration <= CHORD.beat + CHORD.duration, play.name);
      const later = played.filter(({ midi, beat }) => midi === note.midi && beat > note.beat);
      assert.ok(
        later.every(({ beat }) => beat >= note.beat + note.duration),
        play.name
      );
    }
  }
});

test('the breakdowns of trance and psychedelic trance move, and differ from song to song', () => {
  const seeds = Array.from({ length: 24 }, (_, seed) => seed);
  for (const genre of ['trance', 'tranceV2', 'psytrance', 'psytranceV2']) {
    const motions = seeds.map(seed => {
      const song = generateSong(genre, { seed, form: 'short' });
      const start = song.markers.find(({ name }) => name === 'breakdown').beat;
      const beats = song.events
        .filter(({ channel, beat }) => channel === 'pad' && beat >= start && beat < start + 16)
        .map(({ beat }) => Math.round(beat - start));
      assert.ok(Math.max(...beats) > 0, `${genre}: a chord that is only held`);
      return beats.join();
    });
    assert.equal(new Set(motions).size, PAD_MOTIONS.length, genre);
  }
});
