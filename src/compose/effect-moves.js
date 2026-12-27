/*
 * Effects played like an instrument: bar by bar a layer gets one of its effects turned up, and gets its
 * own sound back on the next downbeat. The layers take turns independently, so the mix keeps changing
 * although the notes loop.
 */

const BEATS_PER_BAR = 4;
const DEFAULT_MOVE_CHANCE = 0.65;
/** Echoes and reverbs open over the last beats of a bar and ring into the next one. */
const THROW_LENGTHS = [1, 2, 3];
/** Sweeping effects need the whole bar to be heard moving. */
const WHOLE_BAR_EFFECTS = ['flanger', 'phaser', 'vibrato', 'wobble', 'crusher', 'distortion', 'cutoff', 'highpass'];
/** The move reaches its peak a little before the downbeat that ends it. */
const RAMP_SHARE = 0.9;

/**
 * @param {object} builder With the song's notes in place: only bars in which a channel plays get a move.
 * @param {object} options
 * @param {Object<string, Object<string, number>>} options.moves Per channel, its effects and how far each is
 *   turned up: { acid: { phaser: 0.7, delay: 0.5 } }. The names are automatable channel parameters.
 * @param {number} options.totalBars
 * @param {object} options.random
 * @param {number} [options.chance] How likely a layer gets a move in a bar.
 */
export function addEffectMoves(builder, { moves, totalBars, random, chance = DEFAULT_MOVE_CHANCE }) {
  for (const [channel, effects] of Object.entries(moves)) {
    const audibleBars = barsWithNotes(builder, channel);
    let previous = null;
    for (let bar = 0; bar < totalBars; bar++) {
      if (!audibleBars.has(bar) || !random.chance(chance)) {
        continue;
      }
      const names = Object.keys(effects);
      const effect = random.pick(names.length > 1 ? names.filter(name => name !== previous) : names);
      previous = effect;
      const beats = WHOLE_BAR_EFFECTS.includes(effect) ? BEATS_PER_BAR : random.pick(THROW_LENGTHS);
      const end = (bar + 1) * BEATS_PER_BAR;
      builder.automate(channel, end - beats, effect, effects[effect], beats * RAMP_SHARE);
      if (bar + 1 < totalBars) {
        builder.automate(channel, end, effect, builder.channelSetting(channel, effect));
      }
    }
  }
}

/** The bars a channel sounds in: an effect turned up on a silent layer would only cost and confuse. */
function barsWithNotes(builder, channel) {
  const bars = new Set();
  for (const { beat, duration } of builder.song.events.filter(event => event.channel === channel)) {
    for (let bar = Math.floor(beat / BEATS_PER_BAR); bar * BEATS_PER_BAR < beat + duration; bar++) {
      bars.add(bar);
    }
  }
  return bars;
}
