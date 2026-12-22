/*
 * Classical music in rondo form, the way Haydn and Mozart wrote light movements:
 *   A A' (theme and varied repeat, home key)
 *   B (episode in a contrasting key: dominant or relative) → retransition on the home dominant
 *   A'' (theme returns, ornamented)
 *   C (second episode, subdominant) → retransition
 *   A (theme) → coda (cadence and a held final chord)
 * Each A, B and C is an 8-bar parallel period: an antecedent ending on a half cadence (a question) and a
 * consequent that starts the same way and closes with an authentic cadence (the answer). Harmony moves
 * by functional progressions (tonic → subdominant → dominant → tonic) with smooth voice leading.
 *
 * Ensembles: solo piano (Alberti bass or waltz accompaniment), string quartet, or a small orchestra
 * (woodwinds take turns with the theme over strings, harp, horns and timpani).
 */

import { SongBuilder } from '../music/song-builder.js';
import { relativeKey, dominantKey, createKey } from '../core/theory.js';
import { functionalProgression, chordTimeline, voiceTimeline } from '../compose/harmony.js';
import { generateMelody, ornamentMelody, moveMelody } from '../compose/melody.js';
import { rootInRange, arpeggiate, addNotes, resolveGenreOptions } from '../compose/arrangement.js';

const PERIOD_BARS = 8;
const RETRANSITION_BARS = 4;
const CODA_BARS = 4;
const HUMANIZE_BEATS = 0.012;
const ENSEMBLES = ['piano', 'strings', 'orchestra'];

const ENSEMBLE_CHANNELS = {
  piano: {
    melody: { instrument: 'piano', volume: -4, reverb: 0.3, humanize: HUMANIZE_BEATS },
    accompaniment: { instrument: 'piano', volume: -9, reverb: 0.3, humanize: HUMANIZE_BEATS },
    bass: { instrument: 'piano', volume: -8, reverb: 0.3, humanize: HUMANIZE_BEATS }
  },
  strings: {
    melody: { instrument: 'violin', volume: -6, reverb: 0.35, pan: -0.3, humanize: HUMANIZE_BEATS },
    accompaniment: {
      instrument: 'strings',
      volume: -12,
      reverb: 0.4,
      pan: 0.15,
      highpass: 120,
      humanize: HUMANIZE_BEATS
    },
    bass: { instrument: 'cello', volume: -8, reverb: 0.35, pan: 0.35, humanize: HUMANIZE_BEATS },
    pizzicato: { instrument: 'pizzicato', volume: -10, reverb: 0.35, pan: 0.3, humanize: HUMANIZE_BEATS }
  },
  orchestra: {
    melody: { instrument: 'flute', volume: -7, reverb: 0.4, pan: -0.2, humanize: HUMANIZE_BEATS },
    oboe: { instrument: 'oboe', volume: -8, reverb: 0.4, pan: 0.2, humanize: HUMANIZE_BEATS },
    clarinet: { instrument: 'clarinet', volume: -8, reverb: 0.4, pan: -0.1, humanize: HUMANIZE_BEATS },
    violin: { instrument: 'violin', volume: -7, reverb: 0.4, pan: -0.3, humanize: HUMANIZE_BEATS },
    accompaniment: { instrument: 'strings', volume: -13, reverb: 0.45, highpass: 120, humanize: HUMANIZE_BEATS },
    bass: { instrument: 'cello', volume: -9, reverb: 0.4, pan: 0.3, humanize: HUMANIZE_BEATS },
    harp: { instrument: 'harp', volume: -12, reverb: 0.45, pan: 0.25, humanize: HUMANIZE_BEATS },
    horn: { instrument: 'horn', volume: -14, reverb: 0.5, pan: 0.1, minIntensity: 0.4 },
    timpani: { instrument: 'timpani', volume: -10, reverb: 0.4, minIntensity: 0.5 },
    glockenspiel: { instrument: 'glockenspiel', volume: -18, reverb: 0.5, minIntensity: 0.6 }
  }
};

/** Melody range per lead instrument (MIDI). */
const MELODY_RANGES = {
  piano: { low: 64, high: 84 },
  violin: { low: 67, high: 88 },
  flute: { low: 69, high: 91 },
  oboe: { low: 62, high: 81 },
  clarinet: { low: 57, high: 79 }
};

