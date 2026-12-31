/*
 * Hardstyle at about 150 bpm in 16- and 32-bar blocks:
 *   intro → reverse bass → breakdown → climax → raw → outro
 * The kick is the main instrument: a punch and a long distorted tail that is tuned to the chords, so that it is the
 * bassline as well, with hardly any other drums around it. The reverse bass part looks back to the early 2000s: a short
 * kick, answered by a bass that swells up between the beats, while a soft sound hints at the melody. The breakdown leaves the melody alone with the chords, the
 * climax plays it with wide saws over the kick (the euphoric side of the genre), and the raw part lets screeches shout it.
 * Only the breakdown has chords: elsewhere the kick and the bass carry the harmony alone.
 */

import { PROGRESSIONS, chordAt, diatonicSevenths } from '../compose/harmony.js';
import { addAnthemBreakdown, addMelody } from '../compose/anthem.js';
import { ROLLS, addBuildUp, createBuildUps } from '../compose/build-ups.js';
import { addEffectMoves } from '../compose/effect-moves.js';
import { addEnvelopeMoves } from '../compose/envelope-moves.js';
import { RINGING_FIGURES, createFigurePlayer } from '../compose/figures.js';
import { HOOK_MOODS, createHook } from '../compose/lead.js';
import { INSTRUMENT_PRESETS } from '../instruments/presets.js';
import { formByTurns, rootInRange, sectionsNamed, startGenreSong } from '../compose/arrangement.js';

const BEATS_PER_BAR = 4;
const STEP_BEATS = 0.25;
const STEPS_PER_BEAT = 4;
const SEMITONES_PER_OCTAVE = 12;
const BARS_PER_CHORD = 2;
/** F1, 44 Hz: the tails of the kicks and the reverse bass stay within an octave from here. */
const KICK_LOW = 29;

const FORM = [
  { name: 'intro', bars: 16 },
  { name: 'reverse bass', bars: 32 },
  { name: 'breakdown', bars: 32 },
  { name: 'climax', bars: 32 },
  { name: 'raw', bars: 32 },
  { name: 'outro', bars: 16 }
];
const KICKED_SECTIONS = ['reverse bass', 'climax', 'raw', 'outro'];
/** In a short part the kick does not rest for longer than this share of it. */
const LONGEST_REST_SHARE = 1 / 4;
/** About a minute, for the demo. The rounds of an endless song take these in turn. */
const SHORT_FORMS = [
  [
    { name: 'reverse bass', bars: 8 },
    { name: 'breakdown', bars: 8 },
    { name: 'climax', bars: 16 },
    { name: 'raw', bars: 8 }
  ],
  [
    { name: 'raw', bars: 16 },
    { name: 'breakdown', bars: 8 },
    { name: 'climax', bars: 16 }
  ],
  [
    { name: 'raw', bars: 8 },
    { name: 'breakdown', bars: 8 },
    { name: 'climax', bars: 16 },
    { name: 'reverse bass', bars: 8 }
  ],
  [
    { name: 'reverse bass', bars: 8 },
    { name: 'raw', bars: 8 },
    { name: 'breakdown', bars: 8 },
    { name: 'climax', bars: 16 }
  ],
  [
    { name: 'reverse bass', bars: 8 },
    { name: 'raw', bars: 16 },
    { name: 'breakdown', bars: 8 },
    { name: 'climax', bars: 8 }
  ]
];

/** The kicks that a round can draw for its climax and for its raw part. */
const CLIMAX_KICKS = ['kick', 'roundKick'];
const RAW_KICKS = ['crunchKick', 'sawKick'];
/** Kicks on each beat of a bar. While the kick plays no beat is skipped: rolls only add to them. */
const STEADY_BAR = [1, 1, 1, 1];
const SHORT_ROLLS = [
  [1, 1, 1, 2],
  [1, 1, 1, 3],
  [1, 2, 1, 2]
];
const LONG_ROLLS = [
  [1, 1, 3, 3],
  [1, 1, 2, 4],
  [1, 2, 3, 4],
  [1, 3, 1, 3]
];
const SHORT_ROLL_BARS = 4;
const LONG_ROLL_BARS = 8;
/** The part that opens the song rolls twice as often as the others. */
const OPENING_ROLL_BARS = 2;
/** The tail stops just before the next kick: the gap is what makes every hit land. */
const KICK_SHARE = 0.92;
/** The hits of a roll after the first are a little softer, so that the beat stays on top. */
const ROLL_VELOCITY = 0.85;

