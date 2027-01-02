/*
 * The parts of a techno song, each written into the song on its own: drums, the basses, stabs, pads, and the way from
 * one section to the next. techno.js and techno-v2.js put them together.
 */

import { PROGRESSIONS, chordAt, chordTimeline, diatonicSevenths, notesAt, voiceTimeline } from '../compose/harmony.js';
import { addBassPhrases } from '../compose/bass-phrases.js';
import { addBuildUp } from '../compose/build-ups.js';
import { addRateArp } from '../compose/rate-arp.js';
import { STAB_RHYTHMS, addStabs } from '../compose/stabs.js';
import { parsePattern } from '../music/notation.js';
import { sectionsNamed, addNotes, chordsIn, repeatProgression, rootInRange } from '../compose/arrangement.js';
import { BASS_LOW, bassOpenness } from './club-sounds.js';
import { HYPNOTIC_WALKS, addArpeggio } from './trance-parts.js';
import {
  ACID_ENTRY_BARS,
  ACID_VOICES,
  ACID_VOICE_BARS,
  AMBIENT_ARP_CUTOFFS,
  AMBIENT_BARS_PER_CHORD,
  AMBIENT_PAD_CUTOFFS,
  ARP_CHANCE,
  BASS_TURN_BARS,
  BREAK_SECTIONS,
  BUILD_UP_BARS,
  CLOSED_HAT_BARS,
  CLOSED_HAT_BEATS,
  CLOSED_HAT_PHRASE_BARS,
  CRASH_BARS,
  CRASH_PUSH_BEATS,
  DOUBLE_KICKS,
  DOUBLE_KICK_BARS,
  DOUBLE_KICK_CHANCE,
  KICK_FILLS,
  KICK_FILL_BARS,
  KICK_VARIATION_SECTIONS,
  LATE_KICK_SECTIONS,
  OPEN_HATS,
  REESE_HITS,
  REESE_OPENNESS,
  REESE_PHRASE_BARS,
  RUMBLE_LOW,
  STAB_ENTRY_SHARE,
  STAB_PHRASE_BARS,
  STRAIGHT_ARP_RATES,
  STEADY_KICK,
  THIRTY_SECOND_BEATS,
  TOM_FILLS
} from './techno-sounds.js';

const BEATS_PER_BAR = 4;
const STEP_BEATS = 0.25;
const SEMITONES_PER_OCTAVE = 12;

export const beatOf = bar => bar * BEATS_PER_BAR;

/** Every sound is heard once before any of them comes back. */
export function createAcidVoices(random) {
  const voices = random.shuffle(ACID_VOICES);
  return beat => voices[Math.floor(beat / beatOf(ACID_VOICE_BARS)) % voices.length];
}

/** kicks are the channels of the kick, the first until the peak and the second after it. */
export function addDrums(builder, sections, random, { kicks: [earlyKick, lateKick], percussion }) {
  const kickRandom = random.fork('kick');
  const closedHatRandom = random.fork('closed hats');
  // Percussion loops of 3 and 5 sixteenths cross the 4/4 grid, so the groove keeps shifting against the kick.
  const rimPattern = random.pick(['x..x..x..x..x..x', 'x....x....x....x', '..x..x..x..x..x.']);
  const tomPattern = random.pick(['......x.......x.', '...x.......x..x.', '..........x..x..']);
  for (const section of sections) {
    if (section.name === 'ambient') {
      continue;
    }
    const start = beatOf(section.startBar);
    const bars = section.bars;
    if (section.name !== 'breakdown') {
      addKick(builder, section, LATE_KICK_SECTIONS.includes(section.name) ? lateKick : earlyKick, kickRandom);
    }
    if (section.name === 'intro') {
      const hatBars = bars / 2;
      builder.pattern('closedHat', beatOf(section.endBar - hatBars), 'g.x.g.x.g.x.g.x.', { bars: hatBars });
      builder.pattern('openHat', beatOf(section.endBar - hatBars), OPEN_HATS, { bars: hatBars, velocity: 0.75 });
      continue;
    }
    if (section.name === 'breakdown') {
      builder.pattern('shaker', start, 'gogogogogogogogo', { bars: 8 });
      continue;
    }
    addClosedHats(builder, section, closedHatRandom);
    builder.pattern('openHat', start, OPEN_HATS, { bars });
    builder.pattern('shaker', start, 'go.ogo.ogo.ogo.o', { bars });
    const clapBars = section.name === 'outro' ? 8 : bars;
    builder.pattern('clap', start, '....x.......x...', { bars: clapBars });
    if (section.name !== 'outro') {
      builder.pattern(percussion, start, rimPattern, { bars });
    }
    if (section.name === 'acid' || section.name === 'peak') {
      builder.pattern('tom', start, tomPattern, { bars, note: 43 });
    }
    if (section.name === 'peak') {
      builder.pattern('ride', start, 'x.o.x.o.x.o.x.o.', { bars });
    }
  }
}

