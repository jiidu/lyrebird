/*
 * A lead hook: a short melody that is easy to follow and comes in for a phrase now and then, each time with
 * another sound. It is put together from shapes chosen by hand rather than from free chance:
 *   - three notes at a time, with silence after them, and only small steps from one to the next;
 *   - a statement that ends openly and an answer that begins the same way but comes to rest;
 *   - every note belongs to the chord, and the seventh and off-beat entries keep it from sounding like a nursery rhyme.
 */

import { chordAt } from './harmony.js';
import { parsePattern } from '../music/notation.js';
import { mod } from '../core/units.js';

const BEATS_PER_BAR = 4;
const SEMITONES_PER_OCTAVE = 12;
const STEPS_PER_BAR = 16;
/** Two bars with three notes: two that state the idea and one that is held to end it. */
const RHYTHMS = [
  'X... ..x. .... ....  X... .... .... ....',
  'X..x .... .... ....  X... .... .... ....',
  '..X. ..x. .... ....  X... .... .... ....',
  'X... .... x... ....  X... .... .... ....'
];
/** The places of a chord's notes among its intervals. */
const [ROOT, THIRD, FIFTH, SEVENTH] = [0, 1, 2, 3];
/** The characters a hook can have: which notes of the chord it is made of. */
export const HOOK_MOODS = {
  /** Around the third, the note that makes a chord sound happy or sad. */
  tender: {
    openings: [
      [FIFTH, THIRD],
      [THIRD, FIFTH],
      [ROOT, THIRD],
      [THIRD, THIRD]
    ],
    openEndings: [FIFTH, SEVENTH],
    restfulEndings: [ROOT, THIRD]
  },
  /** Without the third: bare and hypnotic, more a signal than a tune, so that it bears repeating. */
  bare: {
    openings: [
      [ROOT, ROOT],
      [FIFTH, FIFTH],
      [ROOT, SEVENTH],
      [SEVENTH, SEVENTH]
    ],
    openEndings: [FIFTH, SEVENTH],
    restfulEndings: [ROOT]
  }
};
/** E4 to A5: above the chords, but never shrill. */
const DEFAULT_RANGE = { low: 64, high: 81 };
const NOTE_SHARE = 0.85;
/** The last note rings on for this many steps. */
const LAST_NOTE_STEPS = 8;
const DEFAULT_CHANCE = 0.5;
const VELOCITY = 0.9;
/** A 16th note at techno's tempo. */
const DEFAULT_STEP_BEATS = 0.25;
/** Bars of the hook in its own steps: a statement and an answer, two bars each. */
const HOOK_PATTERN_BARS = 4;

/**
 * @param {object} random
 * @param {number} [stepBeats] How long a step of the rhythm is: longer at fast tempos, so that the tune stays calm.
 * @param {object} [mood] One of HOOK_MOODS.
 * @returns {{bars:number, notes:Array<object>}} The melody as notes of whatever chord sounds when it is played.
 */
export function createHook(random, stepBeats = DEFAULT_STEP_BEATS, mood = HOOK_MOODS.tender) {
  const rhythm = parsePattern(random.pick(RHYTHMS));
  const opening = random.pick(mood.openings);
  const halves = [random.pick(mood.openEndings), random.pick(mood.restfulEndings)].map(ending => [...opening, ending]);
  const notes = halves.flatMap((tones, half) =>
    rhythm.map(({ step, velocity }, index) => {
      const nextStep = rhythm[index + 1]?.step ?? step + LAST_NOTE_STEPS;
      return {
        offset: (half * 2 * STEPS_PER_BAR + step) * stepBeats,
        duration: Math.min(LAST_NOTE_STEPS, nextStep - step) * stepBeats * NOTE_SHARE,
        velocity: velocity * VELOCITY,
        tone: tones[index]
      };
    })
  );
  return { bars: (HOOK_PATTERN_BARS * STEPS_PER_BAR * stepBeats) / BEATS_PER_BAR, notes };
}

/**
 * Plays the hook once over seventh chords, in the octaves that make it move as little as possible. range is the lowest
 * and the highest note it may use, at least an octave apart.
 */
export function addHook(builder, { hook, channel, startBar, timeline, level = 1, range = DEFAULT_RANGE }) {
  const beats = hook.notes.map(({ offset }) => startBar * BEATS_PER_BAR + offset);
  const pitches = smoothestMelody(
    hook.notes.map(({ tone }, index) => {
      const chord = chordAt(timeline, beats[index]);
      return notesInRange(chord.rootPc + chord.intervals[tone], range);
    })
  );
  hook.notes.forEach(({ duration, velocity }, index) => {
    builder.note(channel, beats[index], pitches[index], duration, velocity * level);
  });
}

/** Every note of a pitch class within the range of the melody. */
function notesInRange(pitchClass, { low, high }) {
  const lowest = low + mod(pitchClass - low, SEMITONES_PER_OCTAVE);
  return [lowest, lowest + SEMITONES_PER_OCTAVE].filter(midi => midi <= high);
}

/**
 * Picks one of the choices for each note so that the squares of the steps add up to the least: two small steps
 * are easier to follow than one leap.
 * @param {number[][]} choicesPerNote
 */
function smoothestMelody(choicesPerNote) {
  let melodies = choicesPerNote[0].map(midi => ({ cost: 0, notes: [midi] }));
  for (const choices of choicesPerNote.slice(1)) {
    melodies = choices.map(midi => {
      const continued = melodies.map(({ cost, notes }) => ({
        cost: cost + (midi - notes.at(-1)) ** 2,
        notes: [...notes, midi]
      }));
      return cheapest(continued);
    });
  }
  return cheapest(melodies).notes;
}

function cheapest(melodies) {
  return melodies.reduce((best, melody) => (melody.cost < best.cost ? melody : best));
}

/**
 * Lets the hook visit some phrases of the sections.
 * @param {object} builder
 * @param {object} options
 * @param {{bars:number, notes:Array<object>}} options.hook From createHook.
 * @param {string[]} options.channels The lead sounds, which take turns phrase by phrase.
 * @param {Array<object>} options.sections The sections the lead may play in. It never opens one, and never plays
 *   two phrases in a row.
 * @param {Array<object>} options.timeline Seventh chords.
 * @param {object} options.random
 * @param {number} [options.chance] How likely a phrase that may have the lead gets it.
 * @param {{low:number, high:number}} [options.range] The lowest and the highest note.
 * @returns {(bar:number) => boolean} Whether the lead plays in a bar, so that other parts can make room for it.
 */
export function addLead(builder, { hook, channels, sections, timeline, random, chance = DEFAULT_CHANCE, range }) {
  const sounds = random.shuffle(channels);
  const leadBars = new Set();
  let phraseCount = 0;
  for (const section of sections) {
    let rested = false;
    for (let startBar = section.startBar; startBar + hook.bars <= section.endBar; startBar += hook.bars) {
      const plays = rested && random.chance(chance);
      rested = !plays;
      if (plays) {
        addHook(builder, { hook, channel: sounds[phraseCount % sounds.length], startBar, timeline, range });
        phraseCount++;
        for (let bar = startBar; bar < startBar + hook.bars; bar++) {
          leadBars.add(bar);
        }
      }
    }
  }
  return bar => leadBars.has(bar);
}
