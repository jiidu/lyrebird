import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateSong } from '../../src/genres/index.js';

const HORNS = ['trumpetSolo', 'saxSolo'];
const SOLOISTS = ['vibesSolo', 'pianoSolo', 'guitarSolo', ...HORNS];
const COMPING = ['pianoComp', 'guitarComp', 'keysComp'];
/** The looseness of the players moves a note by less than this many beats. */
const LOOSENESS = 0.02;
/** The last string of a strummed guitar chord comes this much later. */
const STRUM = 0.06;
/** The parts that play with the timing of real drummers, which strays from the grid by up to this many beats. */
const DRUMMED = ['ride', 'hatFoot', 'snare', 'kick'];
const DRUMMERS_LOOSENESS = 0.15;
const songs = [1, 2, 3, 6].flatMap(seed => [
  ...[0, 1, 2, 3].map(round => generateSong('jazzV2', { seed, round, form: 'short' })),
  generateSong('jazzV2', { seed })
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

test('every note falls on a beat or on its swung second eighth, but the solos also have runs', () => {
  /** Triplets, sixteenths and sextuplets. */
  const soloPlaces = [3, 4, 6].flatMap(parts => Array.from({ length: parts + 1 }, (_, part) => part / parts));
  for (const song of songs) {
    for (const event of song.events.filter(({ channel }) => !DRUMMED.includes(channel))) {
      const { beat, channel } = event;
      const places = isInSolo(song, event) ? soloPlaces : [0, 2 / 3, 1];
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
      const middle = { start: section.start + DRUMMERS_LOOSENESS, end: section.end - DRUMMERS_LOOSENESS };
      assert.equal(eventsIn(song, [...DRUMMED, 'brushes'], middle).length === 0, isBreakdown);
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

test('the drums are as busy as those of the drummers who taught them, and no hit is before the start', () => {
  // Hits per bar in the recordings, as printed by tools/learn/jazz-drums.js.
  const recorded = { ride: 5.4, hatFoot: 2.1, snare: 1.8, kick: 0.9 };
  const heads = songs.flatMap(song =>
    sectionsOf(song)
      .filter(({ name }) => name !== 'breakdown')
      .map(section => ({ song, section }))
  );
  const bars = heads.reduce((sum, { section }) => sum + (section.end - section.start) / 4, 0);
  for (const [part, hitsPerBar] of Object.entries(recorded)) {
    const hits = heads.reduce((sum, { song, section }) => sum + eventsIn(song, [part], section).length, 0);
    assert.ok(Math.abs(hits / bars - hitsPerBar) < 0.3 * hitsPerBar, `${part}: ${hits / bars}`);
  }
  assert.ok(songs.every(({ events }) => events.every(({ beat }) => beat >= -LOOSENESS)));
});

test('one or two soloists take turns, one note at a time, and somebody else plays the chords', () => {
  for (const song of songs) {
    const heard = channels => channels.filter(name => song.events.some(({ channel }) => channel === name));
    const [soloists, comping] = [heard(SOLOISTS), heard(COMPING)];
    assert.ok(soloists.length === 1 || soloists.length === 2);
    assert.equal(comping.length, 1);
    assert.ok(!soloists.includes(comping[0].replace('Comp', 'Solo')));
    const line = song.events.filter(({ channel }) => soloists.includes(channel));
    assert.ok(line.every(event => event.midi >= 55 && event.midi <= (isInSolo(song, event) ? 77 : 74)));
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
    const { events } = generateSong('jazzV2', { seed, form: 'short' });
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

test('a solo is about as busy as a real one: it has runs and rests, and no notes that nobody could play', () => {
  /** Real soloists play 6 notes a bar at 110–210 bpm and 7 at the tempos of the genre. */
  const REAL_NOTES_PER_BAR = { fewest: 5, most: 7.5 };
  const FASTEST_NOTE_SECONDS = 0.06;
  const REST_BEATS = 1.2;
  const RUN_BEATS = 0.3;
  let [noteCount, bars, rests, runs] = [0, 0, 0, 0];
  for (const song of songs) {
    for (const section of soloSectionsOf(song)) {
      const notes = eventsIn(song, SOLOISTS, section);
      const gaps = notes.slice(1).map(({ beat }, index) => beat - notes[index].beat);
      noteCount += notes.length;
      bars += (section.end - section.start) / 4;
      rests += gaps.filter(gap => gap > REST_BEATS).length;
      runs += gaps.filter(gap => gap < RUN_BEATS).length;
      assert.ok(gaps.every(gap => gap + 2 * LOOSENESS >= (FASTEST_NOTE_SECONDS * song.bpm) / 60));
    }
  }
  const density = noteCount / bars;
  assert.ok(density > REAL_NOTES_PER_BAR.fewest && density < REAL_NOTES_PER_BAR.most, `${density} notes a bar`);
  assert.ok(rests > bars / 4, `${rests} rests in ${bars} bars`);
  assert.ok(runs > bars / 2, `${runs} fast notes in ${bars} bars`);
});

test('the horns slur and end the notes of a run faster than long ones, so that they stay apart', () => {
  const horns = songs.flatMap(song =>
    song.events
      .filter(({ channel }) => HORNS.includes(channel))
      .map(event => ({ ...event, seconds: (event.duration * 60) / song.bpm }))
  );
  const runs = horns.filter(({ seconds }) => seconds < 0.2);
  assert.ok(runs.length > 0);
  assert.ok(runs.every(({ attack, release, seconds }) => attack < seconds / 4 && release < seconds));
  assert.ok(horns.every(({ glide = 0, seconds }) => glide < seconds / 3));
  assert.ok(horns.filter(({ seconds }) => seconds > 0.3).every(({ release }) => release === undefined));
});

test('a seed has the same key, tempo and theme as in the original', () => {
  for (const seed of [1, 2, 3]) {
    const [original, taught] = ['jazz', 'jazzV2'].map(genre => generateSong(genre, { seed, form: 'short', round: 1 }));
    assert.equal(taught.bpm, original.bpm);
    const [head] = sectionsOf(original).filter(({ name }) => name === 'head');
    const themeOf = song => eventsIn(song, SOLOISTS, head).map(({ midi }) => midi);
    assert.deepEqual(themeOf(taught), themeOf(original));
  }
});

test('the ride, the hi-hat and the brushes hit together, not a moment apart like an echo', () => {
  const CYMBALS = ['ride', 'hatFoot', 'brushes'];
  const TOGETHER_SECONDS = 0.02;
  const APART_BEATS = 0.25;
  for (const song of songs) {
    const beats = song.events.filter(({ channel }) => CYMBALS.includes(channel)).map(({ beat }) => beat);
    beats.slice(1).forEach((beat, index) => {
      const gap = beat - beats[index];
      assert.ok((gap * 60) / song.bpm < TOGETHER_SECONDS || gap > APART_BEATS, `${gap} beats apart at ${beat}`);
    });
  }
});

test('a soloist swings with the band, and divides a beat in another way only for a run', () => {
  const swungPlaces = [0, 1 / 3, 2 / 3, 1];
  for (const song of songs) {
    for (const section of soloSectionsOf(song)) {
      const beats = Object.groupBy(eventsIn(song, SOLOISTS, section), ({ beat }) => Math.floor(beat + LOOSENESS));
      for (const notes of Object.values(beats).filter(({ length }) => length < 3)) {
        for (const { beat } of notes) {
          const stray = Math.min(...swungPlaces.map(place => Math.abs((beat % 1) - place)));
          assert.ok(stray < LOOSENESS, `a note at ${beat}`);
        }
      }
    }
  }
});
