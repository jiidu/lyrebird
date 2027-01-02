import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createKey } from '../../src/core/theory.js';
import { createRoundComposer, GENRES, generateSong } from '../../src/genres/index.js';
import { validateSong } from '../../src/music/session.js';
import { resolvePreset } from '../../src/instruments/index.js';
import { INSERT_TYPES } from '../../src/effects/inserts.js';
import { channelSetting } from '../../src/mix/channel.js';
import { REVERB_PRESETS } from '../../src/effects/reverb.js';

const SEEDS = [1, 2, 3, 17, 'game'];
const TECHNO_KICKS = ['kick', 'punchKick', 'deepKick'];
/** Techno in the form acid (8 bars), ambient (8) and peak (16): the seed starts from another form and comes to it in this round. */
const AMBIENT_IN_THE_MIDDLE = { seed: 6, form: 'short', round: 2 };
const isKick = event => TECHNO_KICKS.includes(event.channel);
const AUTOMATABLE = [
  'cutoff',
  'highpass',
  'volume',
  'pan',
  'reverb',
  'longReverb',
  'delay',
  'flanger',
  'phaser',
  'vibrato',
  'wobble',
  'crusher',
  'distortion'
];

for (const genre of Object.keys(GENRES)) {
  test(`${genre}: songs are valid, sorted and use known instruments and effects`, () => {
    for (const seed of SEEDS) {
      const song = generateSong(genre, { seed });
      validateSong(song);
      assert.ok(song.events.length > 100, `${seed}: only ${song.events.length} events`);
      for (let index = 1; index < song.events.length; index++) {
        assert.ok(song.events[index].beat >= song.events[index - 1].beat, 'events are sorted');
      }
      for (const event of song.events) {
        assert.ok(event.beat >= 0 && event.beat < song.lengthBeats);
        assert.ok(event.duration > 0, `${event.channel} has a note without length`);
        assert.ok(event.velocity > 0 && event.velocity <= 1, `${event.channel} velocity ${event.velocity}`);
        assert.ok(
          Number.isInteger(event.midi) && event.midi >= 12 && event.midi <= 108,
          `${event.channel} midi ${event.midi}`
        );
      }
      for (const item of song.automation) {
        assert.ok(AUTOMATABLE.includes(item.param), `unknown automation ${item.param}`);
      }
      for (const config of Object.values(song.channels)) {
        resolvePreset(config.instrument);
        for (const insert of config.inserts ?? []) {
          assert.ok(INSERT_TYPES.includes(insert.type));
        }
      }
      assert.ok(REVERB_PRESETS[song.reverb], `unknown reverb ${song.reverb}`);
    }
  });

  test(`${genre}: the same seed composes the same song, another seed a different one`, () => {
    const first = JSON.stringify(generateSong(genre, { seed: 5 }));
    assert.equal(first, JSON.stringify(generateSong(genre, { seed: 5 })));
    assert.notEqual(first, JSON.stringify(generateSong(genre, { seed: 6 })));
  });
}

test('all rounds of an endless song are equally long, as the player needs them to be', () => {
  for (const genre of Object.keys(GENRES)) {
    const lengths = Array.from(
      { length: 6 },
      (_, round) => generateSong(genre, { seed: 6, form: 'short', round }).lengthBeats
    );
    assert.equal(new Set(lengths).size, 1, `${genre}: ${lengths}`);
  }
});

test('new songs of every genre differ in where the beat rests, and none begins there', () => {
  for (const genre of Object.keys(GENRES)) {
    const places = Array.from({ length: 60 }, (_, seed) => {
      const { markers } = generateSong(genre, { seed, form: 'short' });
      return markers.find(({ name }) => ['breakdown', 'ambient'].includes(name)).beat;
    });
    assert.ok(!places.includes(0), genre);
    assert.ok(new Set(places).size >= 3, `${genre}: ${[...new Set(places)]}`);
  }
});

test('techno lasts several minutes and loops after the intro', () => {
  const song = generateSong('techno', { seed: 1 });
  const minutes = song.lengthBeats / song.bpm;
  assert.ok(minutes > 3.5, `${minutes.toFixed(1)} minutes`);
  assert.ok(song.loopStartBeat > 0);
});

test('a song plays clean unless the options ask for the sound of a console', () => {
  assert.equal(generateSong('techno', { seed: 1 }).era, null);
  assert.equal(generateSong('techno', { seed: 1, era: 'ps1' }).era, 'ps1');
});