/**
 * @param {{seed?:number|string, key?:string, mode?:'major'|'minor', bpm?:number, ensemble?:'piano'|'strings'|'orchestra', waltz?:boolean}} [options]
 */
export function generateClassical(options = {}) {
  const {
    seed,
    random,
    key,
    bpm: baseBpm
  } = resolveGenreOptions(options, {
    genre: 'classical',
    keys: ['C', 'G', 'D', 'F', 'A', 'Bb', 'E', 'Eb'],
    mode: ['major', 'major', 'minor'],
    tempos: [76, 80, 84, 88, 92]
  });
  const ensemble = options.ensemble ?? random.pick(ENSEMBLES);
  if (!ENSEMBLE_CHANNELS[ensemble]) {
    throw new Error(`Unknown ensemble: ${ensemble}. Ensembles: ${ENSEMBLES.join(', ')}`);
  }
  const waltz = options.waltz ?? (ensemble !== 'strings' && random.chance(0.3));
  const beatsPerBar = waltz ? 3 : 4;
  // A waltz counts quarter notes in a lively one-in-a-bar; common time stays at a walking pace.
  const bpm = options.bpm ?? (waltz ? Math.round(baseBpm * 1.6) : baseBpm);
  const builder = new SongBuilder({
    title: `${ensemble === 'piano' ? 'Piano piece' : ensemble === 'strings' ? 'String quartet' : 'Serenade'} ${seed}`,
    bpm,
    beatsPerBar,
    seed,
    reverb: ensemble === 'piano' ? 'chamber' : 'hall',
    delay: { beats: 1, feedback: 0.2 }
  });
  for (const [name, config] of Object.entries(ENSEMBLE_CHANNELS[ensemble])) {
    builder.channel(name, config);
  }

  const plan = createRondoPlan(key, random);
  const context = {
    builder,
    random,
    ensemble,
    beatsPerBar,
    waltz,
    accompanimentStyle: random.pick(['alberti', 'broken', 'block'])
  };
  let bar = 0;
  let theme = null;
  for (const part of plan) {
    builder.marker(bar * beatsPerBar, part.name);
    const startBeat = bar * beatsPerBar;
    // Returns of the theme bring back its harmony too; every other section gets its own.
    const timeline =
      part.kind === 'theme' && theme
        ? theme.timeline.map(entry => ({ ...entry, beat: entry.beat + startBeat - theme.startBeat }))
        : buildTimeline(part, startBeat, beatsPerBar, random.fork(part.name));
    if (part.kind === 'theme') {
      // The rondo theme is composed once and recalled, as in real rondos; returns are varied.
      theme ??= composeTheme(context, part, timeline, startBeat);
      const melody = part.variation
        ? ornamentMelody(random.fork(`${part.name}:ornament`), theme.notes, { key: part.key, timeline: theme.timeline })
        : theme.notes;
      writeMelody(context, part, moveMelody(melody, { beats: startBeat - theme.startBeat }));
    } else if (part.kind === 'episode' || part.kind === 'coda') {
      const melody = generateMelody(random.fork(`${part.name}:melody`), {
        key: part.key,
        timeline,
        startBeat,
        bars: part.bars,
        beatsPerBar,
        style: 'classical',
        range: MELODY_RANGES[leadInstrument(ensemble, part)],
        velocity: part.velocity
      });
      writeMelody(context, part, melody);
    }
    writeAccompaniment(context, part, timeline);
    bar += part.bars;
  }
  writeFinalChord(context, plan, bar);
  // The final chord rings for one extra bar before the piece starts again.
  return builder.build({ lengthBeats: (bar + 1) * beatsPerBar, loopStartBeat: 0 });
}

