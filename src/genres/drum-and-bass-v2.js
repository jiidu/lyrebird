/*
 * Modern drum and bass at 172–176 bpm in 16-bar blocks:
 *   intro → build → drop → breakdown → second drop → outro
 * A two-step beat with the snare on 2 and 4, ghost notes and a chopped break layered quietly on top. Under it a
 * clean sub, and over the sub a mid-range bass whose sound keeps moving. There are two genres of it. Drum and bass is
 * dark and plain: one bass rolls on nearly one note under held minor chords and an echoing stab. Liquid drum and bass
 * has warm basses under chords, and a short hook on a lead.
 */

import { PROGRESSIONS, diatonicSevenths } from '../compose/harmony.js';
import { addBassPhrases } from '../compose/bass-phrases.js';
import { createBuildUps } from '../compose/build-ups.js';
import { addEffectMoves } from '../compose/effect-moves.js';
import { addEnvelopeMoves } from '../compose/envelope-moves.js';
import { RINGING_FIGURES, createFigurePlayer } from '../compose/figures.js';
import { addGaps } from '../compose/gaps.js';
import { createKnobMotion } from '../compose/gate.js';
import { addLead, createHook } from '../compose/lead.js';
import {
  addLearnedHats,
  addLearnedPercussion,
  createLearnedRhythm,
  drawBassRhythms,
  likelihoodOf
} from '../compose/learned-beats.js';
import { ELECTRONIC_RHYTHMS } from '../learned/electronic-rhythms.js';
import { formByTurns, sectionsNamed, startGenreSong } from '../compose/arrangement.js';
import {
  BARKING_KEYS,
  BEATLESS,
  BREAK_ENTRY_SHARE,
  BUILD_UPS,
  CRACKING_SNARE,
  CRUSHER,
  DARK_BASS,
  DARK_PAD,
  DARK_STAB_RHYTHMS,
  DROPS,
  EFFECT_MOVE_CHANCE,
  ENVELOPE_MOVES,
  FILLS,
  FILL_BARS,
  FILTER_MOTION_BEATS,
  FLANGER,
  FORM,
  GROOVE_BARS,
  HEAVY_KICK,
  HOOK_RANGE,
  HOOK_STEP_BEATS,
  KEYS_SATURATION,
  KICKS,
  KICK_CHANNELS,
  KICK_TURN_BARS,
  LEAD_CHANNELS,
  PHASER,
  PLAIN_BASSLINE,
  PUNCHY_KICK,
  RIDE,
  RIDE_ENTRY_SHARE,
  ROLLING_REESE,
  SHAKER,
  SHORT_FORMS,
  SHORT_SAW_LEAD,
  SNARE,
  SUB_LOW,
  SWING,
  TIGHT_KICK,
  TIGHT_RIDE,
  WARM_BASS,
  WOBBLE,
  addBreakLayer,
  addDarkChords,
  addDropChords,
  addIntroAndOutroPads,
  addOpeningPads,
  addTransitions,
  beatOf,
  introduceHook,
  laterPart,
  sectionChords,
  swellingCutoff
} from './drum-and-bass.js';

const BEATS_PER_BAR = 4;
const STEP_BEATS = 0.25;
const BARS_PER_CHORD = 4;

const RHYTHMS = ELECTRONIC_RHYTHMS.drumAndBass;

/** How likely each of them is, by where the lows of real drum and bass are heard. */
const KICK_WEIGHTS = KICKS.map(({ main }) => likelihoodOf(main, RHYTHMS, 'low'));
/** The 16ths of the snare and of the usual kicks, which need no ghost note. */
const BACKBEAT_STEPS = [0, 4, 10, 12];
/** From the softest ghost note up. */
const SOFTEST_GHOST = 0.2;
const GHOST_VELOCITY = 0.55;

/**
 * The styles of a drop: the bassline (see compose/bass-phrases.js), how its filter moves as [start, end] of half a bar,
 * whether chords play over it and what holds them. The rhythms of the basslines are learned.
 */
const STYLES = {
  roller: {
    channels: ['reese'],
    longestNote: 4,
    slideChance: 0.3,
    filterMotions: [
      [0.6, 1.1],
      [1.1, 0.6],
      [0.8, 0.8],
      [0.7, 1.4]
    ],
    hasChords: true
  },
  /** The other liquid style: a round, warm bass under the chords and a choir. */
  liquid: {
    channels: ['warmBass'],
    longestNote: 5,
    slideChance: 0.35,
    filterMotions: [
      [0.7, 1.2],
      [1.2, 0.8],
      [1, 1]
    ],
    hasChords: true,
    padChannel: 'choir'
  },
  /** A hollow, growling bass on notes as even as those of the roller. */
  dark: {
    channels: ['darkBass'],
    ...PLAIN_BASSLINE,
    hasChords: false
  }
};
/** The roller without its chords: long notes that run into each other. */
STYLES.rolling = {
  ...STYLES.roller,
  ...PLAIN_BASSLINE,
  filterMotions: null,
  hasChords: false
};
const LIQUID_STYLES = [STYLES.roller, STYLES.liquid];
const PLAIN_STYLES = [STYLES.rolling, STYLES.dark];

