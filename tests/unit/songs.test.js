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

test('dance genres last several minutes and loop after the intro', () => {
  for (const genre of ['trance', 'techno', 'house']) {
    const song = generateSong(genre, { seed: 1 });
    const minutes = (song.lengthBeats * 60) / song.bpm / 60;
    assert.ok(minutes > 3.5, `${genre} is ${minutes.toFixed(1)} minutes`);
    assert.ok(song.loopStartBeat > 0);
  }
});

test('racing genres carry console era colouring that options can change or remove', () => {
  assert.equal(generateSong('rallyHouse', { seed: 1 }).era, 'ps1');
  assert.equal(generateSong('liquidDnb', { seed: 1 }).era, 'ps2');
  assert.equal(generateSong('liquidDnb', { seed: 1, era: null }).era, null);
  assert.equal(generateSong('trance', { seed: 1, era: 'ps1' }).era, 'ps1');
});

test('the techno acid line sweeps its filter open through the acid section', () => {
  const song = generateSong('techno', { seed: 6 });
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
  const song = generateSong('techno', { seed: 6, form: 'short' });
  validateSong(song);
  assert.equal((song.lengthBeats * 60) / song.bpm, 60);
  assert.equal(song.loopStartBeat, 0);
  const firstBar = new Set(song.events.filter(event => event.beat < 4).map(event => event.channel));
  for (const channel of ['kick', 'openHat', 'crash', 'breakSnare', 'rumble', 'reese', 'acid']) {
    assert.ok(firstBar.has(channel), `${channel} plays in the first bar`);
  }
});