/** The sections of the rondo with their keys and cadences. */
function createRondoPlan(home, random) {
  const firstEpisodeKey =
    home.mode === 'major' ? random.pick([dominantKey(home), relativeKey(home)]) : relativeKey(home);
  const secondEpisodeKey = createKey(home.tonicPc + 5, home.mode);
  return [
    { name: 'A', kind: 'theme', key: home, bars: PERIOD_BARS, velocity: 0.68 },
    { name: "A'", kind: 'theme', key: home, bars: PERIOD_BARS, velocity: 0.72, variation: true },
    { name: 'B', kind: 'episode', key: firstEpisodeKey, bars: PERIOD_BARS, velocity: 0.75 },
    { name: 'retransition', kind: 'retransition', key: home, bars: RETRANSITION_BARS, velocity: 0.7 },
    { name: "A''", kind: 'theme', key: home, bars: PERIOD_BARS, velocity: 0.72, variation: true },
    { name: 'C', kind: 'episode', key: secondEpisodeKey, bars: PERIOD_BARS, velocity: 0.7 },
    { name: 'retransition 2', kind: 'retransition', key: home, bars: RETRANSITION_BARS, velocity: 0.72 },
    { name: 'A (return)', kind: 'theme', key: home, bars: PERIOD_BARS, velocity: 0.75 },
    { name: 'coda', kind: 'coda', key: home, bars: CODA_BARS, velocity: 0.7 }
  ];
}

/**
 * Harmony for one section. Periods are parallel: the consequent repeats the antecedent's opening
 * harmony, then cadences on the tonic. Retransitions prolong the home dominant to prepare the theme.
 */
function buildTimeline(part, startBeat, beatsPerBar, random) {
  const major = part.key.mode === 'major';
  if (part.kind === 'retransition') {
    const romans = major ? ['IV', 'ii', 'V', 'V7'] : ['iv', 'iio', 'V', 'V7'];
    return chordTimeline(part.key, romans, { startBeat, beatsPerChord: beatsPerBar });
  }
  if (part.kind === 'coda') {
    const romans = major ? ['IV', 'V7', 'I', 'I'] : ['iv', 'V7', 'i', 'i'];
    return chordTimeline(part.key, romans, { startBeat, beatsPerChord: beatsPerBar });
  }
  // Common time can change chord every half bar; a waltz changes once per bar.
  const chordsPerBar = beatsPerBar === 4 && random.chance(0.5) ? 2 : 1;
  const halfLength = (part.bars / 2) * chordsPerBar;
  const antecedent = functionalProgression(random, { length: halfLength, mode: part.key.mode, cadence: 'half' });
  const tail = functionalProgression(random, {
    length: halfLength / 2 + 1,
    mode: part.key.mode,
    cadence: 'authentic'
  }).slice(1);
  const consequent = [...antecedent.slice(0, halfLength / 2), ...tail];
  return chordTimeline(part.key, [...antecedent, ...consequent], {
    startBeat,
    beatsPerChord: beatsPerBar / chordsPerBar
  });
}

function composeTheme(context, part, timeline, startBeat) {
  const notes = generateMelody(context.random.fork('theme'), {
    key: part.key,
    timeline,
    startBeat,
    bars: part.bars,
    beatsPerBar: context.beatsPerBar,
    style: 'classical',
    range: MELODY_RANGES[leadInstrument(context.ensemble, part)],
    velocity: part.velocity
  });
  return { notes, timeline, startBeat };
}

/** In the orchestra the theme passes between instruments: flute, then oboe and clarinet in the episodes, violins on the return. */
function leadChannel(ensemble, part) {
  if (ensemble !== 'orchestra') {
    return 'melody';
  }
  return { B: 'oboe', C: 'clarinet', 'A (return)': 'violin', "A''": 'violin' }[part.name] ?? 'melody';
}

function leadInstrument(ensemble, part) {
  if (ensemble === 'piano') {
    return 'piano';
  }
  if (ensemble === 'strings') {
    return 'violin';
  }
  return { melody: 'flute', oboe: 'oboe', clarinet: 'clarinet', violin: 'violin' }[leadChannel(ensemble, part)];
}

function writeMelody(context, part, melody) {
  const channel = leadChannel(context.ensemble, part);
  addNotes(context.builder, channel, melody);
  // The last return of the theme gets a soft glockenspiel doubling an octave up.
  if (context.ensemble === 'orchestra' && part.name === 'A (return)') {
    addNotes(context.builder, 'glockenspiel', melody, { octave: 1, velocityScale: 0.6 });
  }
}

function writeAccompaniment(context, part, timeline) {
  const { ensemble } = context;
  if (ensemble === 'piano') {
    writePianoAccompaniment(context, part, timeline);
  } else {
    writeEnsembleAccompaniment(context, part, timeline);
  }
}