const RHYTHM_GAPS = {
  shaker: { chance: 0.35, gaps: ['beat', 'tail'] },
  breakHat: { chance: 0.35, gaps: ['beat'] }
};
/** The effects each layer takes turns with (see compose/effect-moves.js). The kick and the sub have none. */
const EFFECT_MOVES = {
  reese: { phaser: 0.75, wobble: 0.5 },
  darkPad: { phaser: 0.6 },
  darkStab: { longReverb: 0.6 },
  keys: { delay: 0.95, longReverb: 0.6 },
  pad: { phaser: 0.6 },
  breakSnare: { flanger: 0.6, highpass: 1200, delay: 0.3 },
  breakHat: { flanger: 0.6, crusher: 0.5 },
  // The hats carry most of the brightness, which real drum and bass moves from bar to bar.
  closedHat: { cutoff: 4000 },
  keysLead: { delay: 0.7, longReverb: 0.6 },
  sawLead: { delay: 0.65, phaser: 0.6 },
  warmBass: { phaser: 0.5 },
  darkBass: { phaser: 0.6 }
};

/**
 * The levels, filters and ducking below follow what was measured in real drum and bass (see tools/learn): a lighter sub, hats that are
 * as clear as the snare, a fuller middle around 1 to 3 kHz, and a beat that ducks the rest by only 3 dB.
 */
const KICK_CHANNEL = { sidechainSource: true, highpass: 42 };
/** What the mid-range basses share: they leave the low end to the sub and duck under the kick and the snare. */
const MID_BASS = { sidechain: 0.25, highpass: 180, minIntensity: 0.3, eq: { mid: 12, midFrequency: 1700 } };
const LEAD_CHANNEL = { delay: 0.4, reverb: 0.3, sidechain: 0.2, highpass: 350, minIntensity: 0.6 };

const CHANNELS = {
  kick: { instrument: PUNCHY_KICK, volume: -6.5, ...KICK_CHANNEL },
  tightKick: { instrument: TIGHT_KICK, volume: -6.5, ...KICK_CHANNEL },
  heavyKick: { instrument: HEAVY_KICK, volume: -6.5, ...KICK_CHANNEL },
  snare: {
    instrument: CRACKING_SNARE,
    volume: 0,
    eq: { mid: 4, midFrequency: 1800 },
    lowpass: 11000,
    // The snare ducks the rest as the kick does, so the whole mix pumps with the two-step beat.
    sidechainSource: true,
    highpass: 120,
    reverb: 0.1,
    inserts: [{ type: 'saturation', drive: 3, mix: 0.4 }]
  },
  ghostSnare: { instrument: CRACKING_SNARE, volume: -4, highpass: 250, reverb: 0.08 },
  closedHat: { instrument: 'closedHat', volume: 8, pan: 0.3, lowpass: 9500 },
  shaker: { instrument: 'shaker', volume: -12, pan: -0.5, minIntensity: 0.3 },
  ride: { instrument: TIGHT_RIDE, volume: -12, pan: 0.25, minIntensity: 0.5 },
  // The break is texture: thinned out so that the kick and the snare keep their punch.
  breakKick: { instrument: 'breakKick', volume: -14, highpass: 200 },
  breakSnare: { instrument: 'breakSnare', volume: -13, highpass: 400, reverb: 0.08, inserts: [FLANGER] },
  breakHat: { instrument: TIGHT_RIDE, volume: -14, pan: -0.15, inserts: [CRUSHER, FLANGER] },
  sub: { instrument: 'subBass', volume: -13, sidechain: 0.25, highpass: 42, lowpass: 160 },
  reese: { instrument: ROLLING_REESE, volume: -8, ...MID_BASS, inserts: [PHASER, WOBBLE] },
  warmBass: { instrument: WARM_BASS, volume: -8, ...MID_BASS, inserts: [PHASER] },
  darkBass: { instrument: DARK_BASS, volume: -10, ...MID_BASS, inserts: [PHASER] },
  // Short chords with room between them: the echo and the chorus tie them to the pads.
  keys: {
    instrument: BARKING_KEYS,
    volume: -13.5,
    delay: 0.65,
    reverb: 0.4,
    sidechain: 0.2,
    highpass: 250,
    eq: { mid: 5, midFrequency: 1800 },
    inserts: [KEYS_SATURATION, { type: 'chorus', mix: 0.35 }]
  },
  pad: {
    instrument: 'warmPad',
    volume: -4,
    reverb: 0.5,
    sidechain: 0.25,
    highpass: 200,
    inserts: [{ type: 'chorus', mix: 0.4 }, PHASER]
  },
  choir: { instrument: 'choir', volume: -7, reverb: 0.5, sidechain: 0.25, highpass: 200 },
  darkPad: {
    instrument: DARK_PAD,
    volume: -1,
    reverb: 0.4,
    sidechain: 0.25,
    highpass: 170,
    eq: { mid: 6, midFrequency: 1600 },
    inserts: [{ type: 'chorus', mix: 0.4 }, PHASER]
  },
  darkStab: {
    instrument: 'stab',
    volume: -1,
    delay: 0.6,
    reverb: 0.4,
    sidechain: 0.2,
    highpass: 250,
    eq: { mid: 6, midFrequency: 1800 }
  },
  sawLead: { instrument: SHORT_SAW_LEAD, volume: -8, ...LEAD_CHANNEL, inserts: [PHASER] },
  keysLead: { instrument: BARKING_KEYS, volume: -6, ...LEAD_CHANNEL, inserts: [KEYS_SATURATION] },
  crash: { instrument: 'crash', volume: -8, reverb: 0.3 },
  riser: { instrument: 'riser', volume: -4, reverb: 0.3 },
  pulseRiser: { instrument: 'pulseRiser', volume: -3, reverb: 0.3 },
  reverseCymbal: { instrument: 'reverseCymbal', volume: -7, reverb: 0.3 },
  tom: { instrument: 'tom', volume: -9, pan: -0.2, reverb: 0.2 },
  impact: { instrument: 'impact', volume: -8, reverb: 0.4 }
};

