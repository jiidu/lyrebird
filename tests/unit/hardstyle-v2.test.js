import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateSong } from '../../src/genres/index.js';

const HARD_KICKS = ['kick', 'roundKick', 'crunchKick', 'sawKick'];
const KICKS = [...HARD_KICKS, 'shortKick'];
const LEADS = ['sawLead', 'wideLead'];
const SCREECHES = ['screech', 'vowelScreech'];
const songs = [1, 2, 3, 6].flatMap(seed => [
  ...[0, 1, 2].map(round => generateSong('hardstyleV2', { seed, round, form: 'short' })),
  generateSong('hardstyleV2', { seed })
]);

/** The parts of the song with the given name, as [start, end] in beats. */
function partsNamed(song, name) {
  return song.markers.flatMap((marker, index) =>
    marker.name === name ? [[marker.beat, song.markers[index + 1]?.beat ?? song.lengthBeats]] : []
  );
}

function eventsIn(song, channels, [start, end]) {
  return song.events.filter(({ channel, beat }) => channels.includes(channel) && beat >= start && beat < end);
}

test('the tempo is that of modern hardstyle', () => {
  assert.ok(songs.every(({ bpm }) => bpm >= 145 && bpm <= 160));
});

test('the kick is on every beat until it rests at the end of a part, and the breakdowns have none', () => {
  for (const song of songs) {
    const names = song.markers.map(({ name }) => name);
    song.markers.forEach(({ name, beat: start }, index) => {
      const end = song.markers[index + 1]?.beat ?? song.lengthBeats;
      const beats = new Set(eventsIn(song, KICKS, [start, end]).map(({ beat }) => beat));
      if (name === 'breakdown') {
        assert.equal(beats.size, 0);
        return;
      }
      const isBeforeKick = index + 1 < names.length && names[index + 1] !== 'breakdown' && name !== 'intro';
      const rest = isBeforeKick ? Math.min(16, (end - start) / 4) : 0;
      const kickStart = name === 'intro' ? start + 32 : start;
      for (let beat = start; beat < end; beat++) {
        const isPlaying = beat >= kickStart && beat < end - rest;
        assert.equal(beats.has(beat), isPlaying, `${song.title}, ${name}: beat ${beat}`);
      }
    });
  }
});

test('a long song leaves the kick out for as much of it as recorded hardstyle does', () => {
  for (const song of songs.filter(({ markers }) => markers[0].name === 'intro')) {
    const kickBeats = new Set(eventsIn(song, KICKS, [0, song.lengthBeats]).map(({ beat }) => Math.floor(beat)));
    const share = 1 - kickBeats.size / song.lengthBeats;
    assert.ok(share >= 0.27 && share <= 0.49, `${song.title}: ${share}`);
  }
});

test('the tail of a hard kick ends before the next kick, and is tuned to more than one chord', () => {
  for (const song of songs) {
    const kicks = song.events.filter(({ channel }) => HARD_KICKS.includes(channel));
    kicks
      .slice(1)
      .forEach(({ beat }, index) => assert.ok(kicks[index].beat + kicks[index].duration <= beat, `beat ${beat}`));
    assert.ok(new Set(kicks.map(({ midi }) => midi)).size > 1);
  }
});

test('the reverse bass stays between the kicks', () => {
  for (const song of songs) {
    for (const { beat, duration } of song.events.filter(({ channel }) => channel === 'reverseBass')) {
      assert.ok(beat % 1 >= 0.5 && (beat % 1) + duration <= 1);
    }
  }
});

test('a soft sound hints at the melody over the reverse bass', () => {
  for (const song of songs) {
    for (const part of partsNamed(song, 'reverse bass')) {
      assert.ok(eventsIn(song, ['keys', 'pluck'], part).length > 0);
    }
  }
});

test('the breakdown introduces the melody of the climax, and the raw part shouts it in screeches', () => {
  for (const song of songs) {
    const [breakdown] = partsNamed(song, 'breakdown');
    const [climax] = partsNamed(song, 'climax');
    const rhythmOf = (channels, part) =>
      new Set(eventsIn(song, channels, part).map(({ beat }) => (beat - part[0]) % 16));
    // The breakdown breaks the notes of the melody into figures, which start with the notes themselves.
    const introduced = rhythmOf(['keys', 'pluck'], breakdown);
    const melody = rhythmOf(LEADS, climax);
    const shouted = rhythmOf(SCREECHES, partsNamed(song, 'raw')[0]);
    assert.ok([...shouted].every(beat => introduced.has(beat) && melody.has(beat)));
    assert.ok(introduced.size > shouted.size);
    for (const raw of partsNamed(song, 'raw')) {
      assert.equal(eventsIn(song, LEADS, raw).length, 0);
      assert.deepEqual(rhythmOf(SCREECHES, raw), shouted);
    }
  }
});

test('a song that opens with the raw part or the reverse bass begins with energy', () => {
  const SHORT_ROLL_BEATS = 8;
  for (let seed = 0; seed < 12; seed++) {
    const song = generateSong('hardstyleV2', { seed, form: 'short' });
    const [start, end] = [0, SHORT_ROLL_BEATS];
    assert.ok(eventsIn(song, ['clap'], [start, end]).length > 0);
    if (song.markers[0].name === 'raw') {
      assert.ok(eventsIn(song, HARD_KICKS, [start, end]).length > SHORT_ROLL_BEATS, 'a roll within two bars');
    } else {
      const cutoff = song.automation.find(({ channel, param }) => channel === 'reverseBass' && param === 'cutoff');
      assert.ok(cutoff.value >= 2000);
    }
  }
});

test('only the breakdown has chords', () => {
  for (const song of songs) {
    const breakdowns = partsNamed(song, 'breakdown');
    const chordBeats = song.events
      .filter(({ midi, beat, channel }) =>
        song.events.some(other => other.channel === channel && other.beat === beat && other.midi > midi)
      )
      .map(({ beat }) => beat);
    assert.ok(chordBeats.length > 0);
    assert.ok(chordBeats.every(beat => breakdowns.some(([start, end]) => beat >= start && beat < end)));
  }
});
