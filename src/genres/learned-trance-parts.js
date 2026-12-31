/*
 * What the trance and the psychedelic trance that real tracks have taught have in common, besides what they share with the
 * ones made by hand (see trance-parts.js): learned drums, a sequence in a learned rhythm, and parts without the kick at the
 * beginning and the end of a song.
 */

import { chordsIn, formByTurns, rootInRange, sectionsNamed } from '../compose/arrangement.js';
import { chordAt, voiceTimeline } from '../compose/harmony.js';
import {
  addLearnedHats,
  addLearnedPercussion,
  createLearnedRhythm,
  learnedVelocities
} from '../compose/learned-beats.js';
import { ARPEGGIO_FIGURES, CLUB_KICK, SHORT_FORMS } from './trance-parts.js';

const BEATS_PER_BAR = 4;
const STEP_BEATS = 0.25;
const SEMITONES_PER_OCTAVE = 12;

/** The parts that the kick, and everything that goes with it, leaves out. */
const BEATLESS = ['opening', 'breakdown', 'ending'];
/** The parts before the first kick and after the last one, which have no melody. */
const EDGES = ['opening', 'ending'];
const FOR_MIXING = ['intro', 'outro'];

const KICK_STEPS = [0, 4, 8, 12];
/**
 * About one beat and a half in 16 bars has no kick in the tracks: the first quartile is 0.8 and the third 3. That they
 * fall at the end of a phrase is the custom of the genre, not a measurement.
 */
const KICK_PHRASE_BARS = 16;
const MISSING_KICKS = [1, 1, 1, 2, 3];
/** In the tracks the hats are far below their usual level when the kick has just come in. */
const HATS_ENTER_AT = 0.5;
/** They often come back later than the kick after a break as well. */
const LATE_HATS_BARS = 8;
const PERCUSSION_SOFT = 0.35;
const EDGE_PAD_RANGE = { low: 48, high: 67, voices: 4 };
const EDGE_PAD_VELOCITY = 0.5;
/** Drums have no pitch of their own to give. */
const KICK_NOTE = 60;
const CLAPS = '....X.......X...';

/** G2: the sequence belongs just above the bass. */
const ARP_LOW = 43;
const ARP_SHARE = 0.7;
const ARP_RATE = 4;
/** It stays behind the melody, and in the breakdown behind the pads as well. */
const ARP_LEVELS = { climax: 0.8, breakdown: 0.6 };
/** How soft its weakest 16ths are next to the strongest, from the accents of the tracks. */
const ARP_SOFT = 0.4;

/** The 16ths between the beats of the tracks are about this strong next to those on the beat. */
const BETWEEN_LEVEL = 0.4;
export const LEARNED_ARPEGGIO_FIGURES = ARPEGGIO_FIGURES.map(figure => ({ ...figure, betweenLevel: BETWEEN_LEVEL }));
/** Most of its weight is above 60 Hz, as in the tracks. */
export const LEARNED_CLUB_KICK = { ...CLUB_KICK, endFrequency: 64 };

const beatOf = bar => bar * BEATS_PER_BAR;

/** The form for the options of a song: one of the whole ones of the genre, or the short ones by turns. */
export function learnedTranceForm({ form, round = 0 }, wholeForms) {
  return form === 'short' ? formByTurns(SHORT_FORMS, round) : random => random.pick(wholeForms);
}

/** The sections that have a kick. */
export const withBeat = sections => sections.filter(({ name }) => !BEATLESS.includes(name));

/**
 * The learned rhythms (see learned/trance-rhythms.js) without the beats whose kick is missing. They come from the breaks
 * of the tracks, and a bass drawn from them would stop in the middle of a groove.
 */
export function withEveryKick(genreRhythms) {
  const low = genreRhythms.cells.low.map(beat =>
    Object.fromEntries(Object.entries(beat).filter(([cell]) => cell.startsWith('x')))
  );
  return { ...genreRhythms, cells: { ...genreRhythms.cells, low } };
}

/**
 * The rhythm of the middle of the sound, which the percussion and the sequence share: in the recordings they are heard as
 * one, and two rhythms drawn apart from each other would be twice as busy.
 * @returns {(bar:number) => number[]} The 16ths that are heard in a bar, 0–15.
 */
export function createMiddleRhythm(random, genreRhythms, totalBars) {
  const nextBar = createLearnedRhythm(random, genreRhythms, 'mid');
  const bars = Array.from({ length: totalBars }, () => nextBar());
  return bar => bars[bar];
}

/**
 * The drums of the sections with a beat: a steady kick that rests for a moment at the end of a phrase, a clap, and hats and
 * percussion in learned rhythms. The intro and the outro are for mixing and leave out the clap and the percussion.
 * Uses the channels clap, openHat and closedHat.
 * @param {object} builder
 * @param {Array<object>} sections All the sections of the song.
 * @param {object} options
 * @param {object} options.genreRhythms
 * @param {(bar:number) => number[]} options.middleRhythm From createMiddleRhythm.
 * @param {string} options.kick Channel name.
 * @param {string} options.percussion Channel name.
 * @param {number} options.lateHatsChance How often the hats let the kick go on alone after a break.
 * @param {object} options.random
 */
