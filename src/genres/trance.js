/*
 * Dark club trance at about 134 bpm in 16- and 32-bar blocks:
 *   intro → groove → breakdown → climax → groove 2 → outro
 * A heavy kick, an open hat halfway to the next one and a driven bass that only plays between the kicks. Over them runs
 * a low sequence in 16ths that circles the root while its filter opens slowly, dub stabs that echo in the grooves, and
 * chords chopped by a gate in the climax. The sequence goes on, quietly, when the beat rests. The basses, stabs and leads are those of the techno songs that sound the most
 * like trance. It is meant to be hypnotic rather than uplifting: the harmony hardly leaves the minor tonic, the sequence
 * has no thirds, and the melody is a few long, low notes that the breakdown introduces without drums and the climax
 * brings back.
 */

import { PROGRESSIONS, diatonicSevenths, notesAt, voiceTimeline } from '../compose/harmony.js';
import { ROLLS, createBuildUps } from '../compose/build-ups.js';
import { addBassPhrases } from '../compose/bass-phrases.js';
import { createKnobMotion } from '../compose/gate.js';
import { addEffectMoves } from '../compose/effect-moves.js';
import { addEnvelopeMoves } from '../compose/envelope-moves.js';
import { HOOK_MOODS, createHook } from '../compose/lead.js';
import { STAB_RHYTHMS, addStabs } from '../compose/stabs.js';
import { INSTRUMENT_PRESETS } from '../instruments/presets.js';
import { parsePattern } from '../music/notation.js';
import { sectionsNamed, startGenreSong } from '../compose/arrangement.js';
import { BASS_LOW, BASS_STYLES, DRIVING_BASS, NOISE_HISS, SIZZLING_HAT, bassOpenness } from './club-sounds.js';
import {
  ARPEGGIO_FIGURES,
  CLUB_KICK,
  GROOVES,
  HYPNOTIC_WALKS,
  PLUCK_CHANNEL,
  PLUCK_MOVES,
  SAW_ARP_CHANNEL,
  SAW_ARP_MOVES,
  addArpeggio,
  addTranceMelody,
  addTransitions,
  drawBreakdownStyle,
  tranceForm
} from './trance-parts.js';

const BEATS_PER_BAR = 4;
const STEP_BEATS = 0.25;
const STEPS_PER_BEAT = 4;
const BARS_PER_CHORD = 4;

/** The round draws one of each of these. */
export const KICK_CHANNELS = ['kick', 'softKick'];
export const ARP_CHANNELS = ['arp', 'pluckArp'];
/** Plays the melody as an arpeggio: the long notes of the saw and the square were dull. */
export const LEAD_CHANNEL = 'sawArp';
export const STAB_CHANNELS = ['stab', 'keysStab'];
/** The basses of techno without the notes that land on the beat, which belongs to the kick in trance. */
const TRANCE_BASS_STYLES = BASS_STYLES.map(style => ({ ...style, rhythms: style.rhythms.map(clearTheBeats) }));
/** The low-pass of the arpeggio over a section, in Hz: [start, end]. */
const ARP_CUTOFFS = {
  intro: [250, 500],
  groove: [400, 2800],
  breakdown: [300, 1800],
  climax: [2800, 4500],
  'groove 2': [3500, 900],
  outro: [800, 300]
};
/** The trance gate: a held chord that is only let through on these steps. */
export const GATE_RHYTHMS = ['x.xx.xx.x.xx.xx.', 'xx.xx.xx.xx.x.x.', 'x..x..x.x..x..x.'];
const GATE_SHARE = 0.8;

export const EFFECT_MOVES = {
  arp: { delay: 0.6, phaser: 0.6 },
  pluckArp: { delay: 0.6, phaser: 0.6 },
  gatedChords: { phaser: 0.6, longReverb: 0.4 },
  pluck: PLUCK_MOVES,
  stab: { delay: 0.85, longReverb: 0.7, phaser: 0.6 },
  keysStab: { delay: 0.8, longReverb: 0.6 },
  sawArp: SAW_ARP_MOVES
};
export const EFFECT_MOVE_CHANCE = 0.35;
/** Attack and release in seconds. The attacks stay short, so that the rhythm is still heard. */
export const ENVELOPE_MOVES = {
  arp: { attack: [0.003, 0.03], release: [0.12, 0.6] },
  pluckArp: { attack: [0.003, 0.03], release: [0.25, 0.8] },
  gatedChords: { attack: [0.004, 0.05], release: [0.04, 0.3] },
  stab: { attack: [0.003, 0.05], release: [0.25, 0.9] },
  keysStab: { release: [0.5, 1.2] },
  sawArp: { release: [0.08, 0.4] }
};
export const BUILD_UPS = [
  { drum: 'snare', roll: ROLLS.rising, riser: 'riser' },
  { drum: 'snare', roll: ROLLS.halting, riser: 'reverseCymbal' },
  { drum: 'clap', roll: ROLLS.rising, riser: 'riser' },
  { drum: null, riser: 'riser' },
  { drum: null, riser: 'pulseRiser' }
];

