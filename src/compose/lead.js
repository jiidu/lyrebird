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
const SYNCOPATED_RHYTHMS = [
  'X... ..x. .... ....  X... .... .... ....',
  'X..x .... .... ....  X... .... .... ....',
  '..X. ..x. .... ....  X... .... .... ....',
  'X... .... x... ....  X... .... .... ....',
  '..X. .... x... ....  X... .... .... ....',
  'X... .... .... ..x.  X... .... .... ....',
  'X..x .... .... ....  ..X. .... .... ....'
];
/** On the beat, for tied notes: calm enough to follow over a busy bassline. */
const EVEN_RHYTHMS = [
  'X... .... x... ....  X... .... .... ....',
  'X... .... .... x...  X... .... .... ....',
  'X... .... ..x. ....  X... .... .... ....'
];
/** Three tied notes as well, but the line may also start late, hurry over its beginning or end off the beat. */
const DRIFTING_RHYTHMS = [
  ...EVEN_RHYTHMS,
  'X... x... .... ....  X... .... .... ....',
  'X... ..x. .... ....  X... .... .... ....',
  'X..x .... .... ....  X... .... .... ....',
  '..X. .... x... ....  X... .... .... ....',
  '.... X... .... x...  X... .... .... ....',
  'X... .... .... x...  ..X. .... .... ....'
];
/** Four notes in two bars, only on eighths, so that they can swing. */
const LYRICAL_RHYTHMS = [
  'X... ..x. x... ....  X... .... .... ....',
  'X.x. ..x. .... ....  X... .... .... ....',
  '..X. x... ..x. ....  X... .... .... ....',
  'X... x.x. .... ....  ..X. .... .... ....',
  'X... .... x.x. ....  X... .... .... ....',
  '.... X.x. x... ....  X... .... .... ....'
];
/** Three or four notes in two bars: enough to carry a whole section, still few enough to follow at once. */
const ANTHEM_RHYTHMS = [
  'X... x... x... ....  X... .... .... ....',
  'X..x ..x. .... ....  X... .... .... ....',
  'X... ..x. x... ....  X... .... .... ....',
  'X... .... x..x ....  X... .... .... ....',
  '..X. x... x... ....  X... .... .... ....',
  'X... x... .... x...  X... .... .... ....',
  'X... .... x... ....  X... .... .... ....',
  'X..x .... .... ....  X... .... .... ....'
];
/** On the beat, like the even ones, but the line may also hurry over its beginning or start late. */
const STEADY_RHYTHMS = [
  ...EVEN_RHYTHMS,
  'X... x... .... ....  X... .... .... ....',
  '.... X... .... x...  X... .... .... ....'
];
/** The places of a chord's notes among its intervals. */
const [ROOT, THIRD, FIFTH, SEVENTH] = [0, 1, 2, 3];
/** Leaves the root and comes home to it, dark and calm, with many ways to begin and to end. */
const HYPNOTIC_MOOD = {
  isAroundRoot: true,
  rhythms: DRIFTING_RHYTHMS,
  openings: [
    [ROOT, THIRD],
    [ROOT, SEVENTH],
    [ROOT, FIFTH],
    [ROOT, ROOT],
    [THIRD, ROOT],
    [THIRD, SEVENTH],
    [FIFTH, THIRD],
    [FIFTH, SEVENTH],
    [SEVENTH, ROOT]
  ],
  openEndings: [FIFTH, SEVENTH],
  restfulEndings: [ROOT, THIRD]
};
/** The characters a hook can have: its rhythms, and which notes of the chord it is made of. */
export const HOOK_MOODS = {
  /** Off the beat and around the seventh, which gives an edge that a tune on the third would not have. */
  restless: {
    rhythms: SYNCOPATED_RHYTHMS,
    openings: [
      [FIFTH, SEVENTH],
      [SEVENTH, FIFTH],
      [ROOT, SEVENTH],
      [SEVENTH, ROOT],
      [FIFTH, ROOT],
      [THIRD, SEVENTH],
      [ROOT, FIFTH]
    ],
    openEndings: [FIFTH, SEVENTH],
    restfulEndings: [ROOT, THIRD]
  },
  hypnotic: HYPNOTIC_MOOD,
  /** Steadier, and it always ends on the root, for tunes where each repeat carries on from the last note. */
  grounded: { ...HYPNOTIC_MOOD, rhythms: STEADY_RHYTHMS, restfulEndings: [ROOT] },
  /** The theme of a small band: a line that goes somewhere and may rest on the seventh on its way. */
  lyrical: {
    rhythms: LYRICAL_RHYTHMS,
    openings: [
      [FIFTH, THIRD, ROOT],
      [THIRD, FIFTH, SEVENTH],
      [ROOT, THIRD, FIFTH],
      [SEVENTH, FIFTH, THIRD],
      [THIRD, ROOT, THIRD],
      [FIFTH, SEVENTH, FIFTH],
      [FIFTH, FIFTH, THIRD]
    ],
    openEndings: [THIRD, FIFTH, SEVENTH],
    restfulEndings: [ROOT, THIRD]
  },
  /** The tune of a whole section: it keeps to the root and the seventh, as broken triads sound naive. */
  anthem: {
    rhythms: ANTHEM_RHYTHMS,
    openings: [
      [ROOT, SEVENTH, ROOT],
      [ROOT, ROOT, SEVENTH],
      [ROOT, THIRD, ROOT],
      [ROOT, ROOT, THIRD],
      [FIFTH, SEVENTH, ROOT],
      [FIFTH, FIFTH, SEVENTH],
      [SEVENTH, ROOT, SEVENTH],
      [THIRD, ROOT, SEVENTH]
    ],
    openEndings: [FIFTH, SEVENTH],
    restfulEndings: [ROOT]
  }
};
/** D4. */
const DEFAULT_CENTER = 62;
/** E4 to F5: above the chords, but never shrill. Listeners turned down the songs whose lead went higher. */
const DEFAULT_RANGE = { low: 64, high: 77 };
/** What it costs a smooth melody to repeat a note, as the square of a step: about as much as to move by a third. */
const REPEAT_COST = 9;
const NOTE_SHARE = 0.85;
/** The last note rings on for this many steps. */
const LAST_NOTE_STEPS = 8;
/** Tied notes reach the next one, and the last one of a half rings almost until the other half. */
const LEGATO_SHARE = 1;
const LEGATO_LAST_NOTE_STEPS = 14;
/** How many notes of the statement a developed answer begins with. */
const KNOWN_NOTES = 2;
const DEFAULT_CHANCE = 0.5;
const VELOCITY = 0.9;
/** A 16th note at techno's tempo. */
const DEFAULT_STEP_BEATS = 0.25;
/** Bars of the hook in its own steps: a statement and an answer, two bars each. */
const HOOK_PATTERN_BARS = 4;

