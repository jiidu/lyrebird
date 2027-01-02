/*
 * Jazz for a small combo in a late bar, at about 145 bpm:
 *   head → solo → breakdown → solo → head
 * A double bass walks in quarter notes, a ride cymbal and brushes swing over it, and a piano or a guitar answers with
 * short chords. Two soloists, one of them usually on a trumpet or a saxophone, take turns from one part to the next. The
 * head states a simple theme. The solo plays short phrases on the same chords, each of them said twice
 * with another ending, so that it has a thread to follow. In the breakdown the drums rest and the bass plays in two.
 */

import { PROGRESSIONS } from '../compose/harmony.js';
import { addEffectMoves } from '../compose/effect-moves.js';
import { addEnvelopeMoves } from '../compose/envelope-moves.js';
import { addMelody } from '../compose/anthem.js';
import { formByTurns, sectionsNamed, startGenreSong } from '../compose/arrangement.js';
import {
  BARS_PER_CHORD,
  CHANNELS,
  COMP_CHANNELS,
  EFFECT_MOVES,
  EFFECT_MOVE_CHANCE,
  ENVELOPE_MOVES,
  FORM,
  FRONT_LINES,
  HEAD_PLACEMENT,
  HORNS,
  SAME_PLAYER,
  SHORT_FORMS
} from './jazz-sounds.js';
import {
  addBass,
  addComping,
  addDrums,
  addHeldChords,
  addSolo,
  createHornPlayer,
  createTheme,
  swungHook,
  tiedHook
} from './jazz-parts.js';

/** Takes the common options, form: 'short' for a one-minute version, and round, as the other genres do. */
export function generateJazz(options = {}) {
  return composeJazz(options, { title: 'Jazz', addDrums, addBass, addSolo });
}

/**
 * The song that the combo plays. The players decide how: jazz-v2.js has others in the place of these.
 * @param {object} options
 * @param {object} players
 * @param {string} players.title
 * @param {(builder:object, sections:object[], random:object) => void} players.addDrums
 * @param {(builder:object, sections:object[], timeline:object[], random:object) => void} players.addBass
 * @param {(builder:object, section:object, timeline:object[], solo:object) => void} players.addSolo
 * @param {(slide:object, seconds:number) => object} [players.touchOfHorn] The slide into a note and its length, as the
 *   event fields that a horn plays it with.
 */
export function composeJazz(options, { title, addDrums, addBass, addSolo, touchOfHorn }) {
  const round = options.round ?? 0;
  const isShort = options.form === 'short';
  const { random, key, sections, totalBars, timeline, builder, finish } = startGenreSong(options, {
    genre: 'jazz',
    title,
    keys: ['C', 'D', 'F', 'G', 'A', 'A#'],
    mode: 'minor',
    // Slower songs dragged: one was liked only when it was sped up to 160.
    tempos: [134, 138, 144, 150, 158],
    form: isShort ? formByTurns(SHORT_FORMS, round) : FORM,
    progressions: PROGRESSIONS.jazz,
    round,
    barsPerChord: BARS_PER_CHORD,
    channels: CHANNELS,
    reverb: 'chamber',
    longReverb: 'hall',
    delay: { beats: 1, feedback: 0.2 }
  });
  const roundRandom = part => random.fork(round === 0 ? part : `${part} round ${round}`);
  const soloistRandom = roundRandom('soloists');
  const soloists = soloistRandom.shuffle(soloistRandom.pick(FRONT_LINES));
  const soloistOf = section => soloists[sections.indexOf(section) % soloists.length];
  const compChannel = roundRandom('comping sound').pick(
    COMP_CHANNELS.filter(channel => !soloists.some(soloist => SAME_PLAYER[soloist] === channel))
  );
  const theme = swungHook(createTheme(roundRandom('theme')));
  const themeFor = soloist => (HORNS.includes(soloist) ? tiedHook(theme) : theme);
  const partsWithBeat = sections.filter(({ name }) => name !== 'breakdown');

  addDrums(builder, partsWithBeat, roundRandom('drums'));
  addBass(builder, sections, timeline, roundRandom('bass'));
  addComping(builder, partsWithBeat, timeline, { channel: compChannel, random: roundRandom('comping') });
  addHeldChords(builder, sectionsNamed(sections, 'breakdown'), timeline, compChannel);
  const hornPlayer = createHornPlayer(builder, { timeline, key, touchOfHorn });
  const playerFor = soloist => (HORNS.includes(soloist) ? hornPlayer : builder);
  for (const section of sectionsNamed(sections, 'head', 'breakdown')) {
    addMelody(playerFor(soloistOf(section)), section, timeline, {
      hook: themeFor(soloistOf(section)),
      channel: soloistOf(section),
      placement: HEAD_PLACEMENT
    });
    hornPlayer.finishTune();
  }
  for (const section of sectionsNamed(sections, 'solo')) {
    addSolo(playerFor(soloistOf(section)), section, timeline, {
      key,
      channel: soloistOf(section),
      random: roundRandom(`solo at ${section.startBar}`)
    });
  }
  addEffectMoves(builder, {
    moves: EFFECT_MOVES,
    totalBars,
    random: roundRandom('effects'),
    chance: EFFECT_MOVE_CHANCE
  });
  addEnvelopeMoves(builder, { moves: ENVELOPE_MOVES, totalBars, random: roundRandom('envelopes') });
  return finish();
}