/**
 * The gated chords: they open and close at once, so that the gate is heard. Four notes sound at a time, so three saws
 * in each are wide enough and light to play.
 */
export const GATED_SAWS = {
  ...INSTRUMENT_PRESETS.supersawPad,
  oscillators: [{ wave: 'sawtooth', unison: 3, spread: 24, width: 1 }],
  filter: { frequency: 900, q: 0.6, envelope: 0.4, decay: 0.2, sustain: 0.7, keyTrack: 0.3 },
  amp: { attack: 0.004, decay: 0.1, sustain: 0.9, release: 0.04 }
};

export const PHASER = { type: 'phaser', rate: 0.25, stages: 4, frequency: 1200, depth: 900, mix: 0 };
export const KICK_CHANNEL = { sidechainSource: true, highpass: 30 };
const BASS_CHANNEL = { sidechain: 0.6, highpass: 32, minIntensity: 0.4 };
/** Everything above the bass pumps with the kick. */
const ARP_CHANNEL = { delay: 0.3, reverb: 0.2, sidechain: 0.6, highpass: 120, inserts: [PHASER] };
const STAB_CHANNEL = { delay: 0.5, reverb: 0.4, pan: -0.2, sidechain: 0.7, highpass: 300, inserts: [PHASER] };
const CHANNELS = {
  kick: { instrument: CLUB_KICK, volume: -4, ...KICK_CHANNEL },
  softKick: { instrument: 'deepKick', volume: -6, ...KICK_CHANNEL },
  rollingBass: { instrument: 'rollingBass', volume: -5, ...BASS_CHANNEL },
  drivingBass: { instrument: DRIVING_BASS, volume: -9.5, ...BASS_CHANNEL },
  metalBass: { instrument: 'fmBass', volume: -6, ...BASS_CHANNEL },
  clap: { instrument: 'clap', volume: -4, reverb: 0.25 },
  openHat: { instrument: SIZZLING_HAT, volume: 4, pan: -0.1, reverb: 0.08 },
  closedHat: { instrument: 'closedHat', volume: -6, pan: 0.15, minIntensity: 0.3 },
  shaker: { instrument: 'shaker', volume: -13, pan: -0.3, minIntensity: 0.3 },
  ride: { instrument: 'ride', volume: -8, pan: 0.2, minIntensity: 0.5 },
  snare: { instrument: 'breakSnare', volume: -8, reverb: 0.3 },
  crash: { instrument: 'crash', volume: -7, reverb: 0.3, sidechain: 0.4 },
  arp: { instrument: 'arpSynth', volume: -9, pan: -0.1, ...ARP_CHANNEL },
  pluckArp: { instrument: 'pluck', volume: -8, pan: 0.1, ...ARP_CHANNEL },
  gatedChords: {
    instrument: GATED_SAWS,
    volume: -5,
    reverb: 0.3,
    sidechain: 0.6,
    highpass: 220,
    minIntensity: 0.4,
    inserts: [PHASER]
  },
  stab: { instrument: 'stab', volume: -12, ...STAB_CHANNEL },
  keysStab: { instrument: 'electricPiano', volume: -13, ...STAB_CHANNEL },
  sawArp: SAW_ARP_CHANNEL,
  pad: { instrument: 'warmPad', volume: -6, reverb: 0.6, highpass: 150, inserts: [{ type: 'chorus', mix: 0.4 }] },
  pluck: PLUCK_CHANNEL,
  hiss: { instrument: NOISE_HISS, volume: -5, delay: 0.75, reverb: 0.3, longReverb: 0.8 },
  riser: { instrument: 'riser', volume: -4, reverb: 0.3 },
  pulseRiser: { instrument: 'pulseRiser', volume: -3, reverb: 0.3 },
  reverseCymbal: { instrument: 'reverseCymbal', volume: -7, reverb: 0.3 },
  impact: { instrument: 'impact', volume: -8, reverb: 0.4 }
};