test('the techno acid line varies its gate lengths and runs over an Amen-style break', () => {
  const song = generateSong('techno', { seed: 6 });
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
  const song = generateSong('techno', { seed: 6, form: 'short' });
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

test('the ambient part of the short techno form is pads after a hiss of noise, until a rising snare roll ends it', () => {
  const song = generateSong('techno', { seed: 6, form: 'short' });
  const [ambient, peak] = ['ambient', 'peak'].map(name => song.markers.find(marker => marker.name === name).beat);
  const rollStart = peak - 8;
  const channelsIn = (from, to) => [
    ...new Set(song.events.filter(event => event.beat >= from && event.beat < to).map(event => event.channel))
  ];
  assert.deepEqual(channelsIn(ambient, rollStart).sort(), ['hiss', 'pad']);
  assert.deepEqual(channelsIn(rollStart, peak).sort(), ['pad', 'snare']);
  const roll = song.events.filter(event => event.channel === 'snare' && event.beat >= rollStart && event.beat < peak);
  for (let index = 1; index < roll.length; index++) {
    assert.ok(roll[index].pitch > roll[index - 1].pitch && roll[index].velocity > roll[index - 1].velocity);
  }
  assert.ok(roll.at(-1).duration < roll[0].duration, 'the roll gets denser');
});

test('the techno kick keeps the beat, sometimes hits twice and fills every eighth bar', () => {
  const song = generateSong('techno', { seed: 6, form: 'short' });
  const peak = song.markers.find(marker => marker.name === 'peak').beat;
  const hitsInBar = (channel, bar) =>
    song.events
      .filter(event => event.channel === channel && Math.floor((event.beat - peak) / 4) === bar)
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

test('every techno part plays notes of the key, and the acid, bass and stabs share the same chord', () => {
  const pitchClassesOf = events => new Set(events.map(event => event.midi % 12));
  for (const mode of ['minor', 'phrygian']) {
    const { tonicPc, intervals } = createKey('A', mode);
    const keyNotes = new Set(intervals.map(interval => (tonicPc + interval) % 12));
    for (let seed = 1; seed <= 6; seed++) {
      for (let round = 0; round < 7; round++) {
        const song = generateSong('techno', { seed, round, key: 'A', mode, form: 'short' });
        const pitched = song.events.filter(event => ['acid', 'rumble', 'reese', 'stab', 'pad'].includes(event.channel));
        const outside = pitched.find(event => !keyNotes.has(event.midi % 12));
        assert.equal(outside, undefined, `${mode}, seed ${seed}, round ${round}`);
        const peak = song.markers.find(marker => marker.name === 'peak').beat;
        const peakEnd = song.markers.find(marker => marker.beat > peak)?.beat ?? song.lengthBeats;
        for (let start = peak; start < peakEnd; start += 4) {
          const inBar = pitched.filter(event => event.beat >= start && event.beat < start + 4);
          const chord = pitchClassesOf(inBar.filter(event => event.channel === 'stab'));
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
  const song = generateSong('rallyTheme', { seed: 1 });
  const broken = { ...song, events: [...song.events, { ...song.events[0], pitch: Number.NaN }] };
  assert.throws(() => validateSong(broken), /pitch/);
});

test('the rally theme takes turns: phrases without drums, rests in the acid and a re-pitched break', () => {
  const song = generateSong('rallyTheme', { seed: 1 });
  const phraseBeats = 32;
  const playsInPhrase = (channel, phrase) =>
    song.events.some(
      event =>
        event.channel === channel && event.beat >= phrase * phraseBeats && event.beat < (phrase + 1) * phraseBeats
    );
  const phrases = song.lengthBeats / phraseBeats;
  const phraseIndexes = Array.from({ length: phrases }, (_, index) => index);
  assert.ok(phraseIndexes.some(phrase => !playsInPhrase('snare', phrase) && playsInPhrase('pad', phrase)));
  assert.ok(phraseIndexes.some(phrase => !playsInPhrase('acid', phrase) && playsInPhrase('snare', phrase)));
  const pitched = song.events.filter(event => event.pitch !== undefined);
  assert.ok(pitched.length > 0);
  assert.ok(pitched.every(event => event.channel === 'snare' || event.channel === 'closedHat'));
});

test('ambient drum & bass moves its harmony slowly and re-chops its break', () => {
  const song = generateSong('ambientDnb', { seed: 1 });
  const drop = song.markers.find(marker => marker.name === 'drop');
  const subRoots = song.events
    .filter(event => event.channel === 'sub' && event.beat >= drop.beat && event.beat < drop.beat + 16)
    .map(event => event.midi % 12);
  // One chord per four bars: the sub stays on the same root (and its fifth) through the first 16 beats.
  assert.ok(new Set(subRoots).size <= 2);
  const snareBar = bar =>
    JSON.stringify(
      song.events
        .filter(
          event =>
            event.channel === 'snare' && event.beat >= drop.beat + bar * 4 && event.beat < drop.beat + bar * 4 + 4
        )
        .map(event => event.beat - drop.beat - bar * 4)
    );
  // The fourth bar is an edit, unlike the second bar of the same two-bar break.
  assert.notEqual(snareBar(3), snareBar(1));
});

test('the rally theme rolls an acid loop over a breakbeat and opens it furthest in the second groove', () => {
  const song = generateSong('rallyTheme', { seed: 1 });
  const [groove, groove2] = ['groove', 'groove2'].map(name => song.markers.find(marker => marker.name === name).beat);
  const kicks = song.events.filter(
    event => event.channel === 'kick' && event.beat >= groove && event.beat < groove + 32
  );
  assert.ok(
    kicks.some(event => event.beat % 1 !== 0),
    'a breakbeat kick lands off the beat'
  );
  const acid = song.events.filter(event => event.channel === 'acid');
  const maxIn = (from, to) =>
    Math.max(...acid.filter(event => event.beat >= from && event.beat < to).map(event => event.cutoffScale));
  assert.ok(maxIn(groove2, groove2 + 128) > maxIn(groove, groove2));
});

test('every techno round has new chords and a new melody over the same drums, and is the same each time it is composed', () => {
  const options = { seed: 6, form: 'short' };
  const nextRound = createRoundComposer('techno', options);
  const rounds = [generateSong('techno', options)];
  for (let count = 0; count < 5; count++) {
    rounds.push(nextRound(rounds.at(-1)));
  }
  const notesOf = (song, channel) => JSON.stringify(song.events.filter(event => event.channel === channel));
  const pitchesOf = song => song.events.filter(event => event.channel === 'acid').map(event => event.midi);
  assert.equal(new Set(rounds.map(song => pitchesOf(song).join())).size, rounds.length, 'no melody returns');
  assert.ok(rounds.every(song => song.lengthBeats === rounds[0].lengthBeats));
  // The sixth round has its sections in the same places as the first.
  for (const channel of ['openHat', 'breakSnare', 'clap', 'tom']) {
    assert.equal(notesOf(rounds[5], channel), notesOf(rounds[0], channel), `${channel} stays the same`);
  }
  for (let index = 1; index < rounds.length; index++) {
    for (const channel of ['pad', 'stab', 'rumble']) {
      assert.notEqual(notesOf(rounds[index], channel), notesOf(rounds[index - 1], channel), `${channel} chords change`);
    }
  }
  assert.deepEqual(nextRound(rounds[0]), rounds[1]);
});

test('techno closes low-pass filters over a bar and opens them again on the downbeat', () => {
  const song = generateSong('techno', { seed: 6, form: 'short' });
  const sweeps = song.automation.filter(item => item.param === 'cutoff' && item.channel !== 'pad');
  const own = item => channelSetting(song.channels[item.channel], 'cutoff');
  assert.ok(sweeps.some(item => item.value < own(item) && item.rampBeats > 0));
  assert.ok(sweeps.filter(item => item.value === own(item)).every(item => item.beat % 4 === 0));
});

test('the techno closed hats change speed, from one a beat to 32nd notes, and leave room for the open hat', () => {
  const song = generateSong('techno', { seed: 6, form: 'short' });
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

test('techno leaves gaps in its rhythm but always plays downbeats and the first bar of a phrase in full', () => {
  const song = generateSong('techno', { seed: 6, form: 'short' });
  const sounding = song.markers.filter(marker => marker.name !== 'ambient').map(marker => marker.beat);
  const beatsOf = (channel, start) =>
    song.events.filter(event => event.channel === channel && event.beat >= start && event.beat < start + 4);
  const barStarts = Array.from({ length: song.lengthBeats / 4 }, (_, bar) => bar * 4).filter(
    start => start < 32 || start >= 64
  );
  assert.ok(
    barStarts.every(start => beatsOf('kick', start).some(event => event.beat === start)),
    'kick downbeats'
  );
  // Every eighth bar is a fill, which may have fewer kicks anyway.
  const plainBars = barStarts.filter(start => (start / 4) % 8 !== 7);
  const skipsBeat = round => {
    const { events } = generateSong('techno', { seed: 6, form: 'short', round });
    const kicksIn = start =>
      events.filter(event => event.channel === 'kick' && event.beat >= start && event.beat < start + 4);
    return plainBars.some(start => kicksIn(start).length < 4);
  };
  // Every fifth round has its sections in the same places.
  assert.ok([0, 5, 10, 15].some(skipsBeat), 'the kick skips a beat somewhere');
  for (const start of sounding) {
    assert.equal(beatsOf('kick', start).length, 4);
  }
  // The acid line plays the same steps in every pass of its two-bar loop.
  const acidSteps = start => beatsOf('acid', start).map(event => event.beat - start);
  for (const start of barStarts) {
    const isSecondBar = (start / 4) % 2 === 1;
    assert.deepEqual(acidSteps(start), acidSteps(isSecondBar ? 4 : 0), 'the acid line has no gaps');
  }
});

test('the techno acid gate goes from full notes to very short ones', () => {
  const acid = generateSong('techno', { seed: 6, form: 'short' }).events.filter(event => event.channel === 'acid');
  const gates = acid.map(event => event.gate);
  assert.equal(Math.min(...gates), 0.2);
  assert.equal(Math.max(...gates), 1);
  const isVeryShort = event => event.gate <= 0.3;
  const share = acid.filter(isVeryShort).length / acid.length;
  assert.ok(share > 0.15 && share < 0.6, `${Math.round(share * 100)} % of the notes are very short`);
});

test('the techno arpeggiator breaks the stab chords into single notes and changes speed on every beat', () => {
  const rounds = [0, 1, 2, 3].map(round => generateSong('techno', { seed: 6, form: 'short', round }));
  const arpeggios = rounds.map(song => song.events.filter(event => event.arpRate));
  assert.ok(arpeggios.some(notes => notes.length > 0));
  for (const [index, notes] of arpeggios.entries()) {
    const stabs = rounds[index].events.filter(event => event.channel === 'stab');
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
  assert.ok(rounds.some(song => has(song, 'stab')) && rounds.some(song => !has(song, 'stab')));
  for (const song of rounds) {
    assert.ok(has(song, 'pad') && has(song, 'hiss'));
    assert.ok(!has(song, 'kick') && !has(song, 'acid'));
  }
});

test('the techno acid line changes its sound, its octave and the time of its slides', () => {
  const { events } = generateSong('techno', { seed: 6, form: 'short', round: 1 });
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