/** Two bars of the bass between the kicks: the second one answers the first. */
const REVERSE_BASS_RHYTHMS = [
  '..X...X...X...X.  ..X...xX..X...xX',
  '..xX..X...xX..X.  ..xX..X...xX..xX',
  '..X...X...xX..X.  ..X...xX..xX..xX',
  '..xX..xX..X...X.  ..X...X...xX..xX'
];
/** The low-pass of the bass over its part, in Hz. */
const REVERSE_BASS_CUTOFFS = [900, 7000];
/** Where the song begins with it, it is half open at once: a song should not begin sleepily. */
const OPENING_BASS_CUTOFFS = [2500, 7000];
const REVERSE_BASS_BARS = 2;
const REVERSE_BASS_STEPS = { X: 2, x: 1 };
const REVERSE_BASS_SHARE = 0.95;

/** Longer notes made the melody heavy; much shorter ones are heard apart from each other. */
const LONGEST_NOTE_BEATS = 1.75;
const SCREECH_CHANNELS = ['screech', 'vowelScreech'];

/** A3 to B4: a melody of warmth rather than of glitter. */
const LEAD_PLACEMENT = { range: { low: 57, high: 71 } };
const LEAD_CHANNELS = ['sawLead', 'wideLead'];
/** The notes between those of the melody start this far below it, so that they hardly ever rise above it. */
const LEAD_REACH = 9;
/** A third of the songs play the short notes as they are; in the others the lead breaks them into eighths. */
const LEAD_FIGURES = [
  null,
  ...RINGING_FIGURES.filter(({ stepBeats }) => stepBeats === 0.5)
    .slice(0, 2)
    .map(figure => ({ ...figure, reach: LEAD_REACH }))
];
/** Who plays the melody first: softly over the reverse bass, and then alone over the chords. */
const SOFT_CHANNELS = ['keys', 'pluck'];
/** Without it the reverse bass part sounded empty. */
const HINT_LEVEL = 0.65;

/** The effects each layer takes turns with, and how far they are turned up (see compose/effect-moves.js). */
const EFFECT_MOVES = {
  screech: { delay: 0.6, longReverb: 0.5, phaser: 0.7 },
  vowelScreech: { delay: 0.6, longReverb: 0.5, phaser: 0.7 },
  reverseBass: { phaser: 0.5 },
  keys: { delay: 0.6, longReverb: 0.4 },
  pluck: { delay: 0.7, longReverb: 0.4 }
};
const EFFECT_MOVE_CHANCE = 0.4;
/** Attack and release in seconds. The reverse bass swells by nature, so its attack may be longer than the others'. */
const ENVELOPE_MOVES = {
  reverseBass: { attack: [0.05, 0.1] },
  screech: { attack: [0.02, 0.05], release: [0.25, 0.5] },
  vowelScreech: { attack: [0.02, 0.05], release: [0.25, 0.5] },
  sawLead: { release: [0.15, 0.5] },
  wideLead: { release: [0.45, 0.9] },
  keys: { release: [0.5, 1] },
  pluck: { release: [0.25, 0.8] }
};

const ROLL_BARS = 4;
const LONGEST_RISER_BARS = 8;
const BUILD_UPS = [
  { drum: 'snare', roll: ROLLS.rising, riser: 'riser' },
  { drum: 'snare', roll: ROLLS.halting, riser: 'pulseRiser' },
  { drum: 'snare', roll: ROLLS.triplets, riser: 'reverseCymbal' },
  { drum: 'clap', roll: ROLLS.rising, riser: 'pulseRiser' },
  { drum: null, riser: 'riser' }
];