/** Takes the common options, form: 'short' for a one-minute version, and round, as the other genres do. */
export function generateTrance(options = {}) {
  const round = options.round ?? 0;
  const isShort = options.form === 'short';
  const { random, key, sections, totalBars, timeline, builder, finish } = startGenreSong(options, {
    genre: 'trance',
    title: 'Trance',
    keys: ['F#', 'A', 'G', 'E', 'F', 'D'],
    mode: ['minor', 'minor', 'phrygian'],
    tempos: [132, 134, 134, 136],
    form: tranceForm(options),
    progressions: PROGRESSIONS.trance,
    round,
    barsPerChord: BARS_PER_CHORD,
    channels: CHANNELS,
    reverb: 'hall',
    longReverb: 'cavern',
    delay: { beats: 0.75, feedback: 0.45 }
  });
  const roundRandom = part => random.fork(round === 0 ? part : `${part} round ${round}`);
  const pickSound = channels => roundRandom(`sound of ${channels[0]}`).pick(channels);
  const seventhTimeline = diatonicSevenths(timeline, key);
  const hook = createHook(roundRandom('hook'), { mood: HOOK_MOODS.hypnotic, isLegato: true });

  const partsWithBeat = sections.filter(({ name }) => name !== 'breakdown');
  addDrums(builder, partsWithBeat, pickSound(KICK_CHANNELS));
  const bassStyle = roundRandom('bass').pick(TRANCE_BASS_STYLES);
  for (const section of partsWithBeat) {
    addBassPhrases(builder, {
      section,
      timeline: seventhTimeline,
      low: BASS_LOW,
      // The same draws every time, so that every section has the same phrase.
      random: roundRandom('bass phrases'),
      cutoffAt: bassOpenness(section),
      style: bassStyle
    });
  }
  const breakdownStyle = drawBreakdownStyle(roundRandom('breakdown style'));
  addArpeggio(builder, breakdownStyle.arpSections(sections), seventhTimeline, {
    channel: pickSound(ARP_CHANNELS),
    walks: HYPNOTIC_WALKS,
    cutoffs: ARP_CUTOFFS,
    random: roundRandom('arpeggio')
  });
  addGrooveStabs(builder, sectionsNamed(sections, ...GROOVES), seventhTimeline, {
    channel: pickSound(STAB_CHANNELS),
    rhythm: roundRandom('stabs').pick(STAB_RHYTHMS),
    gateAt: createKnobMotion(random.fork('stab gate'), totalBars)
  });
  addGatedChords(builder, sectionsNamed(sections, 'climax'), seventhTimeline, roundRandom('gate').pick(GATE_RHYTHMS));
  for (const section of sectionsNamed(sections, 'breakdown')) {
    builder.note('hiss', beatOf(section.startBar), 60, 1.5, 0.9);
  }
  addTranceMelody(builder, sections, seventhTimeline, {
    hook,
    leadChannel: LEAD_CHANNEL,
    leadFigure: roundRandom('lead figure').pick(ARPEGGIO_FIGURES),
    breakdownStyle
  });
  addEffectMoves(builder, {
    moves: EFFECT_MOVES,
    totalBars,
    random: roundRandom('effects'),
    chance: EFFECT_MOVE_CHANCE
  });
  addEnvelopeMoves(builder, { moves: ENVELOPE_MOVES, totalBars, random: roundRandom('envelopes') });
  addTransitions(builder, sections, createBuildUps(roundRandom('build-ups'), BUILD_UPS));
  return finish(isShort ? undefined : 'groove');
}

export const beatOf = bar => bar * BEATS_PER_BAR;

function clearTheBeats(rhythm) {
  return [...rhythm.replaceAll(' ', '')].map((symbol, step) => (step % STEPS_PER_BEAT === 0 ? '.' : symbol)).join('');
}

/** The intro and the outro are for mixing and leave out the clap; only the climax has the ride. */
function addDrums(builder, sections, kickChannel) {
  for (const { name, startBar, bars } of sections) {
    const start = beatOf(startBar);
    builder.pattern(kickChannel, start, 'X...X...X...X...', { bars });
    builder.pattern('openHat', start, '..x...x...x...x.', { bars });
    builder.pattern('shaker', start, 'gogogogogogogogo', { bars });
    if (name !== 'intro' && name !== 'outro') {
      builder.pattern('clap', start, '....x.......x...', { bars });
      builder.pattern('closedHat', start, 'g..og..og..og..o', { bars });
    }
    if (name === 'climax') {
      builder.pattern('ride', start, 'x...x...x...x...', { bars });
    }
  }
}

export function addGrooveStabs(builder, sections, timeline, { channel, rhythm, gateAt }) {
  const voiced = voiceTimeline(timeline, { low: 55, high: 72, voices: 4 });
  const chordNotesAt = beat => notesAt(voiced, beat);
  for (const { startBar, bars } of sections) {
    addStabs(builder, { channel, startBar, bars, rhythm, chordNotesAt, gateAt });
  }
}

export function addGatedChords(builder, sections, timeline, rhythm) {
  const voiced = voiceTimeline(timeline, { low: 48, high: 65, voices: 4 });
  const steps = parsePattern(rhythm);
  for (const { startBar, endBar } of sections) {
    for (let bar = startBar; bar < endBar; bar++) {
      for (const { step, velocity } of steps) {
        const beat = beatOf(bar) + step * STEP_BEATS;
        builder.chord('gatedChords', beat, notesAt(voiced, beat), STEP_BEATS * GATE_SHARE, velocity);
      }
    }
  }
}
