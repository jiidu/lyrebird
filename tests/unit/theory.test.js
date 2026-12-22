import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  noteToMidi,
  midiToNoteName,
  midiToFrequency,
  createKey,
  parseRoman,
  scaleIndexToMidi,
  midiToScaleIndex,
  voiceChord,
  relativeKey
} from '../../src/core/theory.js';
import { rootless } from '../../src/compose/harmony.js';

test('note names convert to MIDI and back', () => {
  assert.equal(noteToMidi('C4'), 60);
  assert.equal(noteToMidi('A4'), 69);
  assert.equal(noteToMidi('F#3'), 54);
  assert.equal(noteToMidi('Bb2'), 46);
  assert.equal(midiToNoteName(61), 'C#4');
  assert.throws(() => noteToMidi('H4'));
});

test('A4 is 440 Hz and an octave doubles the frequency', () => {
  assert.equal(midiToFrequency(69), 440);
  assert.ok(Math.abs(midiToFrequency(81) - 880) < 1e-9);
});

test('scale indices walk the key and wrap octaves', () => {
  const aMinor = createKey('A', 'minor');
  assert.deepEqual(
    [0, 1, 2, 7, -1].map(index => scaleIndexToMidi(aMinor, index)),
    [69, 71, 72, 81, 67]
  );
  for (let midi = 40; midi < 90; midi++) {
    const index = midiToScaleIndex(aMinor, midi);
    assert.ok(scaleIndexToMidi(aMinor, index) <= midi);
    assert.ok(scaleIndexToMidi(aMinor, index + 1) > midi);
  }
});

test('Roman numerals use the key scale, case for quality and suffixes for extensions', () => {
  const cMajor = createKey('C', 'major');
  assert.deepEqual(parseRoman('ii7', cMajor).pitchClasses, [2, 5, 9, 0]);
  assert.deepEqual(parseRoman('V7', cMajor).pitchClasses, [7, 11, 2, 5]);
  assert.deepEqual(parseRoman('Imaj7', cMajor).pitchClasses, [0, 4, 7, 11]);
  const aMinor = createKey('A', 'minor');
  // Uppercase V in a minor key: the major dominant with the raised leading tone (G#).
  assert.deepEqual(parseRoman('V', aMinor).pitchClasses, [4, 8, 11]);
  assert.deepEqual(parseRoman('VII', aMinor).pitchClasses, [7, 11, 2]);
  assert.deepEqual(parseRoman('iio', aMinor).pitchClasses, [11, 2, 5]);
  assert.throws(() => parseRoman('VIII', aMinor));
});

test('jazz extensions: elevenths, thirteenths and rootless voicings', () => {
  const cMajor = createKey('C', 'major');
  assert.deepEqual(parseRoman('ii11', cMajor).pitchClasses, [2, 5, 9, 0, 4, 7]);
  assert.deepEqual(parseRoman('V13', cMajor).pitchClasses, [7, 11, 2, 5, 9, 4]);
  // A rootless V13 keeps the third, seventh, ninth and thirteenth: B, F, A, E.
  assert.deepEqual(rootless(parseRoman('V13', cMajor)).intervals, [4, 10, 14, 21]);
  assert.deepEqual(rootless(parseRoman('I', cMajor)).intervals, [0, 4, 7], 'triads stay whole');
});

test('relative keys share their notes', () => {
  const relative = relativeKey(createKey('C', 'major'));
  assert.equal(relative.tonicPc, 9);
  assert.equal(relative.mode, 'minor');
});

test('chord voicings stay in range, contain only chord tones and move smoothly', () => {
  const key = createKey('F', 'minor');
  const range = { low: 52, high: 72, voices: 4 };
  let previous = null;
  for (const symbol of ['i', 'VI', 'III', 'VII', 'iv9', 'Iadd9', 'V7']) {
    const chord = parseRoman(symbol, key);
    const voicing = voiceChord(chord, { ...range, previous });
    assert.ok(
      voicing.every(midi => midi >= range.low && midi <= range.high),
      `${symbol} ${voicing}`
    );
    assert.ok(
      voicing.every(midi => chord.pitchClasses.includes(midi % 12)),
      `${symbol} ${voicing}`
    );
    if (previous && previous.length === voicing.length) {
      const movement = voicing.reduce((sum, midi, index) => sum + Math.abs(midi - previous[index]), 0);
      assert.ok(movement <= 16, `${symbol} moved ${movement} semitones`);
    }
    previous = voicing;
  }
});