function writePianoAccompaniment(context, part, timeline) {
  const { builder, beatsPerBar, waltz } = context;
  const velocity = part.velocity * 0.7;
  if (waltz) {
    // Oom-pah-pah: bass on the downbeat, the chord on beats two and three.
    for (const entry of voiceTimeline(timeline, { low: 52, high: 67, voices: 3 })) {
      for (let beat = entry.beat; beat < entry.beat + entry.duration; beat += beatsPerBar) {
        builder.note('bass', beat, rootInRange(entry.chord, 36), 0.9, velocity + 0.05);
        builder.chord('accompaniment', beat + 1, entry.notes, 0.6, velocity * 0.8);
        builder.chord('accompaniment', beat + 2, entry.notes, 0.6, velocity * 0.75);
      }
    }
    return;
  }
  const pattern = { alberti: 'alberti', broken: 'rolling', block: null }[context.accompanimentStyle];
  if (pattern) {
    addNotes(
      builder,
      'accompaniment',
      arpeggiate(timeline, {
        low: 48,
        high: 64,
        voices: 3,
        pattern,
        stepBeats: 0.5,
        gate: 1.4,
        velocity,
        octaveUp: false
      })
    );
  } else {
    for (const entry of voiceTimeline(timeline, { low: 50, high: 65, voices: 3 })) {
      for (let beat = entry.beat; beat < entry.beat + entry.duration - 1e-6; beat += 1) {
        builder.chord('accompaniment', beat, entry.notes, 0.85, velocity * (beat === entry.beat ? 1 : 0.8));
      }
    }
  }
  for (const entry of timeline) {
    builder.note('bass', entry.beat, rootInRange(entry.chord, 36), entry.duration * 0.95, velocity);
  }
}

function writeEnsembleAccompaniment(context, part, timeline) {
  const { builder, ensemble } = context;
  const velocity = part.velocity * 0.8;
  for (const entry of voiceTimeline(timeline, { low: 55, high: 72, voices: 3 })) {
    builder.chord('accompaniment', entry.beat, entry.notes, entry.duration * 0.98, velocity);
  }
  const pizzicatoBass = ensemble === 'strings' && (part.name === "A'" || part.name === 'C');
  for (const entry of timeline) {
    const root = rootInRange(entry.chord, 36);
    if (pizzicatoBass) {
      // Plucked walking bass on every beat: root, fifth, root, fifth.
      for (let beat = 0; beat < entry.duration; beat++) {
        builder.note('pizzicato', entry.beat + beat, beat % 2 === 0 ? root : root + 7, 0.5, velocity);
      }
    } else {
      builder.note('bass', entry.beat, root, entry.duration * 0.97, velocity);
    }
  }
  if (ensemble !== 'orchestra') {
    return;
  }
  addNotes(
    builder,
    'harp',
    arpeggiate(timeline, { low: 48, high: 72, voices: 4, pattern: 'up', stepBeats: 0.5, velocity: velocity * 0.8 })
  );
  if (part.kind === 'episode' || part.kind === 'retransition' || part.kind === 'coda') {
    for (const entry of timeline) {
      const root = rootInRange(entry.chord, 48);
      builder.chord('horn', entry.beat, [root, root + 7], entry.duration * 0.95, velocity * 0.8);
    }
  }
  // Timpani mark cadences: the dominant before the theme returns and the closing tonic.
  if (part.kind === 'retransition' || part.kind === 'coda') {
    const last = timeline[timeline.length - 1];
    builder.note('timpani', last.beat, rootInRange(last.chord, 41), 1, 0.8);
  }
}

/** A held tonic chord after the coda: the piece's final resting point. */
function writeFinalChord(context, plan, bar) {
  const { builder, beatsPerBar, ensemble } = context;
  const home = plan[0].key;
  const tonic = chordTimeline(home, [home.mode === 'major' ? 'I' : 'i'], {
    startBeat: bar * beatsPerBar,
    beatsPerChord: beatsPerBar
  });
  const [entry] = voiceTimeline(tonic, { low: 55, high: 72, voices: 4 });
  const root = rootInRange(entry.chord, 36);
  builder.chord('accompaniment', entry.beat, entry.notes, beatsPerBar * 0.9, 0.6, {
    strum: ensemble === 'piano' ? 0.03 : 0
  });
  builder.note('bass', entry.beat, root, beatsPerBar * 0.9, 0.6);
  if (ensemble === 'orchestra') {
    builder.note('timpani', entry.beat, rootInRange(entry.chord, 41), 1, 0.7);
  }
}
