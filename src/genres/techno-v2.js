/*
 * Driving techno in the DJ-friendly form of 16- and 32-bar blocks:
 *   intro → groove → acid → breakdown → peak → groove 2 → outro
 * Minor or Phrygian, 128–134 bpm, harmony moving only every four bars. The interest comes from
 * evolving loops: a distorted kick with rumble underneath, polyrhythmic percussion, a snarling 303-style
 * acid line over the chord's own notes that leaves its rhythm for another and comes back while its filter sweeps, a
 * rolling, driving or metallic bass that takes its place or turns with it, a
 * distorted reese bass growling between the kicks, and dub chord stabs echoing through the delay.
 */

import { PROGRESSIONS, diatonicSevenths, notesAt, voiceTimeline } from '../compose/harmony.js';
import { addAcidLine, createAcidRhythms } from '../compose/acid.js';
import { createBuildUps } from '../compose/build-ups.js';
import { BREAKBEATS, addBreakbeat } from '../compose/breakbeats.js';
import { addEffectMoves } from '../compose/effect-moves.js';
import { addEnvelopeMoves } from '../compose/envelope-moves.js';
import { addGaps } from '../compose/gaps.js';
import { createFigurePlayer } from '../compose/figures.js';
import { LEAD_GATE_MOTIONS, createKnobMotion } from '../compose/gate.js';
import { HOOK_MOODS, addLead, createHook } from '../compose/lead.js';
import { addRateArp } from '../compose/rate-arp.js';
import { STAB_RHYTHMS, addStabs } from '../compose/stabs.js';
import { INSTRUMENT_PRESETS } from '../instruments/presets.js';
import {
  addLearnedHats,
  addLearnedPercussion,
  createLearnedRhythm,
  drawBassRhythms,
  drawSwing,
  likelihoodOf
} from '../compose/learned-beats.js';
import { ELECTRONIC_RHYTHMS } from '../learned/electronic-rhythms.js';
import { formByTurns, startGenreSong, sectionsNamed, addNotes, chordsIn, addRumble } from '../compose/arrangement.js';
import { DRIVING_BASS, NOISE_HISS, SIZZLING_HAT } from './club-sounds.js';
import { ARPEGGIO_FIGURES, SAW_ARP_CHANNEL } from './trance-parts.js';
import {
  ACID_CRUSHER,
  ACID_ENTRY_BARS,
  ACID_GATE_BEATS,
  ACID_GLIDE_BEATS,
  ACID_GLIDE_MOTIONS,
  ACID_HIGHEST,
  ACID_SWEEPS,
  ACID_TENSION,
  ACID_WOBBLE,
  ARP_RATES,
  BASSLINES,
  BREAK_CHANNELS,
  BREAK_HAT,
  BREAK_OPTIONS,
  BREAK_SECTIONS,
  BUILD_UPS,
  CRUSHER,
  DIRT_MOVES,
  DIRT_MOVE_CHANCE,
  DISTORTION,
  DOUBLE_KICKS,
  DOUBLE_KICK_BARS,
  EFFECT_MOVES,
  ENVELOPE_MOVES,
  FILTER_MOVE_CHANCE,
  FLANGER,
  FORM,
  GROWLING_REESE,
  KICK_CHANNELS,
  KICK_FILLS,
  KICK_FILL_BARS,
  KICK_VARIATION_SECTIONS,
  LATE_KICK_SECTIONS,
  LEAD_CENTER,
  LEAD_CHANCE,
  LEAD_CHANNEL,
  LEAD_HIGHEST,
  LEAD_REPEATS,
  LEAD_SECTIONS,
  PAD_WOBBLE,
  PERCUSSION_CHANNELS,
  PHASER,
  REESE_OPENNESS,
  REESE_WOBBLE,
  RUMBLE_LOW,
  SHARP_SNARE,
  SHORT_FORMS,
  SNARLING_ACID,
  STAB_CHANNELS,
  STAB_ENTRY_SHARE,
  STAB_PHRASE_BARS,
  STAB_WOBBLE,
  STEADY_KICK,
  TECHNO_BASS_STYLES,
  TOM_FILLS,
  acidPlaysAt,
  addAmbientPads,
  addOtherBass,
  addReese,
  addTransitions,
  beatOf,
  createAcidVoices,
  rumbleParts
} from './techno.js';