/** A short version of the hard techno kick: it leaves the rest of the beat to the reverse bass. */
const SHORT_KICK = { ...INSTRUMENT_PRESETS.rawKick, drive: 24, hold: 0.03, decay: 0.2 };
/** Swells up after the kick instead of hitting: the sound that the genre began with. */
const REVERSE_BASS = {
  engine: 'synth',
  oscillators: [
    { wave: 'sawtooth', unison: 2, spread: 14 },
    { wave: 'square', gain: 0.5 },
    { wave: 'sine', gain: 0.8 }
  ],
  filter: { frequency: 1100, q: 2, envelope: 1.6, attack: 0.07, decay: 0.2, sustain: 0.6, keyTrack: 0.2 },
  amp: { attack: 0.05, decay: 0.2, sustain: 0.9, release: 0.03 },
  body: { drive: 16 },
  gain: 0.3
};
/** The melody's sound: a wall of saws with an octave on top, and a pitch that snaps into place at the start. */
const SAW_LEAD = {
  ...INSTRUMENT_PRESETS.supersawLead,
  filter: { ...INSTRUMENT_PRESETS.supersawLead.filter, frequency: 4200 },
  amp: { attack: 0.004, decay: 0.3, sustain: 0.8, release: 0.15 },
  pitch: { amount: 5, decay: 0.04 },
  body: { drive: 1.8 }
};
/** Thicker below and softer above, with a square an octave down. */
const WIDE_LEAD = {
  ...SAW_LEAD,
  oscillators: [
    { wave: 'sawtooth', unison: 7, spread: 50, width: 0.9 },
    { wave: 'square', octave: -1, unison: 2, spread: 12, gain: 0.35 }
  ],
  filter: { ...SAW_LEAD.filter, frequency: 3200 },
  // Its notes melt into each other.
  amp: { attack: 0.01, decay: 0.5, sustain: 0.8, release: 0.45 }
};
/**
 * A resonant filter that opens over an overdriven saw, while the pitch falls into place. It growls in the middle rather
 * than squeals: a high, narrow filter under a hard drive cuts through everything else.
 */
const SCREECH = {
  engine: 'synth',
  oscillators: [
    { wave: 'sawtooth', unison: 2, spread: 24, width: 0.4 },
    { wave: 'square', octave: -1, gain: 0.5 }
  ],
  filter: { type: 'bandpass', frequency: 650, q: 1.8, envelope: 1.2, attack: 0.05, decay: 0.2, sustain: 0.4 },
  amp: { attack: 0.02, decay: 0.5, sustain: 0.6, release: 0.25 },
  pitch: { amount: 3, decay: 0.09 },
  body: { drive: 10, filters: [{ type: 'lowpass', frequency: 2800, q: 0.6 }] },
  gain: 0.16
};
/** The same through the formants of an open vowel: it shouts rather than whistles. */
const VOWEL_SCREECH = {
  ...SCREECH,
  filter: { frequency: 1500, q: 2, envelope: 1.4, attack: 0.05, decay: 0.2, sustain: 0.5 },
  pitch: { amount: -2, decay: 0.12 },
  body: {
    drive: 10,
    formants: [
      { frequency: 700, q: 4, level: 1 },
      { frequency: 1150, q: 5, level: 0.9 },
      { frequency: 2600, q: 6, level: 0.5 }
    ]
  },
  gain: 0.3
};

/** The pluck of the breakdown: saws that keep ringing, with an octave below them and some drive, so that it is not lame. */
const STRONG_PLUCK = {
  ...INSTRUMENT_PRESETS.pluck,
  oscillators: [
    { wave: 'sawtooth', unison: 5, spread: 30, width: 0.9 },
    { wave: 'square', octave: -1, gain: 0.35 }
  ],
  filter: { ...INSTRUMENT_PRESETS.pluck.filter, frequency: 900, q: 1.5, envelope: 2.6, decay: 0.45, sustain: 0.3 },
  amp: { attack: 0.004, decay: 0.8, sustain: 0.5, release: 0.6 },
  body: { drive: 2 }
};

