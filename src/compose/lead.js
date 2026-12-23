/*
 * A lead hook: a short two-bar melody over the chord's own notes that comes in for a phrase now and then, each
 * time with another sound. It repeats itself, so that it is remembered, and its second pass ends differently.
 */

import { parsePattern } from '../music/notation.js';

const BEATS_PER_BAR = 4;
const STEP_BEATS = 0.25;
const HOOK_BARS = 2;
const PHRASE_BARS = 4;
const HOOK_BEATS = HOOK_BARS * BEATS_PER_BAR;
/** Two bars each, with rests long enough for the echoes to answer. */
const HOOK_RHYTHMS = [
  'X..x ..x. X... ....  X..x ..x. x.x. ....',
  '..X. .x.. X..x ....  ..X. .x.. X.x. x...',
  'X... ..x. ..X. ....  X... ..x. x..X ....',
  'x.xX ..x. .... ....  x.xX ..x. X..x ..x.',
  'X..x ..X. .x.. X...  .... ..x. X..x ....'
];
/** How far the melody moves between notes, counted in notes of the voiced chord. */
const MOVES = [-2, -1, -1, 0, 1, 1, 2];
/** The notes of the hook's end that the second pass replaces. */
const ANSWER_NOTES = 2;
/** A note is held until the next one, but no longer than this. */
const LONGEST_NOTE_BEATS = 1;
const NOTE_SHARE = 0.85;
const DEFAULT_CHANCE = 0.5;
const VELOCITY = 0.9;

/**
 * @param {object} builder
 * @param {object} options
 * @param {string[]} options.channels The lead sounds, which take turns phrase by phrase.
 * @param {Array<object>} options.sections The sections the lead may play in. It never opens one, and never plays
 *   two phrases in a row.
 * @param {(beat:number) => number[]} options.chordNotesAt The voiced chord at a beat, from low to high.
 * @param {object} options.random
 * @param {number} [options.chance] How likely a phrase that may have the lead gets it.
 */
export function addLead(builder, { channels, sections, chordNotesAt, random, chance = DEFAULT_CHANCE }) {
  const hook = createHook(random, chordNotesAt(0).length);
  const sounds = random.shuffle(channels);
  let phraseCount = 0;
  for (const section of sections) {
    let rested = false;
    for (let bar = section.startBar; bar + PHRASE_BARS <= section.endBar; bar += PHRASE_BARS) {
      const plays = rested && random.chance(chance);
      rested = !plays;
      if (plays) {
        const channel = sounds[phraseCount % sounds.length];
        const startBeat = bar * BEATS_PER_BAR;
        addHook(builder, { channel, startBeat, notes: hook.statement, chordNotesAt });
        addHook(builder, { channel, startBeat: startBeat + HOOK_BEATS, notes: hook.answer, chordNotesAt });
        phraseCount++;
      }
    }
  }
}

/** The melody as steps of the voiced chord: a statement, and an answer with another ending. */
function createHook(random, chordSize) {
  const hits = parsePattern(random.pick(HOOK_RHYTHMS));
  let position = random.int(0, chordSize - 1);
  const statement = hits.map((hit, index) => {
    position = moveWithin(position, random.pick(MOVES), chordSize);
    const nextStep = hits[index + 1]?.step ?? Infinity;
    const beats = Math.min(LONGEST_NOTE_BEATS, (nextStep - hit.step) * STEP_BEATS);
    return { offset: hit.step * STEP_BEATS, duration: beats * NOTE_SHARE, velocity: hit.velocity, position };
  });
  const answer = statement.map((note, index) => {
    const isEnding = index >= statement.length - ANSWER_NOTES;
    // Mirrored in the chord, a high ending is answered by a low one.
    return isEnding ? { ...note, position: chordSize - 1 - note.position } : note;
  });
  return { statement, answer };
}

/** Turns back at the ends of the chord instead of leaving it. */
function moveWithin(position, move, size) {
  const moved = position + move;
  return moved < 0 || moved >= size ? position - move : moved;
}

function addHook(builder, { channel, startBeat, notes, chordNotesAt }) {
  for (const { offset, duration, velocity, position } of notes) {
    const beat = startBeat + offset;
    builder.note(channel, beat, chordNotesAt(beat)[position], duration, velocity * VELOCITY);
  }
}
