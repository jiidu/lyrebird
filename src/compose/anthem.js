/*
 * The melody and the breakdown of anthemic dance music, such as hardstyle and trance: one melody that runs through the
 * song. The breakdown introduces it on a soft sound over pads and lets the lead approach behind an opening filter.
 */

import { chordsIn } from './arrangement.js';
import { voiceTimeline } from './harmony.js';
import { addHook } from './lead.js';
import { holdPads } from './pad-motions.js';

const BEATS_PER_BAR = 4;
const PAD_VELOCITY = 0.7;
const INTRODUCTION_LEVEL = 0.8;
const APPROACH_LEVEL = 0.7;
/** The lead's low-pass while it approaches, from the start to the end, in Hz. */
const DEFAULT_APPROACH_CUTOFFS = [350, 14000];

const beatOf = bar => bar * BEATS_PER_BAR;

/**
 * Repeats the hook from startBar for as long as whole hooks fit before endBar. placement says how high it plays, with
 * the center and highest or the range of addHook.
 */
export function addMelody(builder, { startBar, endBar }, timeline, { hook, channel, level = 1, placement = {} }) {
  for (let bar = startBar; bar + hook.bars <= endBar; bar += hook.bars) {
    addHook(builder, { hook, channel, startBar: bar, timeline, level, ...placement });
  }
}

/**
 * @param {{hook:object, leadHook?:object, padChannel:string, softChannel:string, leadChannel:string, approachCutoffs?:number[],
 *   placement?:object, padMotion?:Function}} parts leadHook: the hook as the lead plays it, if that differs. placement:
 *   see addMelody. padMotion: one of PAD_MOTIONS; without it the chords are held.
 */
export function addAnthemBreakdown(
  builder,
  section,
  timeline,
  {
    hook,
    leadHook = hook,
    padChannel,
    softChannel,
    leadChannel,
    approachCutoffs = DEFAULT_APPROACH_CUTOFFS,
    placement,
    padMotion = holdPads
  }
) {
  const voiced = voiceTimeline(timeline, { low: 50, high: 69, voices: 4 });
  for (const { beat, duration, midi } of chordsIn(voiced, section).flatMap(padMotion)) {
    builder.note(padChannel, beat, midi, duration, PAD_VELOCITY);
  }
  const { startBar, endBar } = section;
  const middleBar = (startBar + endBar) / 2;
  addMelody(builder, { startBar, endBar: middleBar }, timeline, {
    hook,
    channel: softChannel,
    level: INTRODUCTION_LEVEL,
    placement
  });
  addMelody(builder, { startBar: middleBar, endBar }, timeline, {
    hook: leadHook,
    channel: leadChannel,
    level: APPROACH_LEVEL,
    placement
  });
  const [closed, open] = approachCutoffs;
  builder.automate(leadChannel, beatOf(startBar), 'cutoff', closed);
  builder.automate(leadChannel, beatOf(middleBar), 'cutoff', open, beatOf(endBar - middleBar));
  builder.automate(leadChannel, beatOf(endBar), 'cutoff', builder.channelSetting(leadChannel, 'cutoff'));
}