const BEATS_PER_BAR = 4;
const BARS_PER_CHORD = 4;
const SEMITONES_PER_OCTAVE = 12;
const STEP_BEATS = 0.25;
const DOUBLE_KICK_CHANCE = 0.25;
/**
 * The arpeggio answers the stabs at the end of every eight bars, always in the same way. Where it came and went by chance,
 * and was another one each time, listeners had nothing to get hold of.
 */
const RIFF_BARS = 8;
const RHYTHMS = ELECTRONIC_RHYTHMS.techno;
/** The 16ths of the kick, where the learned percussion and bass leave the beat to it. */
const KICK_STEPS = [0, 4, 8, 12];
const INTRO_HAT_VELOCITY = 0.75;
/**
 * Where the rhythm leaves something out (see compose/gaps.js). The kicks, the acid line and the snares never do, because
 * they carry the groove, and the hats and the percussion come and go as they have learned to.
 */
const RHYTHM_GAPS = {
  reese: { chance: 0.4, gaps: ['beat'] },
  breakHat: { chance: 0.35, gaps: ['beat'] },
  shaker: { chance: 0.35, gaps: ['beat', 'tail'] }
};
/**
 * Filter sweeps and LFO wobble: a second layer of moves that runs beside EFFECT_MOVES. cutoff
 * and highpass are where the sweep ends, in Hz; the kick and the rumble keep the low end steady.
 */
const FILTER_MOVES = {
  acid: { cutoff: 600, highpass: 700, wobble: 0.85 },
  reese: { wobble: 0.9, highpass: 400 },
  breakSnare: { highpass: 700 },
  breakHat: { cutoff: 2500, highpass: 5000 },
  rim: { highpass: 2000 },
  // The hats carry most of the brightness, which real techno moves from bar to bar.
  openHat: { cutoff: 4000 },
  closedHat: { cutoff: 4000 },
  stab: { cutoff: 700, highpass: 1500, wobble: 0.8 },
  pad: { wobble: 0.75, highpass: 900 },
  rollingBass: { cutoff: 500, highpass: 500 },
  drivingBass: { cutoff: 500, highpass: 500 }
};

/**
 * The kicks end on a higher note than their presets do: in real techno as much is heard between 60 and 120 Hz as below
 * that, and small speakers play it.
 */
const tunedKick = (name, endFrequency) => ({ ...INSTRUMENT_PRESETS[name], endFrequency });
/** The basses with their filters further open than in trance, so that they are heard in the middle of the sound too. */
const openedBass = (instrument, frequency) => ({ ...instrument, filter: { ...instrument.filter, frequency } });
const OPEN_ROLLING_BASS = openedBass(INSTRUMENT_PRESETS.rollingBass, 650);
const OPEN_DRIVING_BASS = openedBass(DRIVING_BASS, 750);

/**
 * The levels, filters and ducking below follow what was measured in real techno (see tools/learn): less weight below
 * 60 Hz than this genre used to have, a much fuller middle around 1 to 3 kHz, and a kick that ducks the rest by about 4 dB.
 */
/** Every kick ducks the rest of the mix. */
const KICK_CHANNEL = { sidechainSource: true, highpass: 36 };
/** What the basses that take turns with the acid line share: the rumble below them keeps the low end. */
const BASS_CHANNEL = { sidechain: 0.15, highpass: 70, minIntensity: 0.4, eq: { mid: 11, midFrequency: 1700 } };
/** The sounds that can play a round's stabs share their place in the mix. */
const STAB_CHANNEL = {
  delay: 0.5,
  reverb: 0.4,
  pan: -0.35,
  sidechain: 0.15,
  highpass: 300,
  eq: { mid: 9, midFrequency: 1800 }
};

