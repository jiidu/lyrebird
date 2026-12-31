/*
 * Hip hop (v2): the loops, chords and riffs of hip-hop.js over a drummer who has been taught by human ones (see
 * tools/learn). The grooves, ghost notes, open hats, fills, touch, timing and swing come from their playing, and the bass
 * follows the kick. The same seed has the same key, tempo, loop and riff in both.
 */

import { chordAt } from '../compose/harmony.js';
import { createDrummer, hitsOfGroove, playDrumBar } from '../compose/drummer.js';
import { rootInRange } from '../compose/arrangement.js';
import { HIP_HOP_DRUMS } from '../learned/hip-hop-drums.js';
import { MAX_SWING_BEATS } from '../music/song-builder.js';
import {
  BARS_PER_CHORD,
  BASS_LOW,
  BASS_TONES,
  CHANNELS,
  LONGEST_BASS_BEATS,
  LOOP_SHARE,
  STEP_BEATS,
  beatOf,
  composeHipHop,
  forEachRepeat
} from './hip-hop.js';

/** Which channel plays each voice of the learned drummer. */
const DRUM_KIT = {
  kick: 'kick',
  snare: 'snare',
  ghost: 'ghostSnare',
  hat: 'closedHat',
  openHat: 'openHat',
  tom: 'tom'
};
const GROOVE_BEATS = 8;
/** Where a voice of the kit falls beside the beat, as drummers place it: the kick leads and the hats lag. */
const timingOf = voice => ({
  late: HIP_HOP_DRUMS.timing[voice].late,
  humanize: HIP_HOP_DRUMS.timing[voice].loose
});

const TAUGHT_CHANNELS = {
  ...CHANNELS,
  kick: { ...CHANNELS.kick, ...timingOf('kick') },
  snare: { ...CHANNELS.snare, ...timingOf('snare') },
  ghostSnare: { ...CHANNELS.ghostSnare, ...timingOf('ghost') },
  closedHat: { ...CHANNELS.closedHat, ...timingOf('hat') },
  openHat: { ...CHANNELS.openHat, ...timingOf('openHat') },
  tom: { instrument: 'tom', volume: -6, reverb: 0.15, ...timingOf('tom') }
};

/** Takes the same options as generateHipHop. */
export function generateHipHopV2(options = {}) {
  return composeHipHop(options, {
    title: 'Hip hop (v2)',
    swing: random => random.pick(HIP_HOP_DRUMS.swings),
    channels: TAUGHT_CHANNELS,
    addRhythm
  });
}

function addRhythm(builder, { drumSections, bassSections, chords, bassChannel, roundRandom }) {
  const drummer = createDrummer(roundRandom('drums'), HIP_HOP_DRUMS);
  addDrums(builder, drumSections, drummer);
  addBass(builder, bassSections, chords, {
    channel: bassChannel,
    kicks: hitsOfGroove(drummer, 'kick', HIP_HOP_DRUMS),
    random: roundRandom('bass')
  });
}

function addDrums(builder, sections, drummer) {
  for (const { startBar, bars } of sections) {
    for (let bar = 0; bar < bars; bar++) {
      playDrumBar(builder, beatOf(startBar + bar), drummer.barAt(bar), DRUM_KIT);
    }
  }
}

/** One bassline for the whole song: a note with every kick of the groove, each with its own place in the chord. */
function addBass(builder, sections, timeline, { channel, kicks, random }) {
  // A chord begins on its root, whatever the line does after that.
  const tones = kicks.map(({ offset }) => (offset % beatOf(BARS_PER_CHORD) === 0 ? 0 : random.pick(BASS_TONES)));
  forEachRepeat(sections, GROOVE_BEATS, start => {
    kicks.forEach(({ offset, beats, velocity }, index) => {
      const beat = start + offset;
      const chord = chordAt(timeline, beat);
      const midi = rootInRange({ rootPc: chord.rootPc + chord.intervals[tones[index]] }, BASS_LOW);
      // Swing plays every second 16th late, but not the note after it.
      const delay = (offset / STEP_BEATS) % 2 === 1 ? builder.song.swing * MAX_SWING_BEATS : 0;
      const duration = (Math.min(beats, LONGEST_BASS_BEATS) - delay) * LOOP_SHARE;
      builder.note(channel, beat, midi, duration, velocity);
    });
  });
}