export function addTranceDrums(
  builder,
  sections,
  { genreRhythms, middleRhythm, kick, percussion, lateHatsChance, random }
) {
  const hats = { genreRhythms, nextBar: createLearnedRhythm(random.fork('hats'), genreRhythms, 'high') };
  const restRandom = random.fork('rests');
  for (const section of withBeat(sections)) {
    const { name, startBar, bars } = section;
    addKick(builder, section, kick, restRandom);
    const before = sections[sections.indexOf(section) - 1];
    addLearnedHats(builder, {
      ...hats,
      section: hatsOf(section, { isAfterBreak: before?.name === 'breakdown', lateHatsChance, random: restRandom }),
      closed: 'closedHat',
      open: 'openHat'
    });
    if (FOR_MIXING.includes(name)) {
      continue;
    }
    builder.pattern('clap', beatOf(startBar), CLAPS, { bars });
    let bar = startBar;
    addLearnedPercussion(builder, {
      section,
      genreRhythms,
      nextBar: () => middleRhythm(bar++),
      channel: percussion,
      leaveOut: KICK_STEPS,
      soft: PERCUSSION_SOFT
    });
  }
}

/** The kick on every beat, but for the last ones of each long phrase. */
function addKick(builder, { startBar, bars }, channel, random) {
  const beats = beatOf(bars);
  const phraseBeats = beatOf(KICK_PHRASE_BARS);
  let missing = 0;
  for (let beat = 0; beat < beats; beat++) {
    if (beat % phraseBeats === 0) {
      missing = random.pick(MISSING_KICKS);
    }
    if (beat % phraseBeats < phraseBeats - missing) {
      builder.note(channel, beatOf(startBar) + beat, KICK_NOTE, STEP_BEATS, 1);
    }
  }
}

/** The part of a section that has hats. */
function hatsOf({ name, startBar, bars }, { isAfterBreak, lateHatsChance, random }) {
  const isLate = isAfterBreak && bars > LATE_HATS_BARS && random.chance(lateHatsChance);
  const waits = name === 'intro' ? bars * HATS_ENTER_AT : isLate ? LATE_HATS_BARS : 0;
  return { startBar: startBar + waits, bars: bars - waits };
}

/** Held chords where the kick has not come yet or has already left. Uses the channel pad. */
export function addEdgePads(builder, sections, timeline) {
  const voiced = voiceTimeline(timeline, EDGE_PAD_RANGE);
  for (const section of sectionsNamed(sections, ...EDGES)) {
    for (const { beat, duration, notes } of chordsIn(voiced, section)) {
      builder.chord('pad', beat, notes, duration, EDGE_PAD_VELOCITY);
    }
  }
}

/**
 * A low sequence whose filter opens or closes over each section. It plays the 16ths where the middle of the recordings is
 * heard, as hard as they do.
 * @param {object} builder
 * @param {Array<object>} sections
 * @param {Array<object>} timeline Seventh chords.
 * @param {object} options
 * @param {string} options.channel
 * @param {number[][]} options.walks Sequences of ARP_PLACES; one is drawn.
 * @param {Object<string, [number, number]>} options.cutoffs The low-pass by the name of the section, in Hz: [start, end].
 * @param {object} options.genreRhythms
 * @param {(bar:number) => number[]} options.middleRhythm From createMiddleRhythm.
 * @param {object} options.random
 */
export function addLearnedArpeggio(
  builder,
  sections,
  timeline,
  { channel, walks, cutoffs, genreRhythms, middleRhythm, random }
) {
  const walk = random.pick(walks);
  const velocities = learnedVelocities(genreRhythms, 'mid', { soft: ARP_SOFT });
  for (const { name, startBar, endBar } of sections) {
    const start = beatOf(startBar);
    const level = ARP_LEVELS[name] ?? 1;
    let position = 0;
    for (let bar = startBar; bar < endBar; bar++) {
      for (const step of middleRhythm(bar)) {
        const beat = beatOf(bar) + step * STEP_BEATS;
        const chord = chordAt(timeline, beat);
        const intervals = [...chord.intervals, SEMITONES_PER_OCTAVE];
        const midi = rootInRange(chord, ARP_LOW) + intervals[walk[position % walk.length]];
        builder.note(channel, beat, midi, STEP_BEATS * ARP_SHARE, velocities[step] * level, { arpRate: ARP_RATE });
        position++;
      }
    }
    const [from, to] = cutoffs[name];
    builder.automate(channel, start, 'cutoff', from);
    // The jump to the first cutoff takes a moment, and the sweep starts after it.
    builder.automate(channel, start + STEP_BEATS, 'cutoff', to, beatOf(endBar) - start - STEP_BEATS);
  }
}