/**
 * @param {object} random
 * @param {object} [options]
 * @param {number} [options.stepBeats] How long a step of the rhythm is: longer at fast tempos, so that the tune stays calm.
 * @param {object} [options.mood] One of HOOK_MOODS.
 * @param {boolean} [options.isLegato] Ties every note to the next one; otherwise long notes leave a silence behind.
 * @param {boolean} [options.develops] The answer goes on with a new idea after its first notes, instead of repeating the
 *   rhythm of the statement.
 * @returns {{bars:number, notes:Array<object>}} The melody as notes of whatever chord sounds when it is played.
 */
export function createHook(
  random,
  { stepBeats = DEFAULT_STEP_BEATS, mood = HOOK_MOODS.restless, isLegato = false, develops = false } = {}
) {
  const rhythm = parsePattern(random.pick(mood.rhythms));
  const opening = random.pick(mood.openings);
  const [openEnding, restfulEnding] = [random.pick(mood.openEndings), random.pick(mood.restfulEndings)];
  const line = opening.slice(0, rhythm.length - 1);
  const statement = { rhythm, tones: [...line, openEnding] };
  const answer = develops
    ? developedAnswer(random, mood, { rhythm, opening: line, ending: restfulEnding })
    : { rhythm, tones: [...line, restfulEnding] };
  const lastNoteSteps = isLegato ? LEGATO_LAST_NOTE_STEPS : LAST_NOTE_STEPS;
  const share = isLegato ? LEGATO_SHARE : NOTE_SHARE;
  const notes = [statement, answer].flatMap(({ rhythm: hits, tones }, half) =>
    hits.map(({ step, velocity }, index) => {
      const nextStep = hits[index + 1]?.step ?? 2 * STEPS_PER_BAR;
      return {
        offset: (half * 2 * STEPS_PER_BAR + step) * stepBeats,
        duration: Math.min(lastNoteSteps, nextStep - step) * stepBeats * share,
        velocity: velocity * VELOCITY,
        tone: tones[index]
      };
    })
  );
  return {
    bars: (HOOK_PATTERN_BARS * STEPS_PER_BAR * stepBeats) / BEATS_PER_BAR,
    notes,
    isAroundRoot: mood.isAroundRoot ?? false
  };
}

/** Begins with the first notes of the statement, so that it is known again, and goes on with another rhythm and line. */
function developedAnswer(random, mood, { rhythm, opening, ending }) {
  const known = rhythm.slice(0, KNOWN_NOTES);
  const newHits = parsePattern(random.pick(mood.rhythms)).filter(({ step }) => step > known.at(-1).step);
  const newOpening = random.pick(mood.openings);
  const newTones = newHits.map((_, index) => newOpening[index % newOpening.length]);
  return {
    rhythm: [...known, ...newHits],
    tones: [...opening.slice(0, KNOWN_NOTES), ...newTones.slice(0, -1), ending]
  };
}