/** Closed hats that change speed every two bars, from one a beat to 32nd notes. */
function addClosedHats(builder, section, random) {
  let speeds = null;
  for (let bar = section.startBar; bar < section.endBar; bar++) {
    if ((bar - section.startBar) % CLOSED_HAT_PHRASE_BARS === 0) {
      const previous = speeds;
      speeds = random.pick(CLOSED_HAT_BARS.filter(candidate => candidate !== previous));
    }
    speeds.forEach((speed, beatInBar) => {
      for (const { step, velocity } of parsePattern(CLOSED_HAT_BEATS[speed])) {
        const beat = beatOf(bar) + beatInBar + step * THIRTY_SECOND_BEATS;
        builder.note('closedHat', beat, 60, THIRTY_SECOND_BEATS, velocity);
      }
    });
  }
}

/** Four on the floor with double kicks here and there, and a kick and tom fill every eighth bar. */
function addKick(builder, section, channel, random) {
  const varies = KICK_VARIATION_SECTIONS.includes(section.name);
  for (let bar = 0; bar < section.bars; bar++) {
    const beat = beatOf(section.startBar + bar);
    if (varies && (bar + 1) % KICK_FILL_BARS === 0) {
      builder.pattern(channel, beat, random.pick(KICK_FILLS));
      for (const [step, midi] of random.pick(TOM_FILLS)) {
        builder.note('tom', beat + step * STEP_BEATS, midi, STEP_BEATS, 0.95);
      }
      continue;
    }
    const isDouble = (bar + 1) % DOUBLE_KICK_BARS === 0 || (bar > 0 && random.chance(DOUBLE_KICK_CHANCE));
    builder.pattern(channel, beat, varies && isDouble ? random.pick(DOUBLE_KICKS) : STEADY_KICK);
  }
}

/** The rumble plays from the first bar through the first half of the outro: the song never starts as bare drums. */
export function rumbleParts(sections) {
  return sectionsNamed(sections, 'intro', 'groove', 'acid', 'peak', 'groove2', 'outro').map(section => {
    return section.name === 'outro' ? { ...section, endBar: section.startBar + 8 } : section;
  });
}

export function acidPlaysAt(bassline, bar) {
  const isAcidTurn = Math.floor(bar / BASS_TURN_BARS) % 2 === 1;
  return bassline === 'acid' || (bassline === 'turns' && isAcidTurn);
}

/** The round's other bass, wherever the acid line leaves it room. */
export function addOtherBass(builder, { sections, timeline, bassline, style, createRandom }) {
  for (const section of sections) {
    const entryBar = section.startBar + (ACID_ENTRY_BARS[section.name] ?? 0);
    for (let bar = entryBar; bar < section.endBar; bar += BASS_TURN_BARS) {
      if (!acidPlaysAt(bassline, bar)) {
        addBassPhrases(builder, {
          section: { startBar: bar, endBar: Math.min(bar + BASS_TURN_BARS, section.endBar) },
          timeline,
          low: BASS_LOW,
          // The same draws every time, so that the bass comes back with the same phrase.
          random: createRandom(),
          cutoffAt: bassOpenness(section),
          style
        });
      }
    }
  }
}

/** The growling bass on the chord root, between the kicks. */
export function addReese(builder, { sections, timeline, gateAt }) {
  for (const section of sections) {
    const [from, to] = REESE_OPENNESS[section.name];
    for (let bar = section.startBar; bar < section.endBar; bar++) {
      const openness = from + ((to - from) * (bar - section.startBar)) / section.bars;
      const chord = chordAt(timeline, beatOf(bar));
      const root = rootInRange(chord, RUMBLE_LOW);
      const seventhBelow = root + chord.intervals[3] - SEMITONES_PER_OCTAVE;
      const endsPhrase = (bar + 1) % REESE_PHRASE_BARS === 0;
      REESE_HITS.forEach(([offset, duration, opening], index) => {
        const leans = endsPhrase && index === REESE_HITS.length - 1;
        const beat = beatOf(bar) + offset;
        const gate = gateAt(beat);
        builder.note('reese', beat, leans ? seventhBelow : root, duration * gate, 0.85, {
          cutoffScale: opening * openness,
          gate
        });
      });
    }
  }
}

/**
 * @param {() => object} options.createArpRandom Gives the same draws every time, so that the arpeggio is the same riff
 *   whenever it comes back: a new one each time was a melody that nobody could follow.
 */