test('the techno acid line sweeps its filter open through the acid section', () => {
  const song = generateSong('techno', { seed: 6, bassline: 'acid' });
  const acidSection = song.markers.find(marker => marker.name === 'acid');
  const notes = song.events.filter(event => event.channel === 'acid' && event.beat >= acidSection.beat);
  const firstBar = notes.filter(note => note.beat < acidSection.beat + 4);
  const laterBar = notes.filter(note => note.beat >= acidSection.beat + 80 && note.beat < acidSection.beat + 84);
  assert.ok(firstBar.length > 0 && laterBar.length > 0);
  assert.ok(Math.min(...laterBar.map(note => note.cutoffScale)) > Math.max(...firstBar.map(note => note.cutoffScale)));
});

test('techno has its bass from the first bar, and the growl opens up towards the peak', () => {
  const song = generateSong('techno', { seed: 6 });
  const firstBar = song.events.filter(event => event.beat < 4).map(event => event.channel);
  assert.ok(firstBar.includes('rumble') && firstBar.includes('reese'));
  const peak = song.markers.find(marker => marker.name === 'peak').beat;
  const openingAt = beat => song.events.find(event => event.channel === 'reese' && event.beat >= beat).cutoffScale;
  assert.ok(openingAt(peak) > openingAt(0) * 2);
});

test('the short techno form is a one-minute loop with everything playing from the first bar', () => {
  const song = generateSong('techno', { ...AMBIENT_IN_THE_MIDDLE, bassline: 'acid' });
  validateSong(song);
  assert.equal((song.lengthBeats * 60) / song.bpm, 60);
  assert.equal(song.loopStartBeat, 0);
  const firstBar = new Set(song.events.filter(event => event.beat < 4).map(event => event.channel));
  assert.ok(
    TECHNO_KICKS.some(channel => firstBar.has(channel)),
    'a kick plays in the first bar'
  );
  for (const channel of ['openHat', 'crash', 'breakSnare', 'rumble', 'reese', 'acid']) {
    assert.ok(firstBar.has(channel), `${channel} plays in the first bar`);
  }
});

test('the techno acid line varies its gate lengths and runs over an Amen-style break', () => {
  const song = generateSong('techno', { seed: 6, bassline: 'acid' });
  const acid = song.events.filter(event => event.channel === 'acid');
  const lengths = acid.map(event => event.duration);
  assert.ok(Math.max(...lengths) > Math.min(...lengths) * 2.5);
  const breakSnares = song.events.filter(event => event.channel === 'breakSnare');
  assert.ok(breakSnares.length > 0);
  assert.ok(
    breakSnares.every(event => event.beat >= acid[0].beat),
    'the break waits for the acid line'
  );
});

test('techno turns the effects of its layers up bar by bar and back down on the downbeat', () => {
  const song = generateSong('techno', AMBIENT_IN_THE_MIDDLE);
  assert.ok(REVERB_PRESETS[song.longReverb].rt60 > REVERB_PRESETS[song.reverb].rt60 * 2);
  for (const effect of ['flanger', 'phaser', 'longReverb', 'delay', 'highpass', 'wobble', 'crusher', 'distortion']) {
    const moves = song.automation.filter(item => item.param === effect);
    const own = item => channelSetting(song.channels[item.channel], effect);
    assert.ok(
      moves.some(item => item.value > own(item) && item.rampBeats > 0),
      `${effect} is turned up`
    );
    const returns = moves.filter(item => item.value === own(item));
    assert.ok(returns.length > 0 && returns.every(item => item.beat % 4 === 0), `${effect} returns on a downbeat`);
  }
  const [ambient, peak] = ['ambient', 'peak'].map(name => song.markers.find(marker => marker.name === name).beat);
  const raisedInAmbient = song.automation
    .filter(item => item.beat >= ambient && item.beat < peak && item.rampBeats > 0)
    .map(item => item.channel);
  assert.ok(raisedInAmbient.includes('pad'), 'the ambient pads get effect moves');
  assert.ok(!raisedInAmbient.includes('openHat'), 'a silent layer gets none');
});

