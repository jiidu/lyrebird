/* What the song's automation does to each channel's effects, in a form the arrangement view can draw. */

import { channelSetting } from '../src/index.js';

/** Automatable parameters shown as effects, with their names and colours. */
export const EFFECTS = {
  flanger: { label: 'Flanger', color: '#ff7a66' },
  phaser: { label: 'Phaser', color: '#c99bff' },
  longReverb: { label: 'Reverb', color: '#7aa7ff' },
  delay: { label: 'Delay', color: '#62d2a2' }
};
export const GATE = { label: 'Gate', color: '#ffc93c' };

/**
 * The stretches of the song in which an effect is turned up past the channel's own setting.
 * @returns {Array<{effect:string, from:number, rampEnd:number, to:number, base:number, level:number}>} In beats.
 */
export function effectMoves(song, channel) {
  return Object.keys(EFFECTS).flatMap(effect => {
    const base = channelSetting(song.channels[channel], effect);
    const changes = song.automation.filter(item => item.channel === channel && item.param === effect);
    return changes
      .map((change, index) => ({
        effect,
        base,
        level: change.value,
        from: change.beat,
        rampEnd: change.beat + change.rampBeats,
        to: changes[index + 1]?.beat ?? song.lengthBeats
      }))
      .filter(move => move.level > base && move.to > move.from);
  });
}

/** The effect's level, 0–1, at a beat inside the move. */
export function moveLevelAt(move, beat) {
  const progress = Math.min(1, (beat - move.from) / Math.max(0.001, move.rampEnd - move.from));
  return move.base + (move.level - move.base) * progress;
}
