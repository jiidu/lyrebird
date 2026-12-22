/*
 * Showroom jazz-fusion in the style of late-90s racing game menus: polished, upbeat and sophisticated.
 *   intro → theme → theme (varied, second lead) → bridge (brass hits) → solo → theme up a whole step → outro
 * The last theme modulates up a whole step, the classic lift of fusion and pop arrangements. Rootless
 * ninth and thirteenth voicings on electric piano, a syncopated finger or slap bass that walks into each
 * chord with a chromatic approach note, ghost-noted drums with a light swing, and a sax or synth lead.
 * PS2 colouring by default.
 */

import { createKey } from '../core/theory.js';
import { PROGRESSIONS, chordTimeline, voiceTimeline, chordAt } from '../compose/harmony.js';
import { generateMelody, ornamentMelody, moveMelody } from '../compose/melody.js';
import { parsePattern } from '../music/notation.js';
import { startGenreSong, rootInRange, addNotes, chordsIn } from '../compose/arrangement.js';

const BARS_PER_CHORD = 1;
const THEME_BARS = 8;
const STEP_BEATS = 0.25;
const BASS_LOW = 33;
/** The final theme's modulation: up a whole step. */
const KEY_CHANGE_SEMITONES = 2;
const COMP_RHYTHMS = ['x.....x..x......', '..x...x.....x...', 'x..x......x..x..', '...x..x...x.....'];
/** Fusion bass: [16th step, semitones above the root, length in beats]; step 15 leads into the next chord. */
const BASS_PATTERNS = [
  [
    [0, 0, 0.75],
    [3, 12, 0.25],
    [6, 7, 0.5],
    [10, 0, 0.25],
    [12, 10, 0.5]
  ],
  [
    [0, 0, 0.5],
    [2, 0, 0.25],
    [6, 12, 0.25],
    [8, 7, 0.5],
    [11, 0, 0.25],
    [13, 3, 0.25]
  ],
  [
    [0, 0, 1],
    [6, 7, 0.25],
    [7, 12, 0.5],
    [10, 10, 0.25],
    [12, 7, 0.5]
  ]
];
const LEADS = ['sax', 'squareLead', 'sax'];

const FORM = [
  { name: 'intro', bars: 8 },
  { name: 'theme', bars: 16 },
  { name: 'theme2', bars: 16 },
  { name: 'bridge', bars: 8 },
  { name: 'solo', bars: 16 },
  { name: 'theme3', bars: 16 },
  { name: 'outro', bars: 8 }
];

function fusionChannels(random) {
  const lead = random.pick(LEADS);
  const bass = random.pick(['fingerBass', 'slapBass']);
  return {
    kick: { instrument: 'jazzKick', volume: -6, highpass: 35 },
    snare: { instrument: 'jazzSnare', volume: -10, reverb: 0.2, humanize: 0.008 },
    closedHat: { instrument: 'closedHat', volume: -18, pan: 0.25, humanize: 0.006 },
    openHat: { instrument: 'openHat', volume: -17, pan: 0.25 },
    ride: { instrument: 'ride', volume: -19, pan: -0.25, minIntensity: 0.4 },
    conga: { instrument: 'conga', volume: -18, pan: -0.35, minIntensity: 0.5 },
    bass: { instrument: bass, volume: bass === 'slapBass' ? -7 : -5, highpass: 35, humanize: 0.006 },
    keys: {
      instrument: 'electricPiano',
      volume: -9,
      reverb: 0.3,
      pan: -0.1,
      humanize: 0.01,
      inserts: [{ type: 'chorus', mix: 0.45 }]
    },
    pad: { instrument: 'warmPad', volume: -17, reverb: 0.5, highpass: 200 },
    lead: { instrument: lead, volume: lead === 'sax' ? -6 : -8, reverb: 0.3, delay: 0.15, pan: 0.1, humanize: 0.008 },
    second: { instrument: 'squareLead', volume: -11, reverb: 0.3, delay: 0.2, pan: -0.15, minIntensity: 0.5 },
    brass: { instrument: 'brass', volume: -10, reverb: 0.3, highpass: 150 },
    crash: { instrument: 'crash', volume: -16, reverb: 0.3 }
  };
}