test('the ambient part of the short techno form is pads and a sequence after a hiss of noise, without a beat', () => {
  const song = generateSong('techno', AMBIENT_IN_THE_MIDDLE);
  const [ambient, peak] = ['ambient', 'peak'].map(name => song.markers.find(marker => marker.name === name).beat);
  const longestBuildUp = 16;
  const channels = song.events
    .filter(event => event.beat >= ambient && event.beat < peak - longestBuildUp)
    .map(event => event.channel);
  assert.deepEqual([...new Set(channels)].sort(), ['arp', 'hiss', 'pad']);
});

test('the techno kick keeps the beat, sometimes hits twice and fills every eighth bar', () => {
  const song = generateSong('techno', AMBIENT_IN_THE_MIDDLE);
  const peak = song.markers.find(marker => marker.name === 'peak').beat;
  const hitsInBar = (channel, bar) =>
    song.events
      .filter(
        event =>
          (channel === 'kick' ? isKick(event) : event.channel === channel) &&
          Math.floor((event.beat - peak) / 4) === bar
      )
      .map(event => event.beat - peak - bar * 4);
  const steady = [0, 1, 2, 3];
  assert.deepEqual(hitsInBar('kick', 0), steady);
  for (const bar of [3, 11]) {
    const kicks = hitsInBar('kick', bar);
    assert.ok(steady.every(beat => kicks.includes(beat)));
    assert.equal(kicks.length, steady.length + 1, `bar ${bar} has one extra kick`);
  }
  // Outside the fills the kick and the open hat alternate.
  for (const bar of [0, 1, 2, 3, 8, 9, 10, 11]) {
    const hats = hitsInBar('openHat', bar);
    assert.deepEqual(hats, [0.5, 1.5, 2.5, 3.5]);
    assert.ok(!hitsInBar('kick', bar).some(beat => hats.includes(beat)), `kick and hat collide in bar ${bar}`);
  }
  for (const bar of [7, 15]) {
    assert.notDeepEqual(hitsInBar('kick', bar), steady);
    assert.ok(hitsInBar('tom', bar).length > hitsInBar('tom', bar - 1).length, 'toms join the fill');
  }
});

const TECHNO_LEADS = ['sawArp'];
const TECHNO_BASSES = ['acid', 'rollingBass', 'drivingBass'];
const TECHNO_STABS = ['stab', 'keysStab'];
const PITCHED = ['rumble', 'reese', 'pad', 'arp', ...TECHNO_BASSES, ...TECHNO_STABS, ...TECHNO_LEADS];
/** A song whose bassline is the acid line from beginning to end. */
const ACID_SONG = { ...AMBIENT_IN_THE_MIDDLE, bassline: 'acid' };

test('a lead visits techno for eight bars at a time, as an arpeggio that plays its hook twice', () => {
  const hookBeats = 16;
  const songs = Array.from({ length: 30 }, (_, round) => generateSong('techno', { seed: 6, form: 'short', round }));
  let visits = 0;
  for (const { events } of songs) {
    const leads = events.filter(event => TECHNO_LEADS.includes(event.channel));
    assert.ok(leads.every(({ duration }) => duration < 0.25));
    const beatsByHook = Map.groupBy(leads, ({ beat }) => Math.floor(beat / hookBeats));
    const rhythms = [...beatsByHook.values()].map(notes => notes.map(({ beat }) => beat % hookBeats).join());
    assert.equal(rhythms.length % 2, 0);
    assert.ok(new Set(rhythms).size <= 1, 'the hook stays the same');
    visits += rhythms.length / 2;
  }
  assert.ok(visits > 5);
});

test('every techno part plays notes of the key, and the acid, bass and stabs share the same chord', () => {
  const pitchClassesOf = events => new Set(events.map(event => event.midi % 12));
  for (const mode of ['minor', 'phrygian']) {
    const { tonicPc, intervals } = createKey('A', mode);
    const keyNotes = new Set(intervals.map(interval => (tonicPc + interval) % 12));
    for (let seed = 1; seed <= 6; seed++) {
      for (let round = 0; round < 7; round++) {
        const song = generateSong('techno', { seed, round, key: 'A', mode, form: 'short' });
        const pitched = song.events.filter(event => PITCHED.includes(event.channel));
        const outside = pitched.find(event => !keyNotes.has(event.midi % 12));
        assert.equal(outside, undefined, `${mode}, seed ${seed}, round ${round}`);
        const peak = song.markers.find(marker => marker.name === 'peak').beat;
        const peakEnd = song.markers.find(marker => marker.beat > peak)?.beat ?? song.lengthBeats;
        for (let start = peak; start < peakEnd; start += 4) {
          const inBar = pitched.filter(event => event.beat >= start && event.beat < start + 4);
          const chord = pitchClassesOf(inBar.filter(event => TECHNO_STABS.includes(event.channel)));
          for (const pitchClass of pitchClassesOf(inBar)) {
            assert.ok(chord.has(pitchClass), `${mode}, seed ${seed}, round ${round}, beat ${start}`);
          }
        }
      }
    }
  }
});