/**
 * Plays the hook once over seventh chords.
 * @param {number} [options.center] For a hook around the root: the note that the root is placed closest to.
 * @param {number} [options.highest] A hook around the root that goes above this note is played an octave lower.
 * @param {{low:number, high:number}} [options.range] An octave or more to choose the notes from. It takes the place of
 *   center and highest, and keeps the steps small when the chord changes within the hook.
 * @param {number} [options.otherNoteCost] With a range: lets another note of the chord take the place of a written one
 *   that is only reached by a leap. It is the square of the steps, in semitones, that the change has to save.
 * @returns {number} The last note, so that the next hook can carry on from there.
 */
export function addHook(
  builder,
  { hook, channel, startBar, timeline, level = 1, center = DEFAULT_CENTER, highest = Infinity, range, otherNoteCost }
) {
  const beats = hook.notes.map(({ offset }) => startBar * BEATS_PER_BAR + offset);
  const tones = hook.notes.map(({ tone }, index) => ({ tone, chord: chordAt(timeline, beats[index]) }));
  const pitches =
    hook.isAroundRoot && !range
      ? noHigherThan(
          highest,
          tones.map(note => pitchAroundRoot(note, center))
        )
      : smoothestMelody(
          tones.map(note => choicesFor(note, range ?? DEFAULT_RANGE, otherNoteCost)),
          otherNoteCost === undefined ? 0 : REPEAT_COST
        );
  hook.notes.forEach(({ duration, velocity }, index) => {
    builder.note(channel, beats[index], pitches[index], duration, velocity * level);
  });
  return pitches.at(-1);
}

function noHigherThan(highest, pitches) {
  return Math.max(...pitches) > highest ? pitches.map(midi => midi - SEMITONES_PER_OCTAVE) : pitches;
}

/** The chord's notes gathered around its root, so that each of them is always in the same octave. */
function pitchAroundRoot({ chord, tone }, center) {
  const root = nearestNote(chord.rootPc, center);
  return nearestNote(chord.rootPc + chord.intervals[tone], root);
}

/** The note of a pitch class that is closest to a target note. */
function nearestNote(pitchClass, target) {
  const lowest = target - SEMITONES_PER_OCTAVE / 2;
  return lowest + mod(pitchClass - lowest, SEMITONES_PER_OCTAVE);
}

/** Every note of a pitch class within the range of the melody. */
function notesInRange(pitchClass, { low, high }) {
  const lowest = low + mod(pitchClass - low, SEMITONES_PER_OCTAVE);
  return [lowest, lowest + SEMITONES_PER_OCTAVE].filter(midi => midi <= high);
}

/** The notes that may play a tone of a chord: the tone itself, and at a cost the other notes of the chord. */
function choicesFor({ chord, tone }, range, otherNoteCost) {
  const tones = otherNoteCost === undefined ? [tone] : chord.intervals.keys();
  return [...tones].flatMap(place =>
    notesInRange(chord.rootPc + chord.intervals[place], range).map(midi => ({
      midi,
      cost: place === tone ? 0 : otherNoteCost
    }))
  );
}

/**
 * Picks one of the choices for each note so that the squares of the steps add up to the least: two small steps
 * are easier to follow than one leap.
 * @param {Array<Array<{midi:number, cost:number}>>} choicesPerNote
 * @param {number} repeatCost What it costs to play the same note again.
 */
function smoothestMelody(choicesPerNote, repeatCost) {
  const stepCost = (from, to) => (from === to ? repeatCost : (to - from) ** 2);
  let melodies = choicesPerNote[0].map(({ midi, cost }) => ({ cost, notes: [midi] }));
  for (const choices of choicesPerNote.slice(1)) {
    melodies = choices.map(({ midi, cost: ownCost }) => {
      const continued = melodies.map(({ cost, notes }) => ({
        cost: cost + ownCost + stepCost(notes.at(-1), midi),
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
 * @param {number} [options.repeats] How many times in a row a visit plays the hook.
 * @param {number} [options.center] See addHook.
 * @param {number} [options.highest] See addHook.
 * @param {{low:number, high:number}} [options.range] See addHook.
 * @returns {(bar:number) => boolean} Whether the lead plays in a bar, so that other parts can make room for it.
 */
export function addLead(
  builder,
  { hook, channels, sections, timeline, random, chance = DEFAULT_CHANCE, repeats = 1, center, highest, range }
) {
  const sounds = random.shuffle(channels);
  const leadBars = new Set();
  let phraseCount = 0;
  for (const section of sections) {
    let rested = false;
    const phraseBars = hook.bars * repeats;
    for (let startBar = section.startBar; startBar + phraseBars <= section.endBar; startBar += phraseBars) {
      const plays = rested && random.chance(chance);
      rested = !plays;
      if (plays) {
        const channel = sounds[phraseCount % sounds.length];
        let nearby = center;
        for (let bar = startBar; bar < startBar + phraseBars; bar += hook.bars) {
          nearby = addHook(builder, { hook, channel, startBar: bar, timeline, center: nearby, highest, range });
        }
        for (let bar = startBar; bar < startBar + phraseBars; bar++) {
          leadBars.add(bar);
        }
        phraseCount++;
      }
    }
  }
  return bar => leadBars.has(bar);
}
