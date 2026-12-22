/*
 * A late-90s rally game theme: dark, driving electronica for the menus and stages of a PlayStation
 * rally game, built on the sound of the techno generator.
 *   intro (kick, rumble, filtered arpeggio) → stage (breaks, acid) → theme (hook, strings)
 *   → breakdown (strings, arpeggio, riser) → theme 2 (hook, acid wide open) → outro
 * 126–132 bpm, minor or Phrygian, two bars per chord. A straight techno kick with a big-beat break layer
 * on top, the rumble under it, a 303 acid line sweeping section by section, a muted arpeggio, a dark
 * string bed and a simple 8-bar hook on a filtered supersaw. PS1 colouring by default.
 */

import { PROGRESSIONS, voiceTimeline } from '../compose/harmony.js';
import { generateMelody, moveMelody } from '../compose/melody.js';
import { BREAKBEATS, addBreakbeat } from '../compose/breakbeats.js';
import { addAcidLine } from '../compose/acid.js';
import {
  startGenreSong,
  sectionsNamed,
  arpeggiate,
  addNotes,
  notesBetween,
  chordsIn,
  addRumble,
  addSnareRoll,
  introBassPart
} from '../compose/arrangement.js';

const BARS_PER_CHORD = 2;
const HOOK_BARS = 8;
const RUMBLE_LOW = 31;
/** The arpeggio joins the intro halfway, behind a closed filter that opens over eight bars. */
const ARP_INTRO_BAR = 8;
const LEAD_RANGE = { low: 60, high: 77 };
/** The lead's fully open filter: present, but dark enough to sit inside the mix. */
const LEAD_CUTOFF = 5000;
/** Acid filter sweeps per section as multiples of the preset cutoff, and the bars before it enters. */
const ACID_SWEEPS = {
  stage: [0.5, 1.6],
  theme: [1.2, 2.5],
  theme2: [1.5, 5]
};
const ACID_ENTRY_BARS = { stage: 16 };
const BREAK_LAYER = { kick: 'breakKick', snare: 'snare', hat: 'hat' };

const FORM = [
  { name: 'intro', bars: 16 },
  { name: 'stage', bars: 32 },
  { name: 'theme', bars: 32 },
  { name: 'breakdown', bars: 16 },
  { name: 'theme2', bars: 32 },
  { name: 'outro', bars: 16 }
];

const CHANNELS = {
  kick: { instrument: 'technoKick', volume: -3, sidechainSource: true, highpass: 28, straight: true },
  breakKick: { instrument: 'breakKick', volume: -15, highpass: 70 },
  snare: { instrument: 'breakSnare', volume: -9, reverb: 0.2, lowpass: 6000 },
  hat: { instrument: 'closedHat', volume: -18, pan: 0.2, lowpass: 9000 },
  rim: { instrument: 'rim', volume: -16, pan: 0.35, delay: 0.25, minIntensity: 0.4 },
  rumble: { instrument: 'subBass', volume: -11, sidechain: 0.9, lowpass: 180, reverb: 0.15 },
  acid: {
    instrument: 'acid',
    volume: -10,
    delay: 0.2,
    reverb: 0.12,
    sidechain: 0.25,
    highpass: 45,
    minIntensity: 0.4,
    inserts: [{ type: 'saturation', drive: 3, mix: 0.45 }]
  },
  arp: { instrument: 'pluck', volume: -15, delay: 0.35, reverb: 0.3, sidechain: 0.4, highpass: 250, lowpass: 4000 },
  strings: { instrument: 'strings', volume: -12, reverb: 0.6, highpass: 150, lowpass: 6000 },
  pad: { instrument: 'warmPad', volume: -14, reverb: 0.6, highpass: 150, sidechain: 0.4 },
  lead: {
    instrument: 'supersawLead',
    volume: -10,
    reverb: 0.35,
    delay: 0.25,
    sidechain: 0.3,
    highpass: 200,
    lowpass: LEAD_CUTOFF,
    minIntensity: 0.5
  },
  crash: { instrument: 'crash', volume: -17, reverb: 0.3, lowpass: 10000 },
  riser: { instrument: 'riser', volume: -12, reverb: 0.3 },
  impact: { instrument: 'impact', volume: -8, reverb: 0.4 }
};