test('songs with an invalid filter sweep are rejected', () => {
  const song = generateSong('techno', { seed: 6 });
  const broken = { ...song, events: [...song.events, { ...song.events[0], cutoffScale: 0 }] };
  assert.throws(() => validateSong(broken), /cutoffScale/);
});

test('songs with an invalid drum pitch are rejected', () => {
  const song = generateSong('techno', { seed: 1 });
  const broken = { ...song, events: [...song.events, { ...song.events[0], pitch: Number.NaN }] };
  assert.throws(() => validateSong(broken), /pitch/);
});

test('every techno round has new chords and a new melody over the same drums, and is the same each time it is composed', () => {
  const options = ACID_SONG;
  const nextRound = createRoundComposer('techno', options);
  const rounds = [generateSong('techno', options)];
  for (let count = 0; count < 5; count++) {
    rounds.push(nextRound(rounds.at(-1)));
  }
  const notesOf = (song, ...channels) =>
    JSON.stringify(song.events.filter(event => channels.includes(event.channel)).map(({ channel, ...note }) => note));
  const pitchesOf = song => song.events.filter(event => event.channel === 'acid').map(event => event.midi);
  assert.equal(new Set(rounds.map(song => pitchesOf(song).join())).size, rounds.length, 'no melody returns');
  assert.ok(rounds.every(song => song.lengthBeats === rounds[0].lengthBeats));
  // The fifth round has its sections in the same places as the first.
  for (const channel of ['openHat', 'breakSnare', 'clap']) {
    assert.equal(notesOf(rounds[4], channel), notesOf(rounds[0], channel), `${channel} stays the same`);
  }
  for (let index = 1; index < rounds.length; index++) {
    for (const channels of [['pad'], TECHNO_STABS, ['rumble']]) {
      const [now, before] = [rounds[index], rounds[index - 1]].map(song => notesOf(song, ...channels));
      assert.notEqual(now, before, `${channels} chords change`);
    }
  }
  assert.deepEqual(nextRound(rounds[0]), rounds[1]);
});

test('techno closes low-pass filters over a bar and opens them again on the downbeat', () => {
  const song = generateSong('techno', AMBIENT_IN_THE_MIDDLE);
  const sweeps = song.automation.filter(item => item.param === 'cutoff' && item.channel !== 'pad');
  const own = item => channelSetting(song.channels[item.channel], 'cutoff');
  assert.ok(sweeps.some(item => item.value < own(item) && item.rampBeats > 0));
  assert.ok(sweeps.filter(item => item.value === own(item)).every(item => item.beat % 4 === 0));
});

test('the techno closed hats change speed, from one a beat to 32nd notes, and leave room for the open hat', () => {
  const song = generateSong('techno', AMBIENT_IN_THE_MIDDLE);
  const hats = song.events.filter(event => event.channel === 'closedHat').map(event => event.beat);
  const perBar = new Map();
  for (const beat of hats) {
    const bar = Math.floor(beat / 4);
    perBar.set(bar, (perBar.get(bar) ?? 0) + 1);
  }
  assert.ok(Math.min(...perBar.values()) <= 4, 'at most one a beat at its slowest');
  assert.ok(Math.max(...perBar.values()) >= 24, 'mostly 32nd notes at its fastest');
  assert.ok(
    hats.every(beat => beat % 1 !== 0.5),
    'the off-beat belongs to the open hat'
  );
});

test('the techno kick never skips a beat, and adds at most one extra hit to a beat', () => {
  const kickSections = ['intro', 'groove', 'acid', 'peak', 'groove2', 'outro'];
  for (const form of ['short', undefined]) {
    for (const seed of SEEDS) {
      for (let round = 0; round < 5; round++) {
        const song = generateSong('techno', { seed, form, round });
        const kicks = song.events.filter(isKick).map(event => event.beat);
        song.markers.forEach((marker, index) => {
          if (!kickSections.includes(marker.name)) {
            return;
          }
          const end = song.markers[index + 1]?.beat ?? song.lengthBeats;
          for (let beat = marker.beat; beat < end; beat++) {
            const hits = kicks.filter(kick => kick >= beat && kick < beat + 1);
            assert.ok(hits.includes(beat), `seed ${seed}, round ${round}: no kick on beat ${beat}`);
            assert.ok(hits.length <= 2, `seed ${seed}, round ${round}: ${hits.length} kicks on beat ${beat}`);
          }
        });
      }
    }
  }
});

