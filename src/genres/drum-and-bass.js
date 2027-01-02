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
import { formByTurns, sectionsNamed, startGenreSong } from '../compose/arrangement.js';
import {
  BARS_PER_CHORD,
  BEATLESS,
  BUILD_UPS,
  CHANNELS,
  DARK_STAB_RHYTHMS,
  DROPS,
  EFFECT_MOVES,
  EFFECT_MOVE_CHANCE,
  ENVELOPE_MOVES,
  FILTER_MOTION_BEATS,
  FORM,
  HOOK_RANGE,
  HOOK_STEP_BEATS,
  KICK_CHANNELS,
  LEAD_CHANNELS,
  LIQUID_STYLES,
  PLAIN_STYLES,
  RHYTHM_GAPS,
  SHORT_FORMS,
  SUB_LOW,
  SWING
} from './drum-and-bass-sounds.js';
import {
  addDarkChords,
  addDropChords,
  addDrums,
  addIntroAndOutroPads,
  addOpeningPads,
  addTransitions,
  introduceHook,
  sectionChords,
  swellingCutoff
} from './drum-and-bass-parts.js';

/**
 * Besides the common options, form: 'short' composes a version of about a minute that loops as a whole, and round
 * (0, 1, 2...) gives the same song new chords, basslines, drop styles and hooks over the same kind of drums.
 */
export function generateDrumAndBass(options = {}) {
  return compose(options, {
    title: 'Drum and bass',
    modes: ['minor', 'minor', 'phrygian'],
    dropStyles: random => random.shuffle(PLAIN_STYLES),
    progressions: PROGRESSIONS.drumAndBass,
    isMelodic: false
  });
}

/** The same beats with liquid drops, chords and a hook. */
export function generateLiquidDrumAndBass(options = {}) {
  return compose(options, {
    title: 'Liquid drum and bass',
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
      style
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
