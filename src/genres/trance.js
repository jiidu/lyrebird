/*
 * Uplifting trance in the classic club form, every section a multiple of 8 bars:
 *   intro → build → breakdown (piano theme) → rise (snare roll, riser) → drop (full lead theme)
 *   → bridge → breakdown 2 → rise 2 → drop 2 (theme varied, octave layer) → outro
 * Minor key, 136–140 bpm, two bars per chord, rolling off-beat bass, supersaw lead playing a 16-bar
 * theme, 16th-note plucks, sidechain pumping and long reverb/delay tails.
 */

import { PROGRESSIONS, chordAt, voiceTimeline } from '../compose/harmony.js';
import { generateMelody, ornamentMelody, moveMelody } from '../compose/melody.js';
import {
  startGenreSong,
  sectionsNamed,
  rootInRange,
  arpeggiate,
  addNotes,
  notesBetween,
  addSnareRoll,
  INTRO_BASS_BAR
} from '../compose/arrangement.js';

const BEATS_PER_BAR = 4;
const BARS_PER_CHORD = 2;
const THEME_BARS = 16;
const LEAD_RANGE = { low: 62, high: 81 };
const BASS_LOW = 38;

const FORM = [
  { name: 'intro', bars: 16 },
  { name: 'build', bars: 16 },
  { name: 'breakdown', bars: 16 },
  { name: 'rise', bars: 8 },
  { name: 'drop', bars: 32 },
  { name: 'bridge', bars: 16 },
  { name: 'breakdown2', bars: 8 },
  { name: 'rise2', bars: 8 },
  { name: 'drop2', bars: 32 },
  { name: 'outro', bars: 16 }
];

const CHANNELS = {
  kick: { instrument: 'kick', volume: -3, sidechainSource: true, highpass: 30 },
  bass: { instrument: 'rollingBass', volume: -7, sidechain: 0.75, highpass: 35 },
  clap: { instrument: 'clap', volume: -9, reverb: 0.2 },
  closedHat: { instrument: 'closedHat', volume: -15, pan: 0.2 },
  openHat: { instrument: 'openHat', volume: -12, pan: -0.15, minIntensity: 0.3 },
  ride: { instrument: 'ride', volume: -18, pan: 0.3, minIntensity: 0.6 },
  crash: { instrument: 'crash', volume: -12, reverb: 0.3 },
  snare: { instrument: 'snare', volume: -11, reverb: 0.3 },
  lead: {
    instrument: 'supersawLead',
    volume: -8,
    reverb: 0.35,
    delay: 0.22,
    sidechain: 0.3,
    highpass: 200,
    minIntensity: 0.5
  },
  leadOctave: {
    instrument: 'supersawLead',
    volume: -17,
    reverb: 0.4,
    delay: 0.2,
    sidechain: 0.3,
    highpass: 400,
    minIntensity: 0.7
  },
  pluck: { instrument: 'pluck', volume: -12, reverb: 0.25, delay: 0.35, sidechain: 0.5, highpass: 250 },
  pad: { instrument: 'supersawPad', volume: -13, reverb: 0.5, sidechain: 0.6, highpass: 180 },
  piano: { instrument: 'piano', volume: -6, reverb: 0.45, delay: 0.12 },
  strings: { instrument: 'strings', volume: -10, reverb: 0.5, highpass: 150 },
  riser: { instrument: 'riser', volume: -10, reverb: 0.3 },
  impact: { instrument: 'impact', volume: -6, reverb: 0.4 },
  downlifter: { instrument: 'downlifter', volume: -12, reverb: 0.4 }
};

/**
 * @param {{seed?:number|string, key?:string, bpm?:number}} [options]
 */