test('techno leaves gaps in its percussion but not in the acid line', () => {
  const song = generateSong('techno', ACID_SONG);
  const beatsOf = (channel, start) =>
    song.events.filter(event => event.channel === channel && event.beat >= start && event.beat < start + 4);
  const barStarts = Array.from({ length: song.lengthBeats / 4 }, (_, bar) => bar * 4).filter(
    start => start < 32 || start >= 64
  );
  const shakersInFirstBar = beatsOf('shaker', 0).length;
  assert.ok(
    barStarts.some(start => beatsOf('shaker', start).length < shakersInFirstBar),
    'the shaker rests somewhere'
  );
  for (const start of barStarts) {
    assert.ok(beatsOf('acid', start).length > 0, `the acid line plays in the bar at beat ${start}`);
  }
});

test('the techno acid line keeps coming back to its main rhythm', () => {
  const { events } = generateSong('techno', ACID_SONG);
  const stepsFrom = (start, beats) =>
    events
      .filter(event => event.channel === 'acid' && event.beat >= start && event.beat < start + beats)
      .map(event => event.beat - start)
      .join();
  // The peak: main, main, contrast, main, each for two passes of the two-bar loop.
  const [first, second, contrast, last] = [64, 80, 96, 112].map(start => {
    assert.equal(stepsFrom(start, 8), stepsFrom(start + 8, 8), 'both passes have the same rhythm');
    return stepsFrom(start, 8);
  });
  assert.equal(second, first);
  assert.equal(last, first);
  assert.notEqual(contrast, first);
});

test('the techno acid gate moves between short and full notes, but never clips a note to a click', () => {
  const acid = generateSong('techno', ACID_SONG).events.filter(event => event.channel === 'acid');
  const gates = acid.map(event => event.gate);
  assert.ok(Math.min(...gates) >= 0.4);
  assert.ok(Math.min(...gates) < 0.6);
  assert.equal(Math.max(...gates), 1);
});

test('the techno arpeggiator breaks the stab chords into single notes and changes speed on every beat', () => {
  const rounds = [0, 1, 2, 3].map(round => generateSong('techno', { seed: 6, form: 'short', round }));
  const arpeggios = rounds.map(song =>
    song.events.filter(event => event.arpRate && TECHNO_STABS.includes(event.channel))
  );
  assert.ok(arpeggios.some(notes => notes.length > 0));
  for (const [index, notes] of arpeggios.entries()) {
    const stabs = rounds[index].events.filter(event => TECHNO_STABS.includes(event.channel));
    assert.ok(stabs.length > notes.length, 'whole chords play too');
    assert.equal(new Set(notes.map(note => note.beat)).size, notes.length, 'one note at a time');
    const rates = new Map(notes.map(note => [Math.floor(note.beat + 1e-6), note.arpRate]));
    for (const [beat, rate] of rates) {
      // Two arpeggio phrases may follow each other; within one, the speed never stays.
      if (beat % 8 !== 0 && rates.has(beat - 1)) {
        assert.notEqual(rate, rates.get(beat - 1));
      }
    }
  }
});

test('the techno arpeggio is the same straight rhythm whenever it comes back', () => {
  const PHRASE_BEATS = 8;
  let returns = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const song = generateSong('techno', { seed });
    const phrases = {};
    for (const { beat, channel, arpRate } of song.events) {
      if (TECHNO_STABS.includes(channel) && arpRate) {
        assert.ok(arpRate % 2 === 0, 'no triplets');
        (phrases[Math.floor(beat / PHRASE_BEATS)] ??= []).push(beat % PHRASE_BEATS);
      }
    }
    const rhythms = Object.values(phrases).map(places => places.join());
    returns += rhythms.length - 1;
    assert.ok(new Set(rhythms).size <= 1, `seed ${seed}`);
  }
  assert.ok(returns > 0);
});

