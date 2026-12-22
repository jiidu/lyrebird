/*
 * 8-bit game music in the AABA song form that console soundtracks borrowed from popular song:
 *   intro → A (theme) → A' (varied) → B (bridge on a new progression) → A → breakdown (arpeggios) → A'
 * Pulse-wave lead with vibrato, fast pulse arpeggios standing in for chords (the old consoles had only
 * a few voices), a stepped-triangle bass bouncing in octaves and noise drums, all through a bit crusher.
 */

import { SongBuilder } from '../music/song-builder.js';
import { PROGRESSIONS, chordTimeline, chordAt } from '../compose/harmony.js';
import { generateMelody, ornamentMelody, moveMelody } from '../compose/melody.js';
import {
  layoutSections,
  sectionsNamed,
  repeatProgression,
  rootInRange,
  arpeggiate,
  addNotes,
  resolveGenreOptions
} from '../compose/arrangement.js';

const BEATS_PER_BAR = 4;
const THEME_BARS = 8;
const CRUSH = [{ type: 'crusher', bits: 7, mix: 0.6 }];

const FORM = [
  { name: 'intro', bars: 4 },
  { name: 'A', bars: 8 },
  { name: "A'", bars: 8 },
  { name: 'B', bars: 8 },
  { name: 'A2', bars: 8 },
  { name: 'breakdown', bars: 8 },
  { name: "A'2", bars: 8 }
];

const CHANNELS = {
  lead: { instrument: 'chipLead', volume: -6, reverb: 0.12, delay: 0.12, inserts: CRUSH },
  harmony: { instrument: 'chipArp', volume: -14, reverb: 0.1, pan: 0.25, inserts: CRUSH },
  echo: { instrument: 'chipSquare', volume: -16, pan: -0.3, reverb: 0.15, minIntensity: 0.5 },
  bass: { instrument: 'chipBass', volume: -5 },
  kick: { instrument: 'chipKick', volume: -6 },
  snare: { instrument: 'chipSnare', volume: -9, inserts: CRUSH },
  hat: { instrument: 'chipHat', volume: -15, pan: 0.2 }
};

export function generateChiptune(options = {}) {
  const { seed, random, key, bpm } = resolveGenreOptions(options, {
    genre: 'chiptune',
    keys: ['C', 'D', 'E', 'F', 'G', 'A'],
    mode: ['major', 'minor', 'major'],
    tempos: [140, 150, 160]
  });
  const { sections, totalBars } = layoutSections(FORM);
  const progressions = key.mode === 'major' ? PROGRESSIONS.chiptuneMajor : PROGRESSIONS.chiptuneMinor;
  const [mainProgression, bridgeProgression] = random.shuffle(progressions);
  // The bridge borrows a second progression; everything else cycles the main one, one chord per bar.
  const romans = [];
  for (const section of sections) {
    const progression = section.name === 'B' ? bridgeProgression : mainProgression;
    romans.push(...repeatProgression(progression, section.bars, 1));
  }
  const timeline = chordTimeline(key, romans, { beatsPerChord: BEATS_PER_BAR });
  const builder = new SongBuilder({
    title: `Chiptune ${seed}`,
    bpm,
    seed,
    reverb: 'room',
    delay: { beats: 0.75, feedback: 0.25 }
  });
  for (const [name, config] of Object.entries(CHANNELS)) {
    builder.channel(name, config);
  }
  const beatOf = bar => bar * BEATS_PER_BAR;
  for (const section of sections) {
    builder.marker(beatOf(section.startBar), section.name);
  }

  const melodyOptions = {
    key,
    timeline,
    bars: THEME_BARS,
    style: 'chiptune',
    range: { low: 67, high: 88 },
    velocity: 0.8
  };
  const firstA = sectionsNamed(sections, 'A')[0];
  const theme = generateMelody(random.fork('theme'), { ...melodyOptions, startBeat: beatOf(firstA.startBar) });
  const varied = ornamentMelody(random.fork('variation'), theme, { key, timeline, amount: 0.5 });
  const bridgeSection = sectionsNamed(sections, 'B')[0];
  const bridge = generateMelody(random.fork('bridge'), { ...melodyOptions, startBeat: beatOf(bridgeSection.startBar) });

  for (const section of sections) {
    const offset = beatOf(section.startBar - firstA.startBar);
    if (section.name === 'A' || section.name === 'A2') {
      addNotes(builder, 'lead', moveMelody(theme, { beats: offset }));
    } else if (section.name.startsWith("A'")) {
      addNotes(builder, 'lead', moveMelody(varied, { beats: offset }));
      // A delayed, quieter copy an octave down: the classic chip trick for a fuller sound from few voices.
      addNotes(builder, 'echo', moveMelody(varied, { beats: offset + 0.5, octaves: -1, velocityScale: 0.6 }));
    } else if (section.name === 'B') {
      addNotes(builder, 'lead', bridge);
    }
  }

  addNotes(
    builder,
    'harmony',
    arpeggiate(timeline, { low: 60, high: 79, voices: 3, pattern: 'up', stepBeats: 0.25, gate: 0.7, velocity: 0.6 })
  );
  addBassAndDrums(builder, sections, timeline);

  return builder.build({ lengthBeats: totalBars * BEATS_PER_BAR, loopStartBeat: beatOf(firstA.startBar) });
}

function addBassAndDrums(builder, sections, timeline) {
  for (const section of sections) {
    const start = section.startBar * BEATS_PER_BAR;
    for (let beat = start; beat < section.endBar * BEATS_PER_BAR; beat += 0.5) {
      const root = rootInRange(chordAt(timeline, beat), 36);
      // Octave bounce on eighths: root, octave, root, octave.
      builder.note('bass', beat, Math.round(beat * 2) % 2 === 0 ? root : root + 12, 0.4, 0.8);
    }
    if (section.name === 'intro') {
      builder.pattern('hat', start, 'x.x.x.x.x.x.x.x.', { bars: section.bars });
      continue;
    }
    const isBreakdown = section.name === 'breakdown';
    builder.pattern('kick', start, isBreakdown ? 'x.......x.......' : 'x.....x...x.....', { bars: section.bars });
    builder.pattern('hat', start, 'x.o.x.o.x.o.x.ox', { bars: section.bars });
    if (!isBreakdown) {
      builder.pattern('snare', start, '....x.......x...', { bars: section.bars - 1 });
      // A snare fill in the last bar of each section leads into the next.
      builder.pattern('snare', (section.endBar - 1) * BEATS_PER_BAR, '....x...xxoxxoxx');
    }
  }
}
