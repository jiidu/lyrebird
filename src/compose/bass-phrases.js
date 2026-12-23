/*
 * Basslines in phrases: a two-bar loop in which a mid-range sound calls in the first bar and the same or another
 * sound answers in the second, over a clean sub that can play every note. The sub carries the weight and stays still
 * in tone; all the movement is in the mid-range.
 */

import { chordAt } from './harmony.js';
import { rootInRange } from './arrangement.js';
import { parsePattern } from '../music/notation.js';

const BEATS_PER_BAR = 4;
const STEPS_PER_BAR = 16;
const STEP_BEATS = 0.25;
const LOOP_BARS = 2;
/** The last pass of every phrase of this length turns to the other rhythm. */
const PHRASE_BARS = 8;
const SEMITONES_PER_OCTAVE = 12;
/** What a note does besides holding the root: drop to the seventh below, jump to the fifth or to the octave. */
const TONES = {
  root: () => 0,
  seventhBelow: chord => chord.intervals[3] - SEMITONES_PER_OCTAVE,
  fifth: chord => chord.intervals[2],
  octave: () => SEMITONES_PER_OCTAVE
};
/** Weighted towards the root, which keeps the line heavy. */
const TONE_CHOICES = ['root', 'root', 'root', 'root', 'seventhBelow', 'seventhBelow', 'fifth', 'octave'];
const NOTE_SHARE = 0.92;
const GLIDE_SECONDS = 0.06;
const SUB_VELOCITY = 0.9;
const MID_VELOCITY = 0.9;

/**
 * @param {object} builder
 * @param {object} options
 * @param {string} [options.subChannel] Left out when something else already carries the low end.
 * @param {{startBar:number, endBar:number, bars:number}} options.section
 * @param {Array<object>} options.timeline Seventh chords.
 * @param {number} options.low The lowest root of the sub; the mid-range plays an octave above it.
 * @param {object} options.random
 * @param {(beat:number) => number} options.cutoffAt The mid-range sound's filter at a beat, as a multiple of its own.
 * @param {object} options.style
 * @param {string[]} options.style.channels The sounds of the first and the second bar.
 * @param {string[]} options.style.rhythms Two-bar patterns; two of them are drawn for the section.
 * @param {number} options.style.longestNote In 16ths: short notes punch, long ones roll into each other.
 * @param {string[]} [options.style.tones] What the notes are drawn from, as names of TONES; the more often, the likelier.
 * @param {number} options.style.slideChance How likely a note is reached with a slide from the one before.
 */
export function addBassPhrases(builder, { subChannel, section, timeline, low, random, cutoffAt, style }) {
  const [mainRhythm, turnRhythm] = random.shuffle(style.rhythms);
  const main = createLoop(mainRhythm, style, random);
  const turn = createLoop(turnRhythm, style, random);
  for (let bar = section.startBar; bar < section.endBar; bar += LOOP_BARS) {
    const isTurn = (bar - section.startBar + LOOP_BARS) % PHRASE_BARS === 0;
    addLoop(builder, {
      loop: isTurn ? turn : main,
      startBeat: bar * BEATS_PER_BAR,
      subChannel,
      timeline,
      low,
      cutoffAt
    });
  }
}

function createLoop(rhythm, { channels, longestNote, slideChance, tones = TONE_CHOICES }, random) {
  const hits = parsePattern(rhythm);
  return hits.map(({ step, velocity }, index) => {
    const nextStep = hits[index + 1]?.step ?? LOOP_BARS * STEPS_PER_BAR;
    return {
      offset: step * STEP_BEATS,
      duration: Math.min(longestNote, nextStep - step) * STEP_BEATS * NOTE_SHARE,
      velocity,
      channel: channels[Math.floor(step / STEPS_PER_BAR) % channels.length],
      tone: step === 0 ? 'root' : random.pick(tones),
      slides: index > 0 && random.chance(slideChance)
    };
  });
}

function addLoop(builder, { loop, startBeat, subChannel, timeline, low, cutoffAt }) {
  let previous = null;
  for (const { offset, duration, velocity, channel, tone, slides } of loop) {
    const beat = startBeat + offset;
    const chord = chordAt(timeline, beat);
    const midi = rootInRange(chord, low) + TONES[tone](chord);
    const slideFrom = octave => (slides ? { glideFrom: previous + octave, glide: GLIDE_SECONDS } : {});
    if (subChannel) {
      builder.note(subChannel, beat, midi, duration, velocity * SUB_VELOCITY, slideFrom(0));
    }
    builder.note(channel, beat, midi + SEMITONES_PER_OCTAVE, duration, velocity * MID_VELOCITY, {
      cutoffScale: cutoffAt(beat),
      ...slideFrom(SEMITONES_PER_OCTAVE)
    });
    previous = midi;
  }
}
