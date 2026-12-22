/*
 * Builds song data. A song is plain JSON-friendly data, so it can be generated, saved, edited by hand
 * or sent over the network:
 * {
 *   title, bpm, beatsPerBar, lengthBeats, loopStartBeat,
 *   reverb: 'hall', longReverb: 'cavern' (optional second reverb), delay: { beats: 0.75, feedback: 0.35 },
 *   channels: { name: { instrument, volume, pan, reverb, delay, sidechain, sidechainSource, ... } },
 *   events: [{ beat, channel, midi, duration (beats), velocity, glideFrom?, glide?, cutoffScale?,
 *     decayScale?, wave?, pitch?, gate?, arpRate? }],
 *     glideFrom is the MIDI note a synth slides from and glide how long that takes, in seconds.
 *     decayScale multiplies the synth's filter decay, and wave replaces its first oscillator's wave.
 *     cutoffScale multiplies a synth's filter cutoff for that note: the knob turned during a filter sweep.
 *     pitch re-tunes a drum hit by semitones, higher and shorter or lower and longer, like a sampled break.
 *     gate tells displays how much of its full length a note was cut to (duration already includes it);
 *     arpRate tells them the notes per beat of an arpeggio.
 *   automation: [{ beat, channel, param, value, rampBeats }],
 *   markers: [{ beat, name }]
 * }
 */

import { noteToMidi } from '../core/theory.js';
import { createRandom } from '../core/random.js';
import { channelSetting } from '../mix/channel.js';
import { parseNotes, parsePattern, PATTERN_STEPS_PER_BEAT, patternLength } from './notation.js';

/** Swing delays every second 16th note by up to a third of a 16th (full swing is a triplet feel). */
const MAX_SWING_BEATS = 1 / PATTERN_STEPS_PER_BEAT / 3;
/** Beat positions closer than this are treated as the same grid position. */
const GRID_TOLERANCE = 1e-6;

export class SongBuilder {
  /**
   * @param {object} options
   * @param {string} [options.title]
   * @param {number} options.bpm
   * @param {number} [options.beatsPerBar]
   * @param {number} [options.swing] 0 straight … 1 triplet shuffle, applied to channels without straight: true.
   * @param {string|object} [options.reverb] Reverb preset for the song's reverb bus.
   * @param {string|object|null} [options.longReverb] A second, longer reverb that channels send to with longReverb.
   * @param {{beats:number, feedback:number}} [options.delay] Tempo-synced delay bus.
   * @param {number|string} [options.seed] Seed for humanization.
   * @param {'ps1'|'ps2'|null} [options.era] Colours the whole mix like the console's sound chip (see music/tone.js).
   */
  constructor({
    title = 'Untitled',
    bpm,
    beatsPerBar = 4,
    swing = 0,
    reverb = 'hall',
    longReverb = null,
    delay = { beats: 0.75, feedback: 0.35 },
    seed = 1,
    era = null
  }) {
    if (!(bpm > 0)) {
      throw new Error('A song needs a positive bpm');
    }
    this.song = {
      title,
      bpm,
      beatsPerBar,
      swing,
      reverb,
      longReverb,
      delay,
      era,
      channels: {},
      events: [],
      automation: [],
      markers: []
    };
    this.random = createRandom(seed);
  }

  barToBeat(bar) {
    return bar * this.song.beatsPerBar;
  }

  /** Adds a mixer channel. See mix/channel.js for the settings; humanize (beats) adds timing looseness. */
  channel(name, config) {
    if (!config?.instrument) {
      throw new Error(`Channel ${name} needs an instrument`);
    }
    this.song.channels[name] = config;
    return this;
  }

  note(channel, beat, note, duration, velocity = 0.8, extra = {}) {
    this.requireChannel(channel);
    this.song.events.push({ beat, channel, midi: noteToMidi(note), duration, velocity, ...extra });
    return this;
  }

