/*
 * Learns how human drummers play hip hop and funk from the Groove MIDI Dataset, and writes src/learned/hip-hop-drums.js
 * and src/learned/funk-drums.js. Run it with: node tools/learn/drum-grooves.js
 */

import { writeFileSync } from 'node:fs';
import { createRandom } from '../../src/core/random.js';
import { GROOVE_VOICES, STEPS, VOICES, drummersOf, isHit, loadRecordings, mean, range } from './drum-bars.js';
import { bitsOnUnseen, learnStyles } from './drum-styles.js';
import { learnFills, learnHold, learnTiming, learnVelocities, markFills } from './drum-touch.js';

const LEARNED = new URL('../../src/learned/', import.meta.url);
const SEED = 1;
/** Faster recordings are played in double time, so that their 16ths are not the 16ths of these styles. */
const FASTEST_HIP_HOP = 112;
const FASTEST_FUNK = 125;
const isHipHop = ({ style, bpm }) => style.startsWith('hiphop') && bpm <= FASTEST_HIP_HOP;
const isFunk = ({ style, bpm }) =>
  /^(funk|neworleans\/funk|soul|dance\/breakbeat)/.test(style) && !style.includes('shuffle') && bpm <= FASTEST_FUNK;
/** These are played on one instrument, whose velocities are kept as they are; the others become shares of their loudest step. */
const SNARE_VOICES = ['snare', 'ghost', 'tom'];
/** From a standard deviation to the reach of an even spread. */
const EVEN_SPREAD = Math.sqrt(3);
/** What a voice was compared with had a looseness of its own: about three other hits, a third of the variance more. */
const REFERENCE_NOISE = Math.sqrt(4 / 3);
/** The most that swing can be in the engine: a third of a 16th. */
const FULL_SWING = 1 / 3;

const byVoice = (voices, learn) => Object.fromEntries(voices.map(voice => [voice, learn(voice)]));

function touchOf(recordings, voices, ratesOf) {
  const holds = byVoice(GROOVE_VOICES, voice => learnHold(recordings, voice, ratesOf));
  const velocities = byVoice(voices, voice => learnVelocities(recordings, voice));
  return {
    hold: byVoice(GROOVE_VOICES, voice => holds[voice].hold),
    alike: byVoice(GROOVE_VOICES, voice => holds[voice].alike),
    velocities: byVoice(voices, voice => {
      const { usual } = velocities[voice];
      const loudest = SNARE_VOICES.includes(voice) ? 1 : Math.max(...usual);
      return usual.map(velocity => velocity / loudest);
    }),
    spreads: byVoice(voices, voice => velocities[voice].spread * EVEN_SPREAD)
  };
}

function timingOf(recordings) {
  const timing = byVoice(VOICES, voice => learnTiming(recordings, voice));
  return byVoice(VOICES, voice => ({
    late: timing[voice].late - timing.kick.late,
    loose: (timing[voice].spread * EVEN_SPREAD) / REFERENCE_NOISE
  }));
}

const swingsOf = recordings =>
  recordings
    .filter(({ swing }) => swing !== null)
    .map(({ swing }) => Math.min(1, Math.max(0, swing / FULL_SWING)))
    .sort((one, other) => one - other);

const overallRates = recordings =>
  byVoice(GROOVE_VOICES, voice =>
    range(STEPS).map(step =>
      mean(recordings.map(({ bars }) => mean(bars.map(bar => (isHit(bar, voice, step) ? 1 : 0)))))
    )
  );

function learnHipHop() {
  const recordings = markFills(loadRecordings(isHipHop));
  const styles = learnStyles(recordings, createRandom(SEED));
  const ratesOf = recording => styles.find(({ members }) => members.includes(recording)).rates;
  console.log(`Hip hop: ${recordings.length} recordings, ${styles.length} styles`);
  styles.forEach(({ members }) => console.log(`  ${members.length} recordings by ${drummersOf(members).join(', ')}`));
  for (const count of [1, 2, 3]) {
    const bits = bitsOnUnseen(recordings, count, createRandom(SEED)).map(value => value?.toFixed(1) ?? '-');
    console.log(`  bits a bar on each unseen drummer with ${count} styles: ${bits.join(', ')}`);
  }
  const { count, ...fills } = learnFills(recordings);
  console.log(`  ${count} fills`);
  return {
    styles: styles.map(({ weight, rates }) => ({ weight, rates })),
    ...touchOf(recordings, VOICES, ratesOf),
    fills,
    timing: timingOf(recordings),
    swings: swingsOf(recordings)
  };
}

function learnFunk() {
  const recordings = markFills(loadRecordings(isFunk));
  const rates = overallRates(recordings);
  console.log(`Funk: ${recordings.length} recordings by ${drummersOf(recordings).join(', ')}`);
  const { hold, velocities, spreads } = touchOf(recordings, GROOVE_VOICES, () => rates);
  return { rates, hold, velocities, spreads };
}

const HEADER = `Written by tools/learn/drum-grooves.js: do not edit by hand.
 * Learned from the Groove MIDI Dataset by Google LLC (Gillick et al., 2019), CC BY 4.0:
 * https://magenta.tensorflow.org/datasets/groove
 *
 * Lists of 16 go by the 16ths of a bar. rates: how often a voice hits there. hold: the chance that a step does what the
 * groove does instead of being played anew. velocities and spreads: the usual velocity, and how far from it the velocity of
 * a bar may be, as a share of it.`;
const HIP_HOP_NOTES = `
 * alike: how much of the first bar of a groove is in its second. fills: the chance of one in each bar of eight, the beat it
 * starts on, the line of the snare and the toms after a rest of 1, 2 and 3 or more steps, and how much of it is on the toms.
 * timing: how late a voice is after the kick, and how loose, in beats. swings: those of the recordings, 1 being a triplet.`;

function write(file, name, title, table) {
  const text = JSON.stringify(table, (_, value) =>
    typeof value === 'number' ? Math.round(value * 1000) / 1000 : value
  );
  writeFileSync(
    new URL(file, LEARNED),
    `/*\n * ${title} ${HEADER}${title.includes('hip hop') ? HIP_HOP_NOTES : ''}\n */\n\nexport const ${name} = ${text};\n`
  );
}

write('hip-hop-drums.js', 'HIP_HOP_DRUMS', 'How human drummers play hip hop.', learnHipHop());
write('funk-drums.js', 'FUNK_DRUMS', 'How human drummers play funk, soul and breakbeats.', learnFunk());