test('the ambient part of the techno rounds moves, varies and never follows another one', () => {
  const rounds = Array.from({ length: 20 }, (_, round) => generateSong('techno', { seed: 6, form: 'short', round }));
  const ambientOf = song => {
    const { beat } = song.markers.find(marker => marker.name === 'ambient');
    return { beat, end: song.markers.find(marker => marker.beat > beat)?.beat ?? song.lengthBeats };
  };
  const has = (song, channel) => {
    const { beat, end } = ambientOf(song);
    return song.events.some(event => event.channel === channel && event.beat >= beat && event.beat < end);
  };
  rounds.slice(1).forEach((song, index) => {
    const previous = ambientOf(rounds[index]);
    assert.notEqual(ambientOf(song).beat, previous.beat, 'the place changes every round');
    assert.ok(previous.end < song.lengthBeats || ambientOf(song).beat > 0, 'two never play back to back');
  });
  for (const song of rounds) {
    assert.ok(has(song, 'pad') && has(song, 'hiss') && has(song, 'arp'), 'the quiet part never stands still');
    assert.ok(!TECHNO_KICKS.some(channel => has(song, channel)) && !has(song, 'acid'));
  }
});

test('the techno acid line changes its sound, its octave and the time of its slides', () => {
  const { events } = generateSong('techno', { ...ACID_SONG, round: 1 });
  const acid = events.filter(event => event.channel === 'acid');
  const slides = acid.filter(event => event.glide !== undefined);
  assert.deepEqual(new Set(acid.map(event => event.wave)), new Set(['sawtooth', 'square']));
  assert.ok(new Set(acid.map(event => event.decayScale)).size >= 3);
  assert.ok(Math.min(...slides.map(event => event.glide)) < 0.04);
  assert.ok(Math.max(...slides.map(event => event.glide)) > 0.08);
  // A slide has to arrive before its note ends, or the note would be out of tune.
  const sixteenthSeconds = 60 / 134 / 4;
  assert.ok(slides.every(event => event.glide <= sixteenthSeconds));
});

test('techno basslines take turns: every hard bar has exactly one, and all the basses and stabs are heard', () => {
  const heard = new Set();
  let withoutAcid = 0;
  for (let seed = 0; seed < 40; seed++) {
    const song = generateSong('techno', { seed, form: 'short' });
    song.events.forEach(event => heard.add(event.channel));
    withoutAcid += song.events.some(event => event.channel === 'acid') ? 0 : 1;
    const ambient = song.markers.find(marker => marker.name === 'ambient').beat;
    const ambientEnd = song.markers.find(marker => marker.beat > ambient)?.beat ?? song.lengthBeats;
    for (let start = 0; start < song.lengthBeats; start += 4) {
      const inBar = song.events.filter(event => event.beat >= start && event.beat < start + 4);
      const basses = new Set(inBar.map(event => event.channel).filter(channel => TECHNO_BASSES.includes(channel)));
      const isAmbient = start >= ambient && start < ambientEnd;
      assert.equal(basses.size, isAmbient ? 0 : 1, `seed ${seed}, beat ${start}`);
    }
  }
  assert.ok(withoutAcid > 0 && withoutAcid < 40);
  for (const channel of [...TECHNO_BASSES, ...TECHNO_STABS]) {
    assert.ok(heard.has(channel), `${channel} is heard`);
  }
});

test('the basslines and leads of techno stay below the heights that listeners turned down', () => {
  for (let seed = 0; seed < 60; seed++) {
    const { events } = generateSong('techno', { seed, form: 'short' });
    const highestOf = channels =>
      Math.max(0, ...events.filter(event => channels.includes(event.channel)).map(event => event.midi));
    assert.ok(highestOf(TECHNO_BASSES) <= 65, `seed ${seed}: bass ${highestOf(TECHNO_BASSES)}`);
    assert.ok(highestOf(TECHNO_LEADS) <= 70, `seed ${seed}: lead ${highestOf(TECHNO_LEADS)}`);
  }
});

test('techno changes its kick for the peak, and every kick is heard', () => {
  const heard = new Set();
  for (let seed = 0; seed < 20; seed++) {
    const song = generateSong('techno', { seed, form: 'short' });
    const kicks = [...new Set(song.events.filter(isKick).map(event => event.channel))];
    assert.equal(kicks.length, 2, `seed ${seed}`);
    kicks.forEach(kick => heard.add(kick));
  }
  assert.deepEqual([...heard].sort(), [...TECHNO_KICKS].sort());
});
