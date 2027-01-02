import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateSong } from '../../src/genres/index.js';
import { createHornPlayer } from '../../src/genres/jazz-parts.js';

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

test('every note falls on a beat or on its swung second eighth', () => {
  for (const song of songs) {
    for (const { beat, channel } of song.events) {
      const nearest = Math.min(...[0, 2 / 3, 1].map(place => Math.abs((beat % 1) - place)));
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

test('the theme moves in small steps and seldom leaps', () => {
  const SOLOISTS = ['vibesSolo', 'pianoSolo', 'guitarSolo', 'trumpetSolo', 'saxSolo'];
  const FOURTH = 5;
  let [moves, leaps] = [0, 0];
  for (let seed = 0; seed < 40; seed++) {
    const song = generateSong('jazz', { seed, form: 'short' });
    const index = song.markers.findIndex(({ name }) => name === 'head');
    const [start, end] = [song.markers[index].beat, song.markers[index + 1]?.beat ?? song.lengthBeats];
    const theme = song.events.filter(
      ({ channel, beat }) => SOLOISTS.includes(channel) && beat >= start - 0.1 && beat < end - 0.1
    );
    moves += theme.length - 1;
    leaps += theme.slice(1).filter(({ midi }, place) => Math.abs(midi - theme[place].midi) > FOURTH).length;
  }
  assert.ok(leaps / moves < 0.05, `${leaps} leaps in ${moves} moves`);
});

/** What a horn plays in C minor over one chord, when a held note is followed by the given ones. */
function playedByHorn(...notes) {
  const played = [];
  const builder = {
    song: { bpm: 140 },
    note: (channel, beat, midi, duration) => played.push({ channel, beat, midi, duration })
  };
  const timeline = [
    { beat: 0, duration: 32, chord: { rootPc: 0, intervals: [0, 3, 7, 10], pitchClasses: [0, 3, 7, 10] } }
  ];
  const key = { tonicPc: 0, intervals: [0, 2, 3, 5, 7, 8, 10] };
  const player = createHornPlayer(builder, { timeline, key });
  notes.forEach(({ channel = 'trumpetSolo', beat, midi, duration }) => player.note(channel, beat, midi, duration, 0.9));
  player.finishTune();
  return played;
}

const HELD = { beat: 0, midi: 67, duration: 4 };

test('a horn ends a held note of the theme in a pickup that steps to the next one', () => {
  for (const target of [55, 58, 60, 63, 65, 70]) {
    const line = playedByHorn(HELD, { beat: 4, midi: target, duration: 1 });
    const pitches = line.map(({ midi }) => midi);
    assert.equal(pitches.at(-1), target);
    assert.ok(line.length >= 3, `a pickup to ${target}`);
    // The way there is shared between the steps, so none of them is wider than the leap would have been.
    const widest = Math.max(...pitches.slice(1).map((midi, index) => Math.abs(midi - pitches[index])));
    assert.ok(widest <= Math.max(3, Math.ceil(Math.abs(target - HELD.midi) / 2)), `${pitches}`);
    line.slice(1).forEach(({ beat }, index) => {
      assert.ok(Math.abs(line[index].beat + line[index].duration - beat) < 1e-9, 'tied together');
    });
  }
});

test('a horn just holds its note when the tune does not go on', () => {
  const held = { channel: 'trumpetSolo', ...HELD };
  assert.deepEqual(playedByHorn(HELD), [held]);
  assert.deepEqual(playedByHorn(HELD, { beat: 12, midi: 60, duration: 1 })[0], held);
  assert.deepEqual(playedByHorn(HELD, { channel: 'saxSolo', beat: 4, midi: 60, duration: 1 })[0], held);
});

test('a pickup has room even when the held note ends between two beats', () => {
  const line = playedByHorn({ ...HELD, beat: 2 / 3 }, { beat: 2 / 3 + 4, midi: 60, duration: 1 });
  assert.ok(line.every(({ duration }) => duration > 0.5));
});