export function generateGranTurismo(options = {}) {
  const { random, key, sections, romans, timeline, builder, beatOf, section, finish } = startGenreSong(options, {
    genre: 'granTurismo',
    title: 'Showroom',
    keys: ['F', 'Bb', 'Eb', 'C', 'Ab', 'D'],
    mode: 'major',
    tempos: [96, 104, 110, 116],
    form: FORM,
    progressions: PROGRESSIONS.fusion,
    barsPerChord: BARS_PER_CHORD,
    channels: fusionChannels,
    swing: 0.15,
    reverb: 'plate',
    delay: { beats: 0.75, feedback: 0.3 },
    era: 'ps2'
  });
  // After the key change the same progression continues a whole step higher.
  const raised = createKey(key.tonicPc + KEY_CHANGE_SEMITONES, key.mode);
  const theme3 = section('theme3');
  const raisedTimeline = chordTimeline(raised, romans, { beatsPerChord: 4 });
  const timelineFor = bar => (bar >= theme3.startBar && bar < theme3.endBar ? raisedTimeline : timeline);

  const theme = generateMelody(random.fork('theme'), {
    key,
    timeline,
    startBeat: 0,
    bars: THEME_BARS,
    style: 'fusion',
    range: { low: 65, high: 84 },
    velocity: 0.8
  });
  const varied = ornamentMelody(random.fork('variation'), theme, { key, timeline, amount: 0.5 });
  const solo = section('solo');
  const soloLine = generateMelody(random.fork('solo'), {
    key,
    timeline,
    startBeat: beatOf(solo.startBar),
    bars: solo.bars,
    style: 'fusion',
    range: { low: 67, high: 89 },
    velocity: 0.85
  });
  const bassPattern = random.pick(BASS_PATTERNS);
  const comp = parsePattern(random.pick(COMP_RHYTHMS));

  for (const part of sections) {
    const partTimeline = timelineFor(part.startBar);
    addDrums(builder, part, beatOf);
    addBass(builder, part, partTimeline, bassPattern, beatOf);
    const voiced = chordsIn(
      voiceTimeline(partTimeline, { low: 57, high: 76, voices: 4, rootlessVoicings: true }),
      part
    );
    for (const entry of voiced) {
      for (const hit of comp) {
        builder.chord('keys', entry.beat + hit.step * STEP_BEATS, entry.notes, 0.9, 0.55 + 0.3 * hit.velocity, {
          strum: 0.012
        });
      }
      if (part.name === 'bridge' || part.name === 'solo') {
        builder.chord('pad', entry.beat, entry.notes, entry.duration, 0.55);
      }
    }
    // Brass punches: the bridge hits every bar's downbeat, the themes mark each 8-bar phrase.
    const brassEvery = part.name === 'bridge' ? 1 : 8;
    if (part.name !== 'intro' && part.name !== 'outro') {
      for (let bar = part.startBar; bar < part.endBar; bar += brassEvery) {
        const entry = voiced.find(item => item.beat === beatOf(bar));
        builder.chord('brass', beatOf(bar), entry.notes, 0.6, 0.85);
        builder.note('crash', beatOf(bar), 49, 4, bar === part.startBar ? 0.8 : 0.5);
      }
    }
  }

  const [themeSection, theme2] = [section('theme'), section('theme2')];
  addNotes(builder, 'lead', moveMelody(theme, { beats: beatOf(themeSection.startBar) }));
  addNotes(builder, 'lead', moveMelody(varied, { beats: beatOf(themeSection.startBar + THEME_BARS) }));
  // The second chorus trades phrases: the second lead takes the first half, the main lead answers.
  addNotes(builder, 'second', moveMelody(theme, { beats: beatOf(theme2.startBar) }));
  addNotes(builder, 'lead', moveMelody(varied, { beats: beatOf(theme2.startBar + THEME_BARS) }));
  addNotes(builder, 'lead', soloLine);
  const lifted = melody => melody.map(note => ({ ...note, midi: note.midi + KEY_CHANGE_SEMITONES }));
  addNotes(builder, 'lead', moveMelody(lifted(varied), { beats: beatOf(theme3.startBar) }));
  addNotes(builder, 'lead', moveMelody(lifted(theme), { beats: beatOf(theme3.startBar + THEME_BARS) }));
  addNotes(
    builder,
    'second',
    moveMelody(lifted(theme), { beats: beatOf(theme3.startBar + THEME_BARS), octaves: -1, velocityScale: 0.7 })
  );
  return finish('theme');
}

function addDrums(builder, part, beatOf) {
  const start = beatOf(part.startBar);
  builder.pattern('kick', start, part.name === 'intro' ? 'x.........x.....' : 'x.....x...x..x..', { bars: part.bars });
  builder.pattern('snare', start, '....X..g.g..X.g.', { bars: part.bars });
  if (part.name === 'solo') {
    builder.pattern('ride', start, 'x.ox.ox.x.ox.ox.', { bars: part.bars });
  } else {
    builder.pattern('closedHat', start, 'xgogxgogxgogxgox', { bars: part.bars });
    builder.pattern('openHat', start, '..............o.', { bars: part.bars });
  }
  if (part.name !== 'intro') {
    builder.pattern('conga', start, '...o..x....o.x..', { bars: part.bars, note: 62 });
  }
}

/** Fusion bass with a chromatic approach: the last 16th of each bar slides in from a semitone below the next root. */
function addBass(builder, part, timeline, pattern, beatOf) {
  for (let bar = part.startBar; bar < part.endBar; bar++) {
    const root = rootInRange(chordAt(timeline, beatOf(bar)), BASS_LOW);
    for (const [step, interval, length] of pattern) {
      builder.note('bass', beatOf(bar) + step * STEP_BEATS, root + interval, length * 0.9, step % 4 === 0 ? 0.85 : 0.7);
    }
    const nextRoot = rootInRange(chordAt(timeline, beatOf(bar + 1)), BASS_LOW);
    builder.note('bass', beatOf(bar) + 15 * STEP_BEATS, nextRoot - 1, 0.22, 0.6);
  }
}