/** Always on, over the drive that the sounds have themselves: in this genre nothing but the melody is clean. */
const DISTORTION = { type: 'distortion', mix: 0.6 };
/** Every kick ducks the rest of the mix. */
const KICK_CHANNEL = {
  sidechainSource: true,
  highpass: 30,
  // Some of the clean kick stays under the distortion, which cuts the low end.
  inserts: [{ type: 'distortion', mix: 0.35 }]
};
/** Everything melodic makes way for the kick, which fills the spectrum from the bottom to the top. */
const LEAD_CHANNEL = { delay: 0.25, reverb: 0.35, sidechain: 0.4, highpass: 250 };
/** Deeper in the room than the other lead, so that the wide one is not a layer apart. */
const BLENDED_LEAD_CHANNEL = {
  ...LEAD_CHANNEL,
  delay: 0.4,
  reverb: 0.5,
  longReverb: 0.15,
  sidechain: 0.45,
  inserts: [{ type: 'chorus', mix: 0.35 }]
};
const SCREECH_CHANNEL = {
  delay: 0.4,
  reverb: 0.4,
  sidechain: 0.6,
  highpass: 300,
  minIntensity: 0.4,
  inserts: [
    { ...DISTORTION, mix: 0.35 },
    { type: 'phaser', rate: 0.4, stages: 4, frequency: 1300, depth: 1100, mix: 0 }
  ]
};
const SOFT_CHANNEL = { delay: 0.35, reverb: 0.45, sidechain: 0.35, highpass: 150 };

export const CHANNELS = {
  kick: { instrument: 'hardKick', volume: -4, ...KICK_CHANNEL },
  roundKick: { instrument: 'roundHardKick', volume: -4, ...KICK_CHANNEL },
  crunchKick: { instrument: 'crunchHardKick', volume: -3, ...KICK_CHANNEL },
  sawKick: { instrument: 'sawHardKick', volume: -3, ...KICK_CHANNEL },
  shortKick: { instrument: SHORT_KICK, volume: -1, ...KICK_CHANNEL },
  reverseBass: {
    instrument: REVERSE_BASS,
    volume: -1,
    highpass: 32,
    inserts: [DISTORTION, { type: 'phaser', rate: 0.3, stages: 4, frequency: 900, depth: 700, mix: 0 }]
  },
  clap: { instrument: 'clap', volume: -4, reverb: 0.2 },
  openHat: { instrument: 'openHat', volume: 0, pan: -0.1 },
  closedHat: { instrument: 'closedHat', volume: -6, pan: 0.15, minIntensity: 0.3 },
  ride: { instrument: 'ride', volume: -7, pan: 0.2, minIntensity: 0.5 },
  snare: { instrument: 'breakSnare', volume: -8, reverb: 0.25 },
  crash: { instrument: 'crash', volume: -7, reverb: 0.3, sidechain: 0.4 },
  sawLead: { instrument: SAW_LEAD, volume: 1, ...LEAD_CHANNEL },
  wideLead: { instrument: WIDE_LEAD, volume: 2.5, ...BLENDED_LEAD_CHANNEL },
  screech: { instrument: SCREECH, volume: -12, ...SCREECH_CHANNEL },
  vowelScreech: { instrument: VOWEL_SCREECH, volume: -12, ...SCREECH_CHANNEL },
  pad: { instrument: 'warmPad', volume: -7, reverb: 0.6, highpass: 150, inserts: [{ type: 'chorus', mix: 0.4 }] },
  keys: { instrument: 'electricPiano', volume: -2.5, ...SOFT_CHANNEL },
  pluck: { instrument: STRONG_PLUCK, volume: -8, ...SOFT_CHANNEL },
  riser: { instrument: 'riser', volume: -4, reverb: 0.3 },
  pulseRiser: { instrument: 'pulseRiser', volume: -3, reverb: 0.3 },
  reverseCymbal: { instrument: 'reverseCymbal', volume: -7, reverb: 0.3 },
  impact: { instrument: 'impact', volume: -7, reverb: 0.4 }
};