export function generateRallyTheme(options = {}) {
  const { random, key, sections, timeline, builder, beatOf, section, finish } = startGenreSong(options, {
    genre: 'rallyTheme',
    title: 'Rally theme',
    keys: ['A', 'E', 'D', 'G', 'C', 'F'],
    mode: ['minor', 'minor', 'phrygian'],
    tempos: [126, 128, 130, 132],
    form: FORM,
    progressions: PROGRESSIONS.rallyTheme,
    barsPerChord: BARS_PER_CHORD,
    channels: CHANNELS,
    reverb: 'plate',
    delay: { beats: 0.75, feedback: 0.45 },
    era: 'ps1'
  });
  const hook = generateMelody(random.fork('hook'), {
    key,
    timeline,
    startBeat: 0,
    bars: HOOK_BARS,
    style: 'trance',
    range: LEAD_RANGE,
    velocity: 0.8
  });
  const arp = arpeggiate(timeline, { low: 57, high: 74, voices: 3, pattern: 'broken', stepBeats: 0.25, velocity: 0.6 });
  const voiced = voiceTimeline(timeline, { low: 52, high: 72, voices: 4 });

  addDrums(builder, sections, beatOf);
  addRumble(builder, 'rumble', rumbleParts(sections), timeline, RUMBLE_LOW);
  addAcidLine(builder, {
    channel: 'acid',
    sections: sectionsNamed(sections, ...Object.keys(ACID_SWEEPS)),
    sweeps: ACID_SWEEPS,
    entryBars: ACID_ENTRY_BARS,
    timeline,
    key,
    random: random.fork('acid')
  });
  addArpeggio(builder, sections, arp, beatOf);
  addStrings(builder, sections, voiced);
  addHooks(builder, { hook, section, beatOf });
  return finish('stage');
}

function addDrums(builder, sections, beatOf) {
  for (const part of sections) {
    const start = beatOf(part.startBar);
    const isOutro = part.name === 'outro';
    if (part.name !== 'breakdown') {
      builder.pattern('kick', start, 'X...X...X...X...', { bars: part.bars });
    }
    if (part.name === 'intro' || part.name === 'breakdown') {
      continue;
    }
    // The break layer over the straight kick: the big-beat drive of the rally themes.
    const bars = isOutro ? part.bars / 2 : part.bars;
    addBreakbeat(builder, BREAKBEATS.bigBeat, BREAK_LAYER, part.startBar, bars);
    builder.pattern('rim', start, 'x..x..x..x..x..x', { bars });
    builder.note('crash', start, 49, 4, 0.7);
  }
}

function rumbleParts(sections) {
  return sectionsNamed(sections, 'intro', 'stage', 'theme', 'theme2', 'outro').map(part => {
    if (part.name === 'intro') {
      return introBassPart(part);
    }
    return part.name === 'outro' ? { ...part, endBar: part.startBar + 8 } : part;
  });
}

function addArpeggio(builder, sections, arp, beatOf) {
  for (const part of sectionsNamed(sections, 'intro', 'stage', 'breakdown', 'theme2')) {
    const startBar = part.name === 'intro' ? part.startBar + ARP_INTRO_BAR : part.startBar;
    addNotes(builder, 'arp', notesBetween(arp, beatOf(startBar), beatOf(part.endBar)));
  }
  const intro = sectionsNamed(sections, 'intro')[0];
  builder.automate('arp', beatOf(intro.startBar + ARP_INTRO_BAR), 'cutoff', 500);
  builder.automate('arp', beatOf(intro.startBar + ARP_INTRO_BAR), 'cutoff', 4000, beatOf(intro.endBar - ARP_INTRO_BAR));
}

function addStrings(builder, sections, voiced) {
  for (const part of sectionsNamed(sections, 'theme', 'breakdown', 'theme2')) {
    for (const entry of chordsIn(voiced, part)) {
      builder.chord('strings', entry.beat, entry.notes, entry.duration, part.name === 'breakdown' ? 0.7 : 0.55);
      if (part.name === 'breakdown') {
        builder.chord('pad', entry.beat, entry.notes, entry.duration, 0.6);
      }
    }
  }
}

function addHooks(builder, { hook, section, beatOf }) {
  const [theme, breakdown, theme2] = [section('theme'), section('breakdown'), section('theme2')];
  for (const part of [theme, theme2]) {
    for (let bar = part.startBar; bar < part.endBar; bar += HOOK_BARS) {
      addNotes(builder, 'lead', moveMelody(hook, { beats: beatOf(bar) }));
    }
  }
  // The breakdown hints the hook behind a closed filter, then a snare roll and riser lead into theme 2.
  addNotes(builder, 'lead', moveMelody(hook, { beats: beatOf(breakdown.startBar + 8), velocityScale: 0.75 }));
  builder.automate('lead', beatOf(breakdown.startBar + 8), 'cutoff', 600);
  builder.automate('lead', beatOf(breakdown.startBar + 8), 'cutoff', LEAD_CUTOFF, beatOf(8));
  addSnareRoll(builder, 'snare', beatOf(breakdown.startBar + 12), 4);
  builder.note('riser', beatOf(breakdown.startBar + 8), 60, beatOf(8), 0.8);
  builder.note('impact', beatOf(theme2.startBar), 36, 4, 0.9);
}