const CHANNELS = {
  kick: { instrument: tunedKick('technoKick', 57), volume: -10.5, ...KICK_CHANNEL },
  punchKick: { instrument: tunedKick('punchKick', 61), volume: -10.5, ...KICK_CHANNEL },
  deepKick: { instrument: tunedKick('deepKick', 53), volume: -10.5, ...KICK_CHANNEL },
  rumble: { instrument: 'subBass', volume: -21, sidechain: 0.6, highpass: 45, lowpass: 180, reverb: 0.15 },
  clap: { instrument: 'clap', volume: 8, reverb: 0.15 },
  closedHat: { instrument: 'closedHat', volume: 5, pan: 0.35 },
  openHat: { instrument: SIZZLING_HAT, volume: 2, pan: -0.25, reverb: 0.08, lowpass: 10000, inserts: [FLANGER] },
  ride: { instrument: 'ride', volume: -19, pan: 0.25, minIntensity: 0.6 },
  shaker: { instrument: 'shaker', volume: -19, pan: -0.35, minIntensity: 0.3 },
  rim: { instrument: 'rim', volume: -5, pan: 0.6, delay: 0.25, minIntensity: 0.4, inserts: [CRUSHER] },
  conga: { instrument: 'conga', volume: -12, pan: 0.6, delay: 0.25, minIntensity: 0.4 },
  cowbell: { instrument: 'cowbell', volume: -6, pan: 0.6, delay: 0.3, minIntensity: 0.4 },
  tom: { instrument: 'tom', volume: -12.5, pan: -0.3, reverb: 0.2, minIntensity: 0.5 },
  // Thinned out below, so the straight kick keeps the low end to itself.
  breakKick: { instrument: 'breakKick', volume: -7.5, highpass: 110 },
  breakSnare: {
    instrument: SHARP_SNARE,
    volume: -1.5,
    highpass: 160,
    eq: { mid: 4, midFrequency: 1800 },
    reverb: 0.06,
    inserts: [{ type: 'saturation', drive: 5, mix: 0.5 }, DISTORTION, CRUSHER, FLANGER]
  },
  breakHat: { instrument: BREAK_HAT, volume: -13.5, pan: 0.15, lowpass: 9000, inserts: [CRUSHER] },
  acid: {
    instrument: SNARLING_ACID,
    volume: -7,
    delay: 0.18,
    reverb: 0.1,
    sidechain: 0.12,
    highpass: 90,
    minIntensity: 0.4,
    inserts: [{ type: 'saturation', drive: 4, mix: 0.5 }, DISTORTION, ACID_CRUSHER, ACID_WOBBLE, PHASER, FLANGER]
  },
  // Kept low and out of the kick's and the acid's way: it should be felt more than heard.
  reese: {
    instrument: GROWLING_REESE,
    volume: -13,
    sidechain: 0.15,
    highpass: 110,
    lowpass: 3000,
    minIntensity: 0.3,
    inserts: [DISTORTION, REESE_WOBBLE]
  },
  stab: {
    instrument: 'stab',
    volume: -4,
    ...STAB_CHANNEL,
    inserts: [DISTORTION, CRUSHER, STAB_WOBBLE]
  },
  keysStab: { instrument: 'electricPiano', volume: -6, ...STAB_CHANNEL },
  arp: { instrument: 'arpSynth', volume: -9, pan: -0.1, delay: 0.4, reverb: 0.35, highpass: 120 },
  rollingBass: { instrument: OPEN_ROLLING_BASS, volume: -5, ...BASS_CHANNEL, inserts: [DISTORTION, FLANGER] },
  drivingBass: { instrument: OPEN_DRIVING_BASS, volume: -9.5, ...BASS_CHANNEL, inserts: [DISTORTION, PHASER] },
  pad: {
    instrument: 'warmPad',
    volume: -6,
    reverb: 0.6,
    highpass: 150,
    inserts: [{ type: 'chorus', mix: 0.4 }, PAD_WOBBLE, PHASER]
  },
  sawArp: { ...SAW_ARP_CHANNEL, volume: -5, sidechain: 0.15, minIntensity: 0.6 },
  hiss: { instrument: NOISE_HISS, volume: -5, delay: 0.75, reverb: 0.3, longReverb: 0.8 },
  snare: { instrument: SHARP_SNARE, volume: -7, reverb: 0.2 },
  crash: { instrument: 'crash', volume: -7, reverb: 0.3, sidechain: 0.25 },
  riser: { instrument: 'riser', volume: -4, reverb: 0.3 },
  pulseRiser: { instrument: 'pulseRiser', volume: -3, reverb: 0.3 },
  reverseCymbal: { instrument: 'reverseCymbal', volume: -7, reverb: 0.3 },
  impact: { instrument: 'impact', volume: -7, reverb: 0.4 }
};

/** How likely each stab rhythm is, by where the middle of real techno is heard. */
const STAB_WEIGHTS = STAB_RHYTHMS.map(rhythm => likelihoodOf(rhythm, RHYTHMS, 'mid'));

/**
 * Besides the common options, form: 'short' composes a one-minute version that loops as a whole, and round
 * (0, 1, 2...) gives the same song new chords, another bassline and stab rhythm, other gaps and another ambient part.
 * bassline: 'acid', 'other' or 'turns' decides who plays it; without it every round draws its own.
 */
