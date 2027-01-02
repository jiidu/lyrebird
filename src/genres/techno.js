/*
 * Driving techno in the DJ-friendly form of 16- and 32-bar blocks:
 *   intro → groove → acid → breakdown → peak → groove 2 → outro
 * Minor or Phrygian, 128–134 bpm, harmony moving only every four bars. The interest comes from
 * evolving loops: a distorted kick with rumble underneath, polyrhythmic percussion, a snarling 303-style
 * acid line over the chord's own notes that leaves its rhythm for another and comes back while its filter sweeps, a
 * rolling, driving or metallic bass that takes its place or turns with it, a
 * distorted reese bass growling between the kicks, and dub chord stabs echoing through the delay.
 */

import { PROGRESSIONS, diatonicSevenths } from '../compose/harmony.js';
import { addAcidLine, createAcidRhythms } from '../compose/acid.js';
import { createBuildUps } from '../compose/build-ups.js';
import { BREAKBEATS, addBreakbeat } from '../compose/breakbeats.js';
import { addEffectMoves } from '../compose/effect-moves.js';
import { addEnvelopeMoves } from '../compose/envelope-moves.js';
import { addGaps } from '../compose/gaps.js';
import { createFigurePlayer } from '../compose/figures.js';
import { LEAD_GATE_MOTIONS, createKnobMotion } from '../compose/gate.js';
import { HOOK_MOODS, addLead, createHook } from '../compose/lead.js';
import { formByTurns, startGenreSong, sectionsNamed, addRumble } from '../compose/arrangement.js';
import { ARPEGGIO_FIGURES } from './trance-parts.js';
import {
  ACID_ENTRY_BARS,
  ACID_GATE_BEATS,
  ACID_GLIDE_BEATS,
  ACID_GLIDE_MOTIONS,
  ACID_HIGHEST,
  ACID_SWEEPS,
  ACID_TENSION,
  BARS_PER_CHORD,
  BASSLINES,
  BREAK_CHANNELS,
  BREAK_OPTIONS,
  BREAK_SECTIONS,
  BUILD_UPS,
  CHANNELS,
  DIRT_MOVES,
  DIRT_MOVE_CHANCE,
  EFFECT_MOVES,
  ENVELOPE_MOVES,
  FILTER_MOVES,
  FILTER_MOVE_CHANCE,
  FORM,
  KICK_CHANNELS,
  LEAD_CENTER,
  LEAD_CHANCE,
  LEAD_CHANNEL,
  LEAD_HIGHEST,
  LEAD_REPEATS,
  LEAD_SECTIONS,
  PERCUSSION_CHANNELS,
  REESE_OPENNESS,
  RHYTHM_GAPS,
  RUMBLE_LOW,
  SHORT_FORMS,
  STAB_CHANNELS,
  TECHNO_BASS_STYLES
} from './techno-sounds.js';
import {
  acidPlaysAt,
  addAmbientPads,
  addDrums,
  addOtherBass,
  addReese,
  addStabsAndPads,
  addTransitions,
  createAcidVoices,
  rumbleParts
} from './techno-parts.js';

/**
 * Besides the common options, form: 'short' composes a one-minute version that loops as a whole, and round
 * (0, 1, 2...) gives the same song new chords, another bassline and stab rhythm, other gaps and another ambient part.
 * bassline: 'acid', 'other' or 'turns' decides who plays it; without it every round draws its own.
 */
export function generateTechno(options = {}) {
  const round = options.round ?? 0;
  const isShort = options.form === 'short';
  const { random, key, sections, totalBars, timeline, builder, finish } = startGenreSong(options, {
    genre: 'techno',
    title: 'Techno',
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
    delay: { beats: 0.75, feedback: 0.5 }
  });
  const roundRandom = part => random.fork(round === 0 ? part : `${part} round ${round}`);
  // Dub stabs and pads are seventh chords.
  const seventhTimeline = diatonicSevenths(timeline, key);

  const bassRandom = roundRandom('bassline');
  const bassline = options.bassline ?? bassRandom.pick(BASSLINES);
  const bassStyle = bassRandom.pick(TECHNO_BASS_STYLES);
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
    createArpRandom: () => roundRandom('stab arpeggio'),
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
