/* What the song's automation does to each channel's effects, in a form the arrangement view can draw. */

import { channelSetting } from '../src/index.js';

/** A filter sweep this wide, in octaves, fills the height of a lane. */
const FULL_SWEEP_OCTAVES = 5;
const LOWEST_AUDIBLE_HZ = 30;

/** Automatable parameters shown as effects, with their names and colours. Filters are measured in Hz. */
export const EFFECTS = {
  flanger: { label: 'Flanger', color: '#ff7a66' },
  phaser: { label: 'Phaser', color: '#c99bff' },
  longReverb: { label: 'Reverb', color: '#7aa7ff' },
  delay: { label: 'Delay', color: '#62d2a2' },
  cutoff: { label: 'Low-pass', color: '#f59ac9', isFrequency: true },
  highpass: { label: 'High-pass', color: '#5fd6e8', isFrequency: true },
  vibrato: { label: 'Vibrato', color: '#8ff0c0' },
  wobble: { label: 'LFO', color: '#f4f4f4' },
  distortion: { label: 'Distortion', color: '#ff5d8f' },
  crusher: { label: 'Crusher', color: '#b9e04a' },
  arp: { label: 'Arp', color: '#ff9d3c' },
  glide: { label: 'Glide', color: '#e6c79c' },
  attack: { label: 'Attack', color: '#4fe0c0' },
  release: { label: 'Release', color: '#a7b8d8' }
};
export const GATE = { label: 'Gate', color: '#ffc93c' };

/** Musicians' names for an arpeggio's notes per beat; T stands for triplets. */
const ARP_RATE_NAMES = { 2: '1/8', 3: '1/8T', 4: '1/16', 6: '1/16T', 8: '1/32' };
const FASTEST_ARP_RATE = 8;
/** Effects that are times of single notes, and how many milliseconds of each fill the height of a lane. */
const LONG_TIMES_MS = { glide: 120, attack: 100, release: 1000 };

/**
 * The stretches of the song in which an effect is moved away from the channel's own setting while the
 * channel plays.
 * @returns {Array<{effect:string, from:number, rampEnd:number, to:number, base:number, start:number, level:number}>}
 *   Times in beats; start and level are the effect's values at both ends of the ramp.
 */
export function effectMoves(song, channel) {
  const notes = song.events.filter(event => event.channel === channel);
  const lastNoteEnd = Math.max(...notes.map(note => note.beat + note.duration));
  const automated = Object.keys(EFFECTS).flatMap(effect => {
    const base = channelSetting(song.channels[channel], effect);
    const changes = song.automation.filter(item => item.channel === channel && item.param === effect);
    return changes
      .map((change, index) => ({
        effect,
        base,
        start: changes[index - 1]?.value ?? base,
        level: change.value,
        from: change.beat,
        rampEnd: change.beat + change.rampBeats,
        to: Math.min(changes[index + 1]?.beat ?? song.lengthBeats, lastNoteEnd)
      }))
      .filter(move => move.level !== base && move.to > move.from);
  });
  const noteTimeMoves = Object.keys(LONG_TIMES_MS).flatMap(effect => movesOfNoteTime(notes, effect));
  return [...automated, ...arpMoves(notes), ...noteTimeMoves];
}

/** One stretch per beat that an arpeggiator plays, as high as it is fast. */
function arpMoves(notes) {
  return notes
    .filter(note => note.arpRate && Number.isInteger(note.beat))
    .map(({ beat, arpRate }) => {
      const level = arpRate / FASTEST_ARP_RATE;
      return { effect: 'arp', base: 0, start: level, level, from: beat, rampEnd: beat, to: beat + 1 };
    });
}

/** One stretch per beat in which a note has the time in question, such as a slide, as high as the time is long. */
function movesOfNoteTime(notes, effect) {
  const times = new Map(notes.filter(note => note[effect]).map(note => [Math.floor(note.beat), note[effect]]));
  return [...times].map(([beat, seconds]) => {
    const level = (seconds * 1000) / LONG_TIMES_MS[effect];
    return { effect, base: 0, start: level, level, from: beat, rampEnd: beat, to: beat + 1 };
  });
}

/** The effect's value at a beat inside the move. Frequencies move evenly in octaves, as the engine ramps them. */
export function moveValueAt({ effect, start, level, from, rampEnd }, beat) {
  const progress = Math.min(1, (beat - from) / Math.max(0.001, rampEnd - from));
  return EFFECTS[effect].isFrequency ? start * (level / start) ** progress : start + (level - start) * progress;
}

/** How strong a value of the move's effect is, 0-1: a filter's by how far it has moved from its open position. */
export function strengthOf({ effect, base }, value) {
  if (!EFFECTS[effect].isFrequency) {
    return Math.min(1, value);
  }
  const octaves = Math.abs(Math.log2(Math.max(LOWEST_AUDIBLE_HZ, value) / Math.max(LOWEST_AUDIBLE_HZ, base)));
  return Math.min(1, octaves / FULL_SWEEP_OCTAVES);
}

export function formatEffectValue(effect, value) {
  if (effect === 'arp') {
    return ARP_RATE_NAMES[Math.round(value * FASTEST_ARP_RATE)];
  }
  if (effect in LONG_TIMES_MS) {
    return `${Math.round(value * LONG_TIMES_MS[effect])} ms`;
  }
  return EFFECTS[effect].isFrequency ? `${Math.round(value)} Hz` : toPercent(value);
}

export function toPercent(share) {
  return `${Math.round(share * 100)} %`;
}
