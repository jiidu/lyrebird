import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createKey } from '../../src/core/theory.js';
import { generateSong } from '../../src/genres/index.js';

const BASSES = ['roundBass', 'deepBass'];
const LOOPS = ['keysLoop', 'pianoLoop', 'vibesLoop'];
const LAYERS = ['strings', 'choir', 'pad'];
const LEADS = ['keysLead', 'vibesLead', 'whineLead'];
/** The looseness of the players moves a note by less than this many beats. */
const LOOSENESS = 0.05;
const songs = [1, 2, 3, 6].flatMap(seed => [
  ...[0, 1, 2, 3].map(round => generateSong('hipHopV2', { seed, round, form: 'short' })),
  generateSong('hipHopV2', { seed })
]);

const sectionsOf = song =>
  song.markers.map(({ name, beat }, index) => ({
    name,
    start: beat,
    end: song.markers[index + 1]?.beat ?? song.lengthBeats
  }));
const eventsIn = (song, channels, { start, end }) =>
  song.events.filter(
    ({ channel, beat }) => channels.includes(channel) && beat >= start - LOOSENESS && beat < end - LOOSENESS
  );

test('hip hop is slow, and its songs swing as much or as little as drummers do', () => {
  assert.ok(songs.every(({ bpm, swing }) => bpm >= 80 && bpm <= 100 && swing >= 0 && swing <= 1));
  const swings = Array.from({ length: 40 }, (_, seed) => generateSong('hipHopV2', { seed, form: 'short' }).swing);
  assert.ok(swings.some(swing => swing < 0.1) && swings.some(swing => swing > 0.5));
});

test('the rounds of a song share their swing', () => {
  const swings = [0, 1, 2].map(round => generateSong('hipHopV2', { seed: 3, round, form: 'short' }).swing);
  assert.equal(new Set(swings).size, 1);
});

test('the drums play in every part but the breakdown', () => {
  for (const song of songs) {
    for (const section of sectionsOf(song)) {
      const isBreakdown = section.name === 'breakdown';
      for (const channel of ['kick', 'snare']) {
        assert.equal(eventsIn(song, [channel], section).length === 0, isBreakdown, `${channel} in ${section.name}`);
      }
    }
  }
});

test('the loop runs through the whole song, and only the chorus has the hook and the held layer', () => {
  for (const song of songs) {
    for (const section of sectionsOf(song)) {
      assert.ok(eventsIn(song, LOOPS, section).length > 0, section.name);
      for (const channels of [LAYERS, LEADS]) {
        assert.equal(eventsIn(song, channels, section).length > 0, section.name === 'chorus', section.name);
      }
    }
  }
});

test('the notes of the bass do not overlap', () => {
  for (const song of songs) {
    const notes = song.events.filter(({ channel }) => BASSES.includes(channel));
    notes.slice(1).forEach(({ beat }, index) => {
      assert.ok(notes[index].beat + notes[index].duration <= beat + LOOSENESS, `beat ${beat}`);
    });
  }
});

test('every pitched part plays notes of the key', () => {
  const { tonicPc, intervals } = createKey('F', 'minor');
  const keyNotes = new Set(intervals.map(interval => (tonicPc + interval) % 12));
  const pitched = [...BASSES, ...LOOPS, ...LAYERS, ...LEADS];
  for (let round = 0; round < 6; round++) {
    const { events } = generateSong('hipHopV2', { seed: 6, round, key: 'F', mode: 'minor', form: 'short' });
    const outside = events.find(({ channel, midi }) => pitched.includes(channel) && !keyNotes.has(midi % 12));
    assert.equal(outside, undefined, `round ${round}`);
  }
});

test('the riff of the chorus stays the same while the chords change, and ends its halves on a held note', () => {
  const RIFF_BEATS = 16;
  for (const song of songs) {
    for (const chorus of sectionsOf(song).filter(({ name }) => name === 'chorus')) {
      const notes = eventsIn(song, LEADS, chorus);
      const riffAt = start =>
        eventsIn({ events: notes }, LEADS, { start, end: start + RIFF_BEATS }).map(({ midi }) => midi);
      for (let start = chorus.start; start < chorus.end; start += RIFF_BEATS) {
        assert.deepEqual(riffAt(start), riffAt(chorus.start));
      }
      assert.ok(notes.every(({ midi }) => midi >= 52 && midi <= 73));
      assert.ok(notes.at(-1).duration >= 2);
    }
  }
});

test('every bar can be counted: a kick on 1, the snare on 2 and 4, and hats in eighths until a fill', () => {
  const PHRASE_BARS = 4;
  for (const song of songs) {
    for (const section of sectionsOf(song).filter(({ name }) => name !== 'breakdown')) {
      const isHitAt = (channels, beat) =>
        eventsIn(song, channels, section).some(event => Math.abs(event.beat - beat) < LOOSENESS);
      for (let start = section.start; start < section.end; start += 4) {
        const bar = (start - section.start) / 4;
        assert.ok(isHitAt(['kick'], start), `kick at ${start}`);
        if ((bar + 1) % PHRASE_BARS === 0) {
          continue;
        }
        assert.ok(isHitAt(['snare'], start + 1) && isHitAt(['snare'], start + 3), `snare after ${start}`);
        for (let eighth = 0; eighth < 8; eighth++) {
          assert.ok(isHitAt(['closedHat', 'openHat'], start + eighth / 2), `hat at ${start + eighth / 2}`);
        }
      }
    }
  }
});