/** Takes the common options, form: 'short' for a one-minute version, and round, as the other genres do. */
export function generateHardstyle(options = {}) {
  return composeHardstyle(options, {
    title: 'Hardstyle',
    tempos: [150, 152, 154, 155, 156],
    form: FORM,
    channels: CHANNELS
  });
}

/**
 * The song with an arrangement and a balance that hardstyle-v2.js sets in its own way.
 * @param {object} options
 * @param {object} style
 * @param {string} style.title
 * @param {number[]} style.tempos
 * @param {Array<{name:string, bars:number}>} style.form The long form.
 * @param {object} style.channels
 * @param {number} [style.barsBeforeKick] How long the intro hints at the melody before its kick comes in.
 * @param {number} [style.kickRestBars] How long the kick rests where one part with it leads to another, at most.
 */
export function composeHardstyle(options, { title, tempos, form, channels, barsBeforeKick = 0, kickRestBars = 0 }) {
  const round = options.round ?? 0;
  const isShort = options.form === 'short';
  const { random, key, sections, totalBars, timeline, builder, finish } = startGenreSong(options, {
    genre: 'hardstyle',
    title,
    keys: ['F', 'F#', 'G', 'A', 'E', 'D'],
    mode: 'minor',
    tempos,
    form: isShort ? formByTurns(SHORT_FORMS, round) : form,
    progressions: PROGRESSIONS.hardstyle,
    round,
    barsPerChord: BARS_PER_CHORD,
    channels,
    reverb: 'plate',
    longReverb: 'cavern',
    delay: { beats: 0.75, feedback: 0.35 }
  });
  const roundRandom = part => random.fork(round === 0 ? part : `${part} round ${round}`);
  const chords = diatonicSevenths(timeline, key);
  const isOpening = section => section === sections[0];
  const hook = createHook(roundRandom('hook'), { mood: HOOK_MOODS.anthem, isLegato: true, develops: true });
  const shortHook = withShortNotes(hook);
  const leadFigure = roundRandom('lead figure').pick(LEAD_FIGURES);
  const leadHook = leadFigure ? hook : shortHook;
  const leadChannel = roundRandom('lead sound').pick(LEAD_CHANNELS);
  const softChannel = roundRandom('breakdown sound').pick(SOFT_CHANNELS);
  const softFigure = roundRandom('breakdown figure').pick(RINGING_FIGURES);
  const kickRandom = roundRandom('kicks');
  const kicks = { climax: kickRandom.pick(CLIMAX_KICKS), raw: kickRandom.pick(RAW_KICKS) };

  const kickedPart = section => withoutRest(section, sections, kickRestBars);
  const playHint = section => {
    const player = createFigurePlayer(builder, chords, { [softChannel]: softFigure });
    addMelody(player, section, chords, { hook, channel: softChannel, level: HINT_LEVEL, placement: LEAD_PLACEMENT });
  };

  for (const section of sectionsNamed(sections, 'intro', 'outro')) {
    const kickBar = section.startBar + (section.name === 'intro' ? barsBeforeKick : 0);
    if (kickBar > section.startBar) {
      playHint(barsBetween(section.startBar, kickBar));
    }
    addHardKicks(builder, barsBetween(kickBar, section.endBar), timeline, { channel: kicks.raw, random: kickRandom });
    addHats(builder, section);
  }
  for (const section of sectionsNamed(sections, 'reverse bass')) {
    addReverseBass(builder, section, chords, {
      kicked: kickedPart(section),
      cutoffs: isOpening(section) ? OPENING_BASS_CUTOFFS : REVERSE_BASS_CUTOFFS,
      random: roundRandom('reverse bass')
    });
    playHint(section);
  }
  for (const section of sectionsNamed(sections, 'breakdown')) {
    const player = createFigurePlayer(builder, chords, { [softChannel]: softFigure, [leadChannel]: leadFigure });
    addAnthemBreakdown(player, section, chords, {
      hook,
      leadHook,
      padChannel: 'pad',
      softChannel,
      leadChannel,
      placement: LEAD_PLACEMENT
    });
  }
  for (const section of sectionsNamed(sections, 'climax')) {
    addHardKicks(builder, kickedPart(section), timeline, { channel: kicks.climax, random: kickRandom });
    const player = createFigurePlayer(builder, chords, { [leadChannel]: leadFigure });
    addMelody(player, section, chords, { hook: leadHook, channel: leadChannel, placement: LEAD_PLACEMENT });
    builder.pattern('ride', beatOf(section.startBar), 'x...x...x...x...', { bars: section.bars });
  }
  for (const section of sectionsNamed(sections, 'raw')) {
    addHardKicks(builder, kickedPart(section), timeline, {
      channel: kicks.raw,
      random: kickRandom,
      shortRollBars: isOpening(section) ? OPENING_ROLL_BARS : SHORT_ROLL_BARS
    });
    addHats(builder, section);
    addClaps(builder, kickedPart(section));
    addScreeches(builder, section, chords, {
      hook: shortHook,
      channels: roundRandom('screeches').shuffle(SCREECH_CHANNELS)
    });
  }
  addEffectMoves(builder, {
    moves: EFFECT_MOVES,
    totalBars,
    random: roundRandom('effects'),
    chance: EFFECT_MOVE_CHANCE
  });
  addEnvelopeMoves(builder, { moves: ENVELOPE_MOVES, totalBars, random: roundRandom('envelopes') });
  addTransitions(builder, sections, createBuildUps(roundRandom('build-ups'), BUILD_UPS));
  return finish(isShort ? undefined : 'reverse bass');
}

