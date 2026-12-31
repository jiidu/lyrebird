import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readMidiHits } from '../../tools/learn/midi.js';

const text = characters => [...characters].map(character => character.charCodeAt(0));
/** A file with one track, 480 ticks to a beat. */
const midiFile = track =>
  new Uint8Array([...text('MThd'), 0, 0, 0, 6, 0, 0, 0, 1, 1, 224, ...text('MTrk'), 0, 0, 0, track.length, ...track]);

test('notes are read past the other messages of a MIDI file', () => {
  const tempo = [0, 0xff, 0x51, 3, 7, 161, 32];
  const program = [0, 0xc9, 0];
  const firstHit = [0, 0x99, 51, 127];
  // 480 ticks later in two bytes, without a status byte, and then a velocity of zero, which ends a note.
  const secondHit = [0x83, 0x60, 38, 64];
  const ending = [10, 38, 0];
  const hits = readMidiHits(midiFile([...tempo, ...program, ...firstHit, ...secondHit, ...ending]));
  assert.deepEqual(hits, [
    { beat: 0, note: 51, velocity: 1 },
    { beat: 1, note: 38, velocity: 64 / 127 }
  ]);
});

test('other files are refused', () => {
  assert.throws(() => readMidiHits(new Uint8Array(20)), /Not a MIDI file/);
});
