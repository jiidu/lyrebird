/* Arrangement helpers shared by the genre generators: sections, bass roots and drum rolls. */

import { createKey } from '../core/theory.js';
import { createRandom } from '../core/random.js';
import { mod } from '../core/units.js';
import { chordTimeline, chordAt } from './harmony.js';
import { SongBuilder } from '../music/song-builder.js';

/**
 * Lays sections out one after another.
 * @param {Array<{name:string, bars:number}>} list
 * @returns {{sections: Array<{name:string, bars:number, startBar:number, endBar:number}>, totalBars:number}}
 */
export function layoutSections(list) {
  let bar = 0;
  const sections = list.map(section => {
    const placed = { ...section, startBar: bar, endBar: bar + section.bars };
    bar += section.bars;
    return placed;
  });
  return { sections, totalBars: bar };
}

/** The sections whose name is in names. */
export function sectionsNamed(sections, ...names) {
  return sections.filter(section => names.includes(section.name));
}

/** Repeats a progression to fill the given number of bars. */
export function repeatProgression(romans, totalBars, barsPerChord) {
  const count = Math.ceil(totalBars / barsPerChord);
  return Array.from({ length: count }, (_, index) => romans[index % romans.length]);
}

/** The chord root as a MIDI note inside [low, low + 11]: a bass note in a fixed register. */
export function rootInRange(chord, low) {
  return low + mod(chord.rootPc - low, 12);
}

/** Adds a list of notes to a builder channel. */
export function addNotes(builder, channel, notes, { velocityScale = 1, octave = 0 } = {}) {
  for (const note of notes) {
    builder.note(
      channel,
      note.beat,
      note.midi + octave * 12,
      note.duration,
      Math.min(1, note.velocity * velocityScale),
      note.glideFrom !== undefined ? { glideFrom: note.glideFrom } : {}
    );
  }
}

/** The stages of a rising roll: up to this share of its length, one hit every so many beats. */
const RISING_ROLL_STAGES = [
  { until: 0.5, spacing: 0.5 },
  { until: 0.875, spacing: 0.25 },
  { until: 1, spacing: 0.125 }
];
/** How far the drum is tuned from the first hit to the last, in semitones. */
const RISING_ROLL_PITCHES = [-4, 9];
const RISING_ROLL_VELOCITIES = [0.2, 1];

/**
 * The 90s rave build-up: a snare roll that gets denser, louder and higher until the next section hits.
 * Every hit is re-tuned, as producers did by turning a sampler's pitch while the roll ran.
 */
export function addRisingRoll(builder, channel, startBeat, lengthBeats) {
  const [fromPitch, toPitch] = RISING_ROLL_PITCHES;
  const [fromVelocity, toVelocity] = RISING_ROLL_VELOCITIES;
  let offset = 0;
  while (offset < lengthBeats) {
    const progress = offset / lengthBeats;
    const { spacing } = RISING_ROLL_STAGES.find(stage => progress < stage.until);
    const velocity = fromVelocity + (toVelocity - fromVelocity) * progress;
    builder.note(channel, startBeat + offset, 60, spacing, velocity, {
      pitch: fromPitch + (toPitch - fromPitch) * progress
    });
    offset += spacing;
  }
}

/** Resolves the options every genre accepts: seed, key, mode and bpm. */
export function resolveGenreOptions(options, defaults) {
  const seed = options.seed ?? Math.floor(Math.random() * 1e9);
  const random = createRandom(`${defaults.genre}:${seed}`);
  const tonic = options.key ?? random.pick(defaults.keys);
  const mode = options.mode ?? (Array.isArray(defaults.mode) ? random.pick(defaults.mode) : defaults.mode);
  const bpm = options.bpm ?? random.pick(defaults.tempos);
  return { seed, random, key: createKey(tonic, mode), bpm };
}