export function generateTechnoV2(options = {}) {
  const round = options.round ?? 0;
  const isShort = options.form === 'short';
  const { random, key, sections, totalBars, romans, timeline, builder, finish } = startGenreSong(options, {
    genre: 'techno',
    title: 'Techno (v2)',
    keys: ['A', 'F', 'G', 'D', 'E', 'C'],
    mode: ['minor', 'phrygian', 'minor'],
    tempos: [128, 130, 132, 134],
    form: isShort ? formByTurns(SHORT_FORMS, round) : FORM,
    progressions: PROGRESSIONS.techno,
    round,
    barsPerChord: BARS_PER_CHORD,
    channels: CHANNELS,
    reverb: 'plate',
    longReverb: 'cavern',
    delay: { beats: 0.75, feedback: 0.5 },
    swing: random => drawSwing(random, RHYTHMS)
  });
  const roundRandom = part => random.fork(round === 0 ? part : `${part} round ${round}`);
  // Dub stabs and pads are seventh chords.
  const seventhTimeline = diatonicSevenths(timeline, key);

  const bassRandom = roundRandom('bassline');
  const bassline = options.bassline ?? bassRandom.pick(BASSLINES);
  const bassStyle = {
    ...bassRandom.pick(TECHNO_BASS_STYLES),
    rhythms: drawBassRhythms(roundRandom('bass rhythm'), RHYTHMS, { leaveOut: KICK_STEPS })
  };
  const stabChannel = roundRandom('stab sound').pick(STAB_CHANNELS);

  addDrums(builder, sections, random.fork('drums'), {
    kicks: roundRandom('kick sounds').shuffle(KICK_CHANNELS),
    percussion: roundRandom('percussion sound').pick(PERCUSSION_CHANNELS)
  });
  addRumble(builder, 'rumble', rumbleParts(sections), timeline, RUMBLE_LOW);
  addAcidLine(builder, {
    channel: 'acid',
    sections: sectionsNamed(sections, ...Object.keys(ACID_SWEEPS)),
    sweeps: ACID_SWEEPS,
    entryBars: ACID_ENTRY_BARS,
    timeline,
    key,
    random: roundRandom('acid'),
    tension: ACID_TENSION,
    highest: ACID_HIGHEST,
    playsAt: bar => acidPlaysAt(bassline, bar),
    gateAt: createKnobMotion(roundRandom('acid gate'), totalBars, {
      motions: LEAD_GATE_MOTIONS,
      beatsPerMotion: ACID_GATE_BEATS
    }),
    glideAt: createKnobMotion(roundRandom('acid glide'), totalBars, {
      motions: ACID_GLIDE_MOTIONS,
      beatsPerMotion: ACID_GLIDE_BEATS
    }),
    voiceAt: createAcidVoices(roundRandom('acid voice')),
    rhythmAt: createAcidRhythms(roundRandom('acid rhythm'))
  });
  addOtherBass(builder, {
    sections: sectionsNamed(sections, ...Object.keys(ACID_SWEEPS)),
    timeline: seventhTimeline,
    bassline,
    style: bassStyle,
    createRandom: () => roundRandom('bass phrases')
  });
  addReese(builder, {
    sections: sectionsNamed(sections, ...Object.keys(REESE_OPENNESS)),
    timeline: seventhTimeline,
    gateAt: createKnobMotion(random.fork('reese gate'), totalBars)
  });
  for (const section of sectionsNamed(sections, ...BREAK_SECTIONS)) {
    addBreakbeat(builder, BREAKBEATS.amen, BREAK_CHANNELS, section.startBar, section.bars, BREAK_OPTIONS);
  }
  const leadFigure = roundRandom('lead figure').pick(ARPEGGIO_FIGURES);
  const leadPlayer = createFigurePlayer(builder, seventhTimeline, { [LEAD_CHANNEL]: leadFigure });
  const leadPlaysAt = addLead(leadPlayer, {
    hook: createHook(roundRandom('hook'), { mood: HOOK_MOODS.grounded, isLegato: true }),
    repeats: LEAD_REPEATS,
    center: LEAD_CENTER,
    highest: LEAD_HIGHEST,
    chance: LEAD_CHANCE,
    channels: [LEAD_CHANNEL],
    sections: sectionsNamed(sections, ...LEAD_SECTIONS),
    timeline: seventhTimeline,
    random: roundRandom('lead')
  });
  addStabsAndPads(builder, sections, seventhTimeline, {
    channel: stabChannel,
    random: roundRandom('stabs'),
    createArpRandom: () => roundRandom('stab answer'),
    leadPlaysAt,
    gateAt: createKnobMotion(random.fork('stab gate'), totalBars)
  });
  addAmbientPads(builder, sectionsNamed(sections, 'ambient'), {
    key,
    round,
    chordRandom: random.fork('ambient chords'),
    arpRandom: roundRandom('ambient arp')
  });
  addGaps(builder, { parts: RHYTHM_GAPS, totalBars, random: roundRandom('gaps') });
  addEffectMoves(builder, { moves: EFFECT_MOVES, totalBars, random: roundRandom('effects') });
  addEffectMoves(builder, {
    moves: FILTER_MOVES,
    totalBars,
    random: roundRandom('filters'),
    chance: FILTER_MOVE_CHANCE
  });
  addEffectMoves(builder, {
    moves: DIRT_MOVES,
    totalBars,
    random: roundRandom('dirt'),
    chance: DIRT_MOVE_CHANCE
  });
  addEnvelopeMoves(builder, { moves: ENVELOPE_MOVES, totalBars, random: roundRandom('envelopes') });
  addTransitions(builder, sections, createBuildUps(roundRandom('build-ups'), BUILD_UPS));
  return finish(isShort ? undefined : 'groove');
}

