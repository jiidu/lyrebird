import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateSong } from '../../src/genres/index.js';
import { JAZZ_SOLOS } from '../../src/learned/jazz-solos.js';

const HORNS = ['trumpetSolo', 'saxSolo'];
const SOLOISTS = ['vibesSolo', 'pianoSolo', 'guitarSolo', ...HORNS];
const COMPING = ['pianoComp', 'guitarComp', 'keysComp'];
/** The looseness of the players moves a note by less than this many beats. */
const LOOSENESS = 0.02;
/** The last string of a strummed guitar chord comes this much later. */
const STRUM = 0.06;
const songs = [1, 2, 3, 6].flatMap(seed => [
  ...[0, 1, 2, 3].map(round => generateSong('jazz', { seed, round, form: 'short' })),
  generateSong('jazz', { seed })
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

const soloSectionsOf = song => sectionsOf(song).filter(({ name }) => name === 'solo');
const isInSolo = (song, { channel, beat }) =>
  SOLOISTS.includes(channel) &&
  soloSectionsOf(song).some(({ start, end }) => beat >= start - LOOSENESS && beat < end - LOOSENESS);

test('every note falls on a beat or on its swung second eighth, and a soloist lags behind the beat as real ones do', () => {
  const { beat: late, middle, offbeat } = JAZZ_SOLOS.touch;
  for (const song of songs) {
    for (const event of song.events) {
      const { beat, channel } = event;
      const places = isInSolo(song, event) ? [late, middle, offbeat] : [0, 2 / 3, 1];
      const nearest = Math.min(...places.map(place => Math.abs((beat % 1) - place)));
      assert.ok(nearest < LOOSENESS + (channel === 'guitarComp' ? STRUM : 0), `${channel} at ${beat}`);
    }
  }
});

test('the bass walks in quarter notes, and in half notes while the drums rest in the breakdown', () => {
  for (const song of songs) {
    for (const section of sectionsOf(song)) {
      const isBreakdown = section.name === 'breakdown';
      const beats = section.end - section.start;
      assert.equal(eventsIn(song, ['bass'], section).length, isBreakdown ? beats / 2 : beats);
      assert.equal(eventsIn(song, ['ride', 'kick', 'snare', 'brushes'], section).length === 0, isBreakdown);
    }
  }
});

test('the bass stays on the strings of a double bass and never leaps more than an octave', () => {
  for (const song of songs) {
    const notes = song.events.filter(({ channel }) => channel === 'bass').map(({ midi }) => midi);
    assert.ok(notes.every(midi => midi >= 27 && midi <= 48));
    notes.slice(1).forEach((midi, index) => assert.ok(Math.abs(midi - notes[index]) <= 12));
  }
});

test('one or two soloists take turns, one note at a time, and somebody else plays the chords', () => {
  for (const song of songs) {
    const heard = channels => channels.filter(name => song.events.some(({ channel }) => channel === name));
    const [soloists, comping] = [heard(SOLOISTS), heard(COMPING)];
    assert.ok(soloists.length === 1 || soloists.length === 2);
    assert.equal(comping.length, 1);
    assert.ok(!soloists.includes(comping[0].replace('Comp', 'Solo')));
    const line = song.events.filter(({ channel }) => soloists.includes(channel));
    assert.ok(line.every(({ midi }) => midi >= 55 && midi <= 74));
    for (const section of sectionsOf(song)) {
      const notes = eventsIn(song, soloists, section);
      assert.equal(new Set(notes.map(({ channel }) => channel)).size, 1, section.name);
      notes.slice(1).forEach(({ beat, midi }, index) => {
        assert.ok(notes[index].beat + notes[index].duration <= beat + 2 * LOOSENESS, `overlap at ${beat}`);
        // The theme may start again at another height, but a solo is one line.
        assert.ok(section.name !== 'solo' || Math.abs(midi - notes[index].midi) <= 10, `leap at ${beat}`);
      });
    }
  }
});

test('most songs have a trumpet or a saxophone, and both are heard', () => {
  const seeds = Array.from({ length: 40 }, (_, seed) => seed);
  const heard = seeds.map(seed => {
    const { events } = generateSong('jazz', { seed, form: 'short' });
    return HORNS.filter(horn => events.some(({ channel }) => channel === horn));
  });
  assert.ok(heard.filter(horns => horns.length > 0).length > seeds.length / 2);
  HORNS.forEach(horn =>
    assert.ok(
      heard.some(horns => horns.includes(horn)),
      horn
    )
  );
});

test('a solo flows, but it is calmer than a real one and breathes', () => {
  const REAL_NOTES_PER_BAR = 6;
  const PHRASE_GAP_BEATS = 1.2;
  let [noteCount, bars] = [0, 0];
  for (const song of songs) {
    for (const section of soloSectionsOf(song)) {
      const notes = eventsIn(song, SOLOISTS, section);
      const sectionBars = (section.end - section.start) / 4;
      noteCount += notes.length;
      bars += sectionBars;
      const gaps = notes.slice(1).filter(({ beat }, index) => beat - notes[index].beat > PHRASE_GAP_BEATS);
      assert.ok(gaps.length >= sectionBars / 4, `${gaps.length} rests in ${sectionBars} bars`);
    }
  }
  assert.ok(noteCount / bars > 3 && noteCount / bars < REAL_NOTES_PER_BAR - 1, `${noteCount / bars} notes a bar`);
});