/**
 * Besides the common options, form: 'short' composes a version of about a minute that loops as a whole, and round
 * (0, 1, 2...) gives the same song new chords, basslines, drop styles and hooks over the same kind of drums.
 */
export function generateDrumAndBassV2(options = {}) {
  return compose(options, {
    title: 'Drum and bass (v2)',
    modes: ['minor', 'minor', 'phrygian'],
    dropStyles: random => random.shuffle(PLAIN_STYLES),
    progressions: PROGRESSIONS.drumAndBass,
    isMelodic: false
  });
}

/** The same beats with liquid drops, chords and a hook. */
export function generateLiquidDrumAndBassV2(options = {}) {
  return compose(options, {
    title: 'Liquid drum and bass (v2)',
    // Its chords lean on the minor dominant, which the Phrygian mode does not have.
    modes: 'minor',
    dropStyles: () => LIQUID_STYLES,
    progressions: PROGRESSIONS.liquidDrumAndBass,
    isMelodic: true
  });
}

/**
 * dropStyles gives the styles that the drops take in turns, from round to round too. isMelodic adds the hook, and the
 * gaps in the hats that go with it: a plain bassline needs an unbroken beat.
 */
function compose(options, { title, modes, dropStyles, progressions, isMelodic }) {
  const round = options.round ?? 0;
  const isShort = options.form === 'short';
  const { random, key, sections, totalBars, romans, builder, finish } = startGenreSong(options, {
    genre: 'drumAndBass',
    title,
    keys: ['F', 'F#', 'G', 'E', 'A', 'D'],
    mode: modes,
    tempos: [172, 174, 174, 176],
    form: isShort ? formByTurns(SHORT_FORMS, round) : FORM,
    progressions,
    round,
    barsPerChord: BARS_PER_CHORD,
    channels: CHANNELS,
    reverb: 'plate',
    longReverb: 'cavern',
    delay: { beats: 0.75, feedback: 0.4 },
    swing: SWING
  });
  const roundRandom = part => random.fork(round === 0 ? part : `${part} round ${round}`);
  const timeline = diatonicSevenths(sectionChords(key, sections, romans), key);
  const styles = dropStyles(random.fork('styles'));

  addDrums(builder, sections, random.fork('drums'), roundRandom('kick sounds').shuffle(KICK_CHANNELS));
  sectionsNamed(sections, ...DROPS).forEach((section, index) => {
    const style = styles[(round * DROPS.length + index) % styles.length];
    const styleRandom = roundRandom(section.name);
    addBassPhrases(builder, {
      subChannel: 'sub',
      section,
      timeline,
      low: SUB_LOW,
      random: styleRandom,
      cutoffAt: style.filterMotions
        ? createKnobMotion(styleRandom.fork('filter'), totalBars, {
            motions: style.filterMotions,
            beatsPerMotion: FILTER_MOTION_BEATS
          })
        : swellingCutoff,
      style: {
        ...style,
        rhythms: drawBassRhythms(styleRandom.fork('bass rhythm'), RHYTHMS, {
          startsOnRoot: true
        })
      }
    });
    if (style.hasChords) {
      addDropChords(builder, section, timeline, styleRandom.fork('chords'), style.padChannel);
    } else {
      addDarkChords(builder, section, timeline, roundRandom('dark chords').pick(DARK_STAB_RHYTHMS));
    }
  });
  addIntroAndOutroPads(builder, sections, timeline);
  const beatless = sectionsNamed(sections, ...BEATLESS);
  addOpeningPads(builder, beatless, timeline);
  if (isMelodic) {
    const hook = createHook(roundRandom('hook'), { stepBeats: HOOK_STEP_BEATS });
    const keysFigure = roundRandom('keys figure').pick(RINGING_FIGURES);
    introduceHook(createFigurePlayer(builder, timeline, { keys: keysFigure }), beatless, timeline, hook);
    addLead(builder, {
      hook,
      channels: LEAD_CHANNELS,
      sections: sectionsNamed(sections, ...DROPS),
      timeline,
      random: roundRandom('lead'),
      range: HOOK_RANGE
    });
    addGaps(builder, { parts: RHYTHM_GAPS, totalBars, random: roundRandom('gaps') });
  }
  addEffectMoves(builder, {
    moves: EFFECT_MOVES,
    totalBars,
    random: roundRandom('effects'),
    chance: EFFECT_MOVE_CHANCE
  });
  addEnvelopeMoves(builder, { moves: ENVELOPE_MOVES, totalBars, random: roundRandom('envelopes') });
  addTransitions(builder, sections, createBuildUps(roundRandom('build-ups'), BUILD_UPS));
  return finish(isShort ? undefined : 'build');
}