  /** Several notes at once. strum (beats) spreads them out like a hand on a harp or guitar. */
  chord(channel, beat, notes, duration, velocity = 0.7, { strum = 0 } = {}) {
    notes.forEach((note, index) => this.note(channel, beat + index * strum, note, duration - index * strum, velocity));
    return this;
  }

  /** Adds notes written in the text notation of music/notation.js, starting at beat. */
  sequence(channel, beat, text, velocity = 0.8) {
    for (const event of parseNotes(text)) {
      for (const midi of event.midis) {
        this.note(channel, beat + event.beat, midi, event.duration, velocity);
      }
    }
    return this;
  }

  /**
   * Adds a drum pattern string (one character per 16th, see parsePattern) starting at beat, repeated
   * for the given number of bars. note sets the pitch for pitched drums such as toms; extra adds event
   * fields to every hit, such as pitch for a re-tuned break.
   */
  pattern(channel, beat, pattern, { bars = 1, note = 60, velocity = 1, duration = 0.25, extra = {} } = {}) {
    const hits = parsePattern(pattern);
    const steps = patternLength(pattern);
    const patternBeats = steps / PATTERN_STEPS_PER_BEAT;
    const totalBeats = bars * this.song.beatsPerBar;
    for (let offset = 0; offset < totalBeats - GRID_TOLERANCE; offset += patternBeats) {
      for (const hit of hits) {
        const hitBeat = offset + hit.step / PATTERN_STEPS_PER_BEAT;
        if (hitBeat < totalBeats - GRID_TOLERANCE) {
          this.note(channel, beat + hitBeat, note, duration, hit.velocity * velocity, extra);
        }
      }
    }
    return this;
  }

  /** Moves a channel parameter (cutoff, highpass, volume, pan, reverb, longReverb, delay, or an insert's type for its mix) to value over rampBeats. */
  automate(channel, beat, param, value, rampBeats = 0) {
    this.requireChannel(channel);
    this.song.automation.push({ beat, channel, param, value, rampBeats });
    return this;
  }

  /** The channel's own value of a parameter, before any automation. */
  channelSetting(channel, param) {
    this.requireChannel(channel);
    return channelSetting(this.song.channels[channel], param);
  }

  /** Names a point in the song (a section start), reported to the game as playback passes it. */
  marker(beat, name) {
    this.song.markers.push({ beat, name });
    return this;
  }

  requireChannel(channel) {
    if (!this.song.channels[channel]) {
      throw new Error(`Unknown channel: ${channel}. Add it with channel() first.`);
    }
  }

  /**
   * Finishes the song: applies swing and humanization, sorts everything by time.
   * @param {{lengthBeats:number, loopStartBeat?:number|null}} options loopStartBeat null plays once.
   */
  build({ lengthBeats, loopStartBeat = 0 }) {
    const song = this.song;
    const byBeat = (first, second) => first.beat - second.beat;
    const events = song.events
      .filter(event => event.beat < lengthBeats)
      .map(event => this.groove(event))
      .sort(byBeat);
    return {
      ...song,
      lengthBeats,
      loopStartBeat,
      events,
      automation: [...song.automation].sort(byBeat),
      markers: [...song.markers].sort(byBeat)
    };
  }

  groove(event) {
    const channel = this.song.channels[event.channel];
    let beat = event.beat;
    if (this.song.swing > 0 && !channel.straight) {
      const step = Math.round(beat * PATTERN_STEPS_PER_BEAT);
      const onGrid = Math.abs(step / PATTERN_STEPS_PER_BEAT - beat) < GRID_TOLERANCE;
      if (onGrid && step % 2 === 1) {
        beat += this.song.swing * MAX_SWING_BEATS;
      }
    }
    if (channel.humanize) {
      beat += this.random.float(-channel.humanize, channel.humanize);
    }
    return { ...event, beat: Math.max(0, beat) };
  }
}