/** kicks are the channels of the kick, the first until the peak and the second after it. */
function addDrums(builder, sections, random, { kicks: [earlyKick, lateKick], percussion }) {
  const kickRandom = random.fork('kick');
  const hats = {
    genreRhythms: RHYTHMS,
    nextBar: createLearnedRhythm(random.fork('hats'), RHYTHMS, 'high'),
    closed: 'closedHat',
    open: 'openHat'
  };
  const percussionRhythm = createLearnedRhythm(random.fork('percussion'), RHYTHMS, 'mid');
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
      const secondHalf = { startBar: section.endBar - hatBars, bars: hatBars };
      addLearnedHats(builder, { ...hats, section: secondHalf, velocity: INTRO_HAT_VELOCITY });
      continue;
    }
    if (section.name === 'breakdown') {
      builder.pattern('shaker', start, 'gogogogogogogogo', { bars: 8 });
      continue;
    }
    addLearnedHats(builder, { ...hats, section });
    builder.pattern('shaker', start, 'go.ogo.ogo.ogo.o', { bars });
    const clapBars = section.name === 'outro' ? 8 : bars;
    builder.pattern('clap', start, '....x.......x...', { bars: clapBars });
    if (section.name !== 'outro') {
      addLearnedPercussion(builder, {
        section,
        genreRhythms: RHYTHMS,
        nextBar: percussionRhythm,
        channel: percussion,
        leaveOut: KICK_STEPS
      });
    }
    if (section.name === 'acid' || section.name === 'peak') {
      builder.pattern('tom', start, tomPattern, { bars, note: 43 });
    }
    if (section.name === 'peak') {
      builder.pattern('ride', start, 'x.o.x.o.x.o.x.o.', { bars });
    }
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

function addStabsAndPads(builder, sections, timeline, { channel, random, createArpRandom, gateAt, leadPlaysAt }) {
  const rhythm = STAB_RHYTHMS[random.weighted(STAB_WEIGHTS)];
  const voiced = voiceTimeline(timeline, { low: 55, high: 72, voices: 4 });
  const chordNotesAt = beat => notesAt(voiced, beat);
  for (const section of sectionsNamed(sections, 'groove', 'breakdown', 'peak', 'groove2')) {
    const startBar = section.name === 'groove' ? section.startBar + section.bars * STAB_ENTRY_SHARE : section.startBar;
    for (let bar = startBar; bar < section.endBar; bar += STAB_PHRASE_BARS) {
      const isAnswer = (bar - section.startBar + STAB_PHRASE_BARS) % RIFF_BARS === 0;
      // Never over the lead, since two melodies at once would be hard to follow.
      if (isAnswer && !leadPlaysAt(bar)) {
        addRateArp(builder, {
          channel,
          startBeat: beatOf(bar),
          beats: beatOf(STAB_PHRASE_BARS),
          chordNotesAt,
          rates: ARP_RATES,
          // The same draws every time, so that it is the same answer.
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