const beatOf = bar => bar * BEATS_PER_BAR;

const barsBetween = (startBar, endBar) => ({ startBar, endBar, bars: endBar - startBar });

/** The bars of a section in which the kick plays: it rests at the end when the next section has a kick as well. */
function withoutRest(section, sections, restBars) {
  const next = sections[sections.indexOf(section) + 1];
  const rest = KICKED_SECTIONS.includes(next?.name) ? Math.min(restBars, section.bars * LONGEST_REST_SHARE) : 0;
  return barsBetween(section.startBar, section.endBar - rest);
}

/** A kick on every beat, tuned to the chord, with a short roll every so many bars and a longer one every eighth. */
function addHardKicks(builder, section, timeline, { channel, random, shortRollBars = SHORT_ROLL_BARS }) {
  for (let bar = 0; bar < section.bars; bar++) {
    hitsOfBar(bar, shortRollBars, random).forEach((hits, beatInBar) => {
      const beat = beatOf(section.startBar + bar) + beatInBar;
      const midi = rootInRange(chordAt(timeline, beat), KICK_LOW);
      for (let hit = 0; hit < hits; hit++) {
        builder.note(channel, beat + hit / hits, midi, KICK_SHARE / hits, hit === 0 ? 1 : ROLL_VELOCITY);
      }
    });
  }
}

function hitsOfBar(bar, shortRollBars, random) {
  if ((bar + 1) % LONG_ROLL_BARS === 0) {
    return random.pick(LONG_ROLLS);
  }
  return (bar + 1) % shortRollBars === 0 ? random.pick(SHORT_ROLLS) : STEADY_BAR;
}

function addHats(builder, section) {
  const start = beatOf(section.startBar);
  builder.pattern('openHat', start, '..x...x...x...x.', { bars: section.bars });
  builder.pattern('closedHat', start, 'g.o.g.o.g.o.g.o.', { bars: section.bars });
}

function addClaps(builder, section) {
  builder.pattern('clap', beatOf(section.startBar), '....x.......x...', { bars: section.bars });
}