/**
 * The common start of a genre generator: options, sections, a looping chord progression, a builder
 * with the channels and section markers.
 * @param {object} options The caller's options: seed, key, mode, bpm, era.
 * @param {object} spec
 * @param {string} spec.genre
 * @param {string} spec.title
 * @param {string[]} spec.keys Tonics to choose from.
 * @param {string|string[]} spec.mode
 * @param {number[]} spec.tempos
 * @param {Array<{name:string, bars:number}>} spec.form
 * @param {string[][]|((key:object) => string[][])} spec.progressions
 * @param {number} spec.barsPerChord
 * @param {object|((random:object) => object)} spec.channels
 * @param {string} [spec.reverb]
 * @param {string} [spec.longReverb]
 * @param {object} [spec.delay]
 * @param {number} [spec.swing]
 */
export function startGenreSong(options, spec) {
  const { seed, random, key, bpm } = resolveGenreOptions(options, spec);
  const beatsPerBar = 4;
  const { sections, totalBars } = layoutSections(spec.form);
  const progressions = typeof spec.progressions === 'function' ? spec.progressions(key) : spec.progressions;
  // Each round of an endless song moves on to the next progression, starting from the seed's own.
  const firstProgression = progressions.indexOf(random.pick(progressions));
  const progression = progressions[(firstProgression + (spec.round ?? 0)) % progressions.length];
  const romans = repeatProgression(progression, totalBars, spec.barsPerChord);
  const timeline = chordTimeline(key, romans, { beatsPerChord: spec.barsPerChord * beatsPerBar });
  const builder = new SongBuilder({
    title: `${spec.title} ${seed}`,
    bpm,
    beatsPerBar,
    seed,
    swing: spec.swing ?? 0,
    reverb: spec.reverb ?? 'hall',
    longReverb: spec.longReverb ?? null,
    delay: spec.delay,
    era: options.era ?? null
  });
  const channels = typeof spec.channels === 'function' ? spec.channels(random) : spec.channels;
  for (const [name, config] of Object.entries(channels)) {
    builder.channel(name, config);
  }
  const beatOf = bar => bar * beatsPerBar;
  for (const section of sections) {
    builder.marker(beatOf(section.startBar), section.name);
  }
  return {
    seed,
    random,
    key,
    bpm,
    sections,
    totalBars,
    romans,
    timeline,
    builder,
    beatOf,
    /** The first section with this name. */
    section: name => sectionsNamed(sections, name)[0],
    /** Builds the song, looping back to the start of the named section (or the whole song). */
    finish(loopSection) {
      const loopStartBeat = loopSection ? beatOf(sectionsNamed(sections, loopSection)[0].startBar) : 0;
      return builder.build({ lengthBeats: totalBars * beatsPerBar, loopStartBeat });
    }
  };
}

/** Off-16th positions in a beat and their velocities for the techno rumble. */
const RUMBLE_STEPS = [
  [0.25, 0.6],
  [0.5, 0.8],
  [0.75, 0.7]
];

/**
 * The techno rumble: short sub notes on the three 16ths after every kick, on the chord root. Ducked hard
 * by the kick through the sidechain, it breathes around it.
 * @param {Array<{startBar:number, endBar:number}>} parts The bar ranges to play in.
 */
export function addRumble(builder, channel, parts, timeline, low, beatsPerBar = 4) {
  for (const part of parts) {
    for (let beat = part.startBar * beatsPerBar; beat < part.endBar * beatsPerBar; beat++) {
      const root = rootInRange(chordAt(timeline, beat), low);
      for (const [offset, velocity] of RUMBLE_STEPS) {
        builder.note(channel, beat + offset, root, 0.24, velocity);
      }
    }
  }
}

/** The voiced chords that start inside a section. */
export function chordsIn(voiced, section, beatsPerBar = 4) {
  return voiced.filter(
    entry => entry.beat >= section.startBar * beatsPerBar && entry.beat < section.endBar * beatsPerBar
  );
}