export function generateTrance(options = {}) {
  const { random, key, sections, timeline, builder, finish } = startGenreSong(options, {
    genre: 'trance',
    title: 'Trance',
    keys: ['A', 'F', 'G', 'D', 'E', 'C', 'F#'],
    mode: 'minor',
    tempos: [136, 138, 138, 140],
    form: FORM,
    progressions: PROGRESSIONS.trance,
    barsPerChord: BARS_PER_CHORD,
    channels: CHANNELS,
    reverb: 'hall',
    delay: { beats: 0.75, feedback: 0.4 }
  });

  const theme = generateMelody(random.fork('theme'), {
    key,
    timeline,
    startBeat: 0,
    bars: THEME_BARS,
    style: 'trance',
    range: LEAD_RANGE,
    velocity: 0.78
  });
  // The variation only adds the odd passing note: the theme must stay recognisable and simple.
  const variedTheme = ornamentMelody(random.fork('variation'), theme, { key, timeline, amount: 0.15 });
  const arpPattern = random.pick(['up', 'upDown', 'broken', 'rolling']);
  const arp = arpeggiate(timeline, {
    low: 57,
    high: 76,
    voices: 3,
    pattern: arpPattern,
    stepBeats: 0.25,
    velocity: 0.62
  });
  const pads = voiceTimeline(timeline, { low: 52, high: 72, voices: 4 });

  addDrums(builder, sections);
  addBass(builder, sections, timeline);
  addPadsAndArps(builder, sections, pads, arp);
  addThemes(builder, sections, theme, variedTheme, timeline, pads);
  addTransitions(builder, sections);
  return finish('build');
}

const beatOf = bar => bar * BEATS_PER_BAR;

function addDrums(builder, sections) {
  const withKick = sectionsNamed(sections, 'intro', 'build', 'drop', 'bridge', 'drop2', 'outro');
  for (const section of withKick) {
    builder.pattern('kick', beatOf(section.startBar), 'X...X...X...X...', { bars: section.bars });
    const isIntro = section.name === 'intro';
    const hatStart = isIntro ? section.startBar + 8 : section.startBar;
    builder.pattern('closedHat', beatOf(hatStart), '.g.o.g.o.g.o.g.o', { bars: section.endBar - hatStart });
    if (!isIntro) {
      builder.pattern('openHat', beatOf(section.startBar), '..x...x...x...x.', {
        bars: section.name === 'outro' ? 8 : section.bars
      });
      builder.pattern('clap', beatOf(section.startBar), '....x.......x...', {
        bars: section.name === 'outro' ? 8 : section.bars
      });
    }
    if (section.name === 'drop' || section.name === 'drop2') {
      builder.pattern('ride', beatOf(section.startBar), 'x.o.x.o.x.o.x.o.', { bars: section.bars });
    }
    // A crash marks the start of every 8-bar phrase in the full sections.
    if (!isIntro && section.name !== 'outro') {
      for (let bar = section.startBar; bar < section.endBar; bar += 8) {
        builder.note('crash', beatOf(bar), 49, 4, bar === section.startBar ? 0.9 : 0.6);
      }
    }
  }
}

/** Rolling trance bass: three 16ths after every kick, on the chord root. */
function addBass(builder, sections, timeline) {
  for (const section of sectionsNamed(sections, 'intro', 'build', 'drop', 'bridge', 'drop2', 'outro')) {
    const startBar = section.name === 'intro' ? section.startBar + INTRO_BASS_BAR : section.startBar;
    const endBar = section.name === 'outro' ? section.startBar + 8 : section.endBar;
    for (let beat = beatOf(startBar); beat < beatOf(endBar); beat++) {
      const root = rootInRange(chordAt(timeline, beat), BASS_LOW);
      [0.25, 0.5, 0.75].forEach((offset, index) => {
        builder.note('bass', beat + offset, root, 0.22, [0.72, 0.85, 0.78][index]);
      });
    }
  }
  // The intro's bass fades in through an opening filter.
  const intro = sectionsNamed(sections, 'intro')[0];
  builder.automate('bass', beatOf(intro.startBar + INTRO_BASS_BAR), 'cutoff', 300);
  builder.automate('bass', beatOf(intro.startBar + INTRO_BASS_BAR), 'cutoff', 18000, beatOf(INTRO_BASS_BAR));
}

function addPadsAndArps(builder, sections, pads, arp) {
  for (const section of sectionsNamed(
    sections,
    'build',
    'breakdown',
    'rise',
    'drop',
    'bridge',
    'breakdown2',
    'rise2',
    'drop2'
  )) {
    const startBar = section.name === 'build' ? section.startBar + 8 : section.startBar;
    for (const entry of pads.filter(pad => pad.beat >= beatOf(startBar) && pad.beat < beatOf(section.endBar))) {
      const velocity = section.name.startsWith('breakdown') ? 0.75 : 0.6;
      entry.notes.forEach(midi => builder.note('pad', entry.beat, midi, entry.duration, velocity));
    }
  }
  for (const section of sectionsNamed(sections, 'build', 'rise', 'drop', 'bridge', 'rise2', 'drop2', 'outro')) {
    const endBar = section.name === 'outro' ? section.startBar + 8 : section.endBar;
    addNotes(builder, 'pluck', notesBetween(arp, beatOf(section.startBar), beatOf(endBar)));
  }
  // The pluck opens up across the build and closes down through the outro.
  const build = sectionsNamed(sections, 'build')[0];
  builder.automate('pluck', beatOf(build.startBar), 'cutoff', 500);
  builder.automate('pluck', beatOf(build.startBar), 'cutoff', 16000, beatOf(build.bars));
  const outro = sectionsNamed(sections, 'outro')[0];
  builder.automate('pluck', beatOf(outro.startBar), 'cutoff', 600, beatOf(8));
}

