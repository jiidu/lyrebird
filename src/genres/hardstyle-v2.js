/*
 * Hardstyle (v2): the sounds, melodies and kicks of hardstyle.js, arranged and balanced as recorded hardstyle is. The
 * numbers were measured from 8 openly licensed tracks by 7 artists. That is too few to learn probabilities from, so only
 * what at least 5 of the artists share has been followed (see tools/learn).
 */

import { CHANNELS, composeHardstyle } from './hardstyle.js';

/**
 * 5 of the 7 artists leave the kick out of 27 to 49 % of their bars, and in 6 of them it never goes on for more than about
 * 60 bars. The second breakdown is there for both.
 */
const FORM = [
  { name: 'intro', bars: 16 },
  { name: 'reverse bass', bars: 32 },
  { name: 'breakdown', bars: 32 },
  { name: 'climax', bars: 32 },
  { name: 'breakdown', bars: 16 },
  { name: 'raw', bars: 32 },
  { name: 'outro', bars: 16 }
];
/** 5 of the 7 artists open without the kick, for 8 to 16 bars. */
const BARS_BEFORE_KICK = 8;
/** 5 of the 7 artists rest the kick for 2 to 7 bars where one part with it leads to another; 4 is the median. */
const KICK_REST_BARS = 4;
/** 4 of the 7 artists keep to 150 exactly, a fifth to 148, and nobody is faster. */
const TEMPOS = [150, 150, 150, 150, 148];
/**
 * Where the kick plays, 6 of the 7 artists have less than the original between 300 Hz and 1 kHz, by about 5 dB, and all of
 * them have more above 3 kHz.
 */
const CLEAR_MIDDLE = { low: 0, mid: -10, midFrequency: 550, high: 7 };
const CLEARED_CHANNELS = [
  'kick',
  'roundKick',
  'crunchKick',
  'sawKick',
  'shortKick',
  'reverseBass',
  'sawLead',
  'wideLead'
];
/** In dB. The cymbals bring back the top that the recordings have. */
const CYMBAL_VOLUMES = { openHat: 5, closedHat: -1, ride: -2 };

const BALANCED_CHANNELS = Object.fromEntries(
  Object.entries(CHANNELS).map(([name, channel]) => [
    name,
    {
      ...channel,
      ...(CLEARED_CHANNELS.includes(name) ? { eq: CLEAR_MIDDLE } : {}),
      ...(name in CYMBAL_VOLUMES ? { volume: CYMBAL_VOLUMES[name] } : {})
    }
  ])
);

/** Takes the same options as generateHardstyle. */
export function generateHardstyleV2(options = {}) {
  return composeHardstyle(options, {
    title: 'Hardstyle (v2)',
    tempos: TEMPOS,
    form: FORM,
    channels: BALANCED_CHANNELS,
    barsBeforeKick: BARS_BEFORE_KICK,
    kickRestBars: KICK_REST_BARS
  });
}