/** The hats go on through the whole section, the rest only while the kick plays. */
function addReverseBass(builder, section, timeline, { kicked, cutoffs, random }) {
  const start = beatOf(kicked.startBar);
  builder.pattern('shortKick', start, 'X...X...X...X...', { bars: kicked.bars });
  addClaps(builder, kicked);
  addHats(builder, section);
  const rhythm = random.pick(REVERSE_BASS_RHYTHMS);
  const hits = [...rhythm.replaceAll(' ', '')].flatMap((symbol, step) =>
    symbol in REVERSE_BASS_STEPS ? [{ step, steps: REVERSE_BASS_STEPS[symbol] }] : []
  );
  const [closed, open] = cutoffs;
  builder.automate('reverseBass', start, 'cutoff', closed);
  // The jump to the first cutoff takes a moment, and the sweep starts after it.
  builder.automate('reverseBass', start + STEP_BEATS, 'cutoff', open, beatOf(kicked.bars) - STEP_BEATS);
  for (let bar = kicked.startBar; bar < kicked.endBar; bar += REVERSE_BASS_BARS) {
    hits.forEach(({ step, steps }, index) => {
      const beat = beatOf(bar) + step * STEP_BEATS;
      const isTurn = index === hits.length - 1;
      const chord = chordAt(timeline, beat);
      const nextChord = chordAt(timeline, beatOf(bar + REVERSE_BASS_BARS));
      const midi = isTurn ? turnNote(chord, nextChord) : rootInRange(chord, KICK_LOW);
      // A bass note never runs into the next one or into the kick.
      const room = Math.min(
        steps,
        (hits[index + 1]?.step ?? Infinity) - step,
        STEPS_PER_BEAT - (step % STEPS_PER_BEAT)
      );
      builder.note('reverseBass', beat, midi, room * STEP_BEATS * REVERSE_BASS_SHARE, 0.95);
    });
  }
}

/**
 * The last note of the bass's phrase is already the root of the next chord. If the chord stays, it leans on the seventh
 * below the root, or stays too if that is too low: a leap up to the fifth sounded naive.
 */
function turnNote(chord, nextChord) {
  const root = rootInRange(chord, KICK_LOW);
  if (nextChord.rootPc !== chord.rootPc) {
    return rootInRange(nextChord, KICK_LOW);
  }
  const seventhBelow = root + chord.intervals[3] - SEMITONES_PER_OCTAVE;
  return seventhBelow >= KICK_LOW ? seventhBelow : root;
}

function withShortNotes(hook) {
  const notes = hook.notes.map(note => ({ ...note, duration: Math.min(note.duration, LONGEST_NOTE_BEATS) }));
  return { ...hook, notes };
}

/** The melody of the song shouted by two sounds in turns, so that the raw part is still the same song. */
function addScreeches(builder, section, timeline, { hook, channels }) {
  for (let bar = section.startBar; bar < section.endBar; bar += hook.bars) {
    addMelody(builder, { startBar: bar, endBar: Math.min(bar + hook.bars, section.endBar) }, timeline, {
      hook,
      channel: channels[((bar - section.startBar) / hook.bars) % channels.length],
      placement: LEAD_PLACEMENT
    });
  }
}

function addTransitions(builder, sections, nextBuildUp) {
  for (const section of sectionsNamed(sections, 'breakdown')) {
    addBuildUp(builder, nextBuildUp(), beatOf(section.endBar), {
      rollBeats: beatOf(ROLL_BARS),
      riserBeats: beatOf(Math.min(section.bars / 2, LONGEST_RISER_BARS))
    });
  }
  for (const section of sectionsNamed(sections, 'reverse bass', 'breakdown', 'climax', 'raw')) {
    builder.note('crash', beatOf(section.startBar), 49, 4, 0.8);
  }
  for (const section of sectionsNamed(sections, 'climax')) {
    builder.note('impact', beatOf(section.startBar), 36, 4, 0.9);
  }
}