function addThemes(builder, sections, theme, variedTheme, timeline, pads) {
  const [breakdown, breakdown2] = sectionsNamed(sections, 'breakdown', 'breakdown2');
  // Breakdown: the theme on solo piano in the lead's own register (an octave lower it turns dull and
  // guitar-like), over low sustained roots.
  addNotes(builder, 'piano', moveMelody(theme, { beats: beatOf(breakdown.startBar), velocityScale: 0.8 }));
  addPianoRoots(builder, timeline, breakdown);
  addNotes(
    builder,
    'piano',
    moveMelody(notesBetween(variedTheme, 0, beatOf(8)), {
      beats: beatOf(breakdown2.startBar),
      velocityScale: 0.8
    })
  );
  addPianoRoots(builder, timeline, breakdown2);
  for (const entry of pads.filter(
    pad => pad.beat >= beatOf(breakdown2.startBar) && pad.beat < beatOf(breakdown2.endBar)
  )) {
    entry.notes.slice(1).forEach(midi => builder.note('strings', entry.beat, midi + 12, entry.duration, 0.6));
  }

  // Rises: the first half of the theme behind a closed filter that opens into the drop.
  for (const rise of sectionsNamed(sections, 'rise', 'rise2')) {
    addNotes(
      builder,
      'lead',
      moveMelody(notesBetween(theme, 0, beatOf(rise.bars)), { beats: beatOf(rise.startBar), velocityScale: 0.8 })
    );
    builder.automate('lead', beatOf(rise.startBar), 'cutoff', 450);
    builder.automate('lead', beatOf(rise.startBar), 'cutoff', 14000, beatOf(rise.bars));
  }

  const [drop, drop2] = sectionsNamed(sections, 'drop', 'drop2');
  builder.automate('lead', beatOf(drop.startBar), 'cutoff', 20000);
  addNotes(builder, 'lead', moveMelody(theme, { beats: beatOf(drop.startBar) }));
  addNotes(builder, 'lead', moveMelody(variedTheme, { beats: beatOf(drop.startBar + THEME_BARS) }));
  builder.automate('lead', beatOf(drop2.startBar), 'cutoff', 20000);
  addNotes(builder, 'lead', moveMelody(variedTheme, { beats: beatOf(drop2.startBar) }));
  addNotes(builder, 'lead', moveMelody(theme, { beats: beatOf(drop2.startBar + THEME_BARS) }));
  // The second drop lifts the theme with a quiet layer an octave up.
  addNotes(
    builder,
    'leadOctave',
    moveMelody(theme, { beats: beatOf(drop2.startBar + THEME_BARS), octaves: 1, velocityScale: 0.8 })
  );
}

function addPianoRoots(builder, timeline, section) {
  for (const entry of timeline.filter(
    item => item.beat >= beatOf(section.startBar) && item.beat < beatOf(section.endBar)
  )) {
    const root = rootInRange(entry.chord, 36);
    builder.chord('piano', entry.beat, [root, root + 7], entry.duration, 0.45);
  }
}

function addTransitions(builder, sections) {
  for (const rise of sectionsNamed(sections, 'rise', 'rise2')) {
    addSnareRoll(builder, 'snare', beatOf(rise.startBar), rise.bars);
    builder.note('riser', beatOf(rise.startBar), 60, beatOf(rise.bars), 0.8);
  }
  for (const drop of sectionsNamed(sections, 'drop', 'drop2')) {
    builder.note('impact', beatOf(drop.startBar), 36, 4, 0.9);
  }
  for (const section of sectionsNamed(sections, 'bridge', 'breakdown')) {
    builder.note('downlifter', beatOf(section.startBar), 60, beatOf(2), 0.7);
  }
}