export function addStabsAndPads(
  builder,
  sections,
  timeline,
  { channel, random, createArpRandom, gateAt, leadPlaysAt }
) {
  const rhythm = random.pick(STAB_RHYTHMS);
  const voiced = voiceTimeline(timeline, { low: 55, high: 72, voices: 4 });
  const chordNotesAt = beat => notesAt(voiced, beat);
  for (const section of sectionsNamed(sections, 'groove', 'breakdown', 'peak', 'groove2')) {
    const startBar = section.name === 'groove' ? section.startBar + section.bars * STAB_ENTRY_SHARE : section.startBar;
    let playsArp = false;
    for (let bar = startBar; bar < section.endBar; bar += STAB_PHRASE_BARS) {
      // The first phrase states the chords; after it the arpeggiator takes a phrase now and then, but never over
      // the lead, since two melodies at once would be hard to follow, and never twice in a row.
      const drawsArp = bar > startBar && random.chance(ARP_CHANCE);
      playsArp = drawsArp && !playsArp && !leadPlaysAt(bar);
      if (playsArp) {
        addRateArp(builder, {
          channel,
          startBeat: beatOf(bar),
          beats: beatOf(STAB_PHRASE_BARS),
          chordNotesAt,
          rates: STRAIGHT_ARP_RATES,
          random: createArpRandom()
        });
      } else {
        addStabs(builder, { channel, startBar: bar, bars: STAB_PHRASE_BARS, rhythm, chordNotesAt, gateAt });
      }
    }
  }
  const padVoicings = voiceTimeline(timeline, { low: 48, high: 67, voices: 4 });
  const pads = sectionsNamed(sections, 'breakdown').flatMap(breakdown => chordsIn(padVoicings, breakdown));
  for (const entry of pads) {
    addNotes(
      builder,
      'pad',
      entry.notes.map(midi => ({ beat: entry.beat, duration: entry.duration, midi, velocity: 0.7 }))
    );
  }
}

/** Crashes that keep the hard sections exploding: one every four bars, and a pushed one just before each. */
function addCrashes(builder, section) {
  for (let bar = section.startBar + CRASH_BARS; bar <= section.endBar; bar += CRASH_BARS) {
    builder.note('crash', beatOf(bar) - CRASH_PUSH_BEATS, 49, 1, 0.6);
    if (bar < section.endBar) {
      builder.note('crash', beatOf(bar), 49, 4, 0.8);
    }
  }
}

/**
 * A moment without drums or bass: a hiss of noise echoing into the space, a low chord, a higher voicing joining halfway,
 * and a low sequence whose filter opens until the drums return.
 */
export function addAmbientPads(builder, sections, { key, round, chordRandom, arpRandom }) {
  const [firstCutoff, lastCutoff] = AMBIENT_PAD_CUTOFFS[round % AMBIENT_PAD_CUTOFFS.length];
  const progressions = PROGRESSIONS.technoAmbient;
  const progression = progressions[(chordRandom.int(0, progressions.length - 1) + round) % progressions.length];
  for (const section of sections) {
    const romans = repeatProgression(progression, section.bars, AMBIENT_BARS_PER_CHORD);
    const beatsPerChord = beatOf(AMBIENT_BARS_PER_CHORD);
    const chords = chordTimeline(key, romans, { startBeat: beatOf(section.startBar), beatsPerChord });
    const timeline = diatonicSevenths(chords, key);
    const lowVoicings = voiceTimeline(timeline, { low: 45, high: 64, voices: 4 });
    const highVoicings = voiceTimeline(timeline, { low: 57, high: 74, voices: 3 });
    builder.note('hiss', beatOf(section.startBar), 60, 1.5, 0.9);
    const sectionBeats = beatOf(section.bars);
    builder.automate('pad', beatOf(section.startBar), 'cutoff', firstCutoff);
    builder.automate('pad', beatOf(section.startBar) + 1, 'cutoff', lastCutoff, sectionBeats - 1);
    for (const entry of lowVoicings) {
      builder.chord('pad', entry.beat, entry.notes, entry.duration, 0.85);
    }
    for (const entry of highVoicings) {
      const half = entry.duration / 2;
      builder.chord('pad', entry.beat + half, entry.notes, half, 0.6);
    }
    addArpeggio(builder, [section], timeline, {
      channel: 'arp',
      walks: HYPNOTIC_WALKS,
      cutoffs: AMBIENT_ARP_CUTOFFS,
      random: arpRandom
    });
  }
}

export function addTransitions(builder, sections, nextBuildUp) {
  for (const section of sectionsNamed(sections, ...Object.keys(BUILD_UP_BARS))) {
    const { roll, riser } = BUILD_UP_BARS[section.name];
    addBuildUp(builder, nextBuildUp(), beatOf(section.endBar), { rollBeats: beatOf(roll), riserBeats: beatOf(riser) });
  }
  for (const section of sectionsNamed(sections, 'groove', 'acid', 'peak', 'groove2')) {
    builder.note('crash', beatOf(section.startBar), 49, 4, 0.8);
  }
  for (const section of sectionsNamed(sections, ...BREAK_SECTIONS)) {
    addCrashes(builder, section);
  }
  for (const peak of sectionsNamed(sections, 'peak')) {
    builder.note('impact', beatOf(peak.startBar), 36, 4, 0.9);
  }
}
