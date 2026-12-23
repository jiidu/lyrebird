/*
 * The breakdown and the climax of anthemic dance music, such as hardstyle and trance: one melody that runs through the
 * song. The breakdown introduces it on a soft sound over pads and lets the lead approach behind an opening filter; the
 * climax plays it in full, with chords in its own rhythm.
 */

import { chordsIn } from './arrangement.js';
import { notesAt, voiceTimeline } from './harmony.js';
import { addHook } from './lead.js';

const BEATS_PER_BAR = 4;
const PAD_VELOCITY = 0.7;
const INTRODUCTION_LEVEL = 0.8;
const APPROACH_LEVEL = 0.7;
/** The lead's low-pass while it approaches, from the start to the end, in Hz. */
const DEFAULT_APPROACH_CUTOFFS = [350, 14000];
const CHORD_LEVEL = 0.8;

const beatOf = bar => bar * BEATS_PER_BAR;

/** Repeats the hook from startBar for as long as whole hooks fit before endBar. center and highest: see addHook. */
export function addMelody(builder, { startBar, endBar }, timeline, { hook, channel, level = 1, center, highest }) {
  for (let bar = startBar; bar + hook.bars <= endBar; bar += hook.bars) {
    addHook(builder, { hook, channel, startBar: bar, timeline, level, center, highest });
  }
}

/**
 * @param {{hook:object, padChannel:string, softChannel:string, leadChannel:string, approachCutoffs?:number[],
 *   center?:number, highest?:number}} parts center and highest place the melody, as in addHook.
 */
export function addAnthemBreakdown(
  builder,
  section,
  timeline,
  { hook, padChannel, softChannel, leadChannel, approachCutoffs = DEFAULT_APPROACH_CUTOFFS, center, highest }
) {
  const voiced = voiceTimeline(timeline, { low: 50, high: 69, voices: 4 });
  for (const { beat, duration, notes } of chordsIn(voiced, section)) {
    builder.chord(padChannel, beat, notes, duration, PAD_VELOCITY);
  }
  const { startBar, endBar } = section;
  const middleBar = (startBar + endBar) / 2;
  addMelody(builder, { startBar, endBar: middleBar }, timeline, {
    hook,
    channel: softChannel,
    level: INTRODUCTION_LEVEL,
    center,
    highest
  });
  addMelody(builder, { startBar: middleBar, endBar }, timeline, {
    hook,
    channel: leadChannel,
    level: APPROACH_LEVEL,
    center,
    highest
  });
  const [closed, open] = approachCutoffs;
  builder.automate(leadChannel, beatOf(startBar), 'cutoff', closed);
  builder.automate(leadChannel, beatOf(middleBar), 'cutoff', open, beatOf(endBar - middleBar));
  builder.automate(leadChannel, beatOf(endBar), 'cutoff', builder.channelSetting(leadChannel, 'cutoff'));
}

/** @param {{hook:object, leadChannel:string, chordChannel:string}} parts */
export function addAnthem(builder, section, timeline, { hook, leadChannel, chordChannel }) {
  addMelody(builder, section, timeline, { hook, channel: leadChannel });
  const voiced = voiceTimeline(timeline, { low: 55, high: 74, voices: 4 });
  for (let bar = section.startBar; bar + hook.bars <= section.endBar; bar += hook.bars) {
    for (const { offset, duration, velocity } of hook.notes) {
      const beat = beatOf(bar) + offset;
      builder.chord(chordChannel, beat, notesAt(voiced, beat), duration, velocity * CHORD_LEVEL);
    }
  }
}