/** kicks are the channels of the kick, the second one for the second drop. */
function addDrums(builder, sections, random, [firstKick, secondKick]) {
  for (const section of sections) {
    const kick = section.name === 'drop 2' ? secondKick : firstKick;
    if (section.name === 'intro') {
      addIntroDrums(builder, section, random, kick);
    } else if (section.name === 'outro') {
      addBeat(builder, section, random, kick);
      addTops(builder, section, random);
    } else if (DROPS.includes(section.name)) {
      addBeat(builder, section, random, kick);
      addTops(builder, section, random);
      addBreakLayer(builder, laterPart(section, BREAK_ENTRY_SHARE));
      const ridePart = laterPart(section, RIDE_ENTRY_SHARE);
      builder.pattern('ride', beatOf(ridePart.startBar), RIDE, { bars: ridePart.bars });
    }
  }
}

/** For mixing: hats and the break alone, joined by the beat halfway. */
function addIntroDrums(builder, section, random, kick) {
  addTops(builder, section, random);
  addBreakLayer(builder, section);
  addBeat(builder, laterPart(section, 0.5), random, kick);
}

/** Kick, snare and ghost notes: a groove for eight bars at a time, ending in a fill. */
function addBeat(builder, section, random, kick) {
  const ghostRhythm = createLearnedRhythm(random.fork('ghosts'), RHYTHMS, 'mid');
  let kicks = null;
  for (let bar = 0; bar < section.bars; bar++) {
    const beat = beatOf(section.startBar + bar);
    if (bar % GROOVE_BARS === 0) {
      kicks = KICKS[random.weighted(KICK_WEIGHTS)];
    }
    if ((bar + 1) % FILL_BARS === 0) {
      const fill = random.pick(FILLS);
      builder.pattern(kick, beat, fill.kick);
      builder.pattern('snare', beat, fill.snare);
      continue;
    }
    builder.pattern(kick, beat, (bar + 1) % KICK_TURN_BARS === 0 ? kicks.turn : kicks.main);
    builder.pattern('snare', beat, SNARE);
    addLearnedPercussion(builder, {
      section: { startBar: section.startBar + bar, bars: 1 },
      genreRhythms: RHYTHMS,
      nextBar: ghostRhythm,
      channel: 'ghostSnare',
      leaveOut: BACKBEAT_STEPS,
      soft: SOFTEST_GHOST,
      velocity: GHOST_VELOCITY
    });
  }
}

function addTops(builder, section, random) {
  const nextBar = createLearnedRhythm(random.fork('hats'), RHYTHMS, 'high');
  addLearnedHats(builder, { section, genreRhythms: RHYTHMS, nextBar, closed: 'closedHat' });
  builder.pattern('shaker', beatOf(section.startBar), SHAKER, { bars: section.bars });
}
