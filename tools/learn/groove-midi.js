/* Reads the Groove MIDI Dataset: human drummers on an electronic kit, recorded to a click. */

import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { readMidiHits } from './midi.js';

const DATASETS = process.env.LYREBIRD_DATASETS ?? join(homedir(), 'lyrebird-datasets');
const GROOVE_FOLDER = join(DATASETS, 'groove', 'groove');

/** The notes that the pads of the kit send, by the drum that they belong to. */
const DRUM_OF_NOTE = {
  36: 'kick',
  37: 'snare',
  38: 'snare',
  40: 'snare',
  22: 'closedHat',
  42: 'closedHat',
  26: 'openHat',
  46: 'openHat',
  51: 'ride',
  53: 'ride',
  59: 'ride',
  43: 'tom',
  45: 'tom',
  47: 'tom',
  48: 'tom',
  50: 'tom',
  58: 'tom'
};

/** The recordings as { drummer, style, bpm, type ('beat' or 'fill'), file }, those in 4/4 only. */
export function listRecordings() {
  const [header, ...rows] = readFileSync(join(GROOVE_FOLDER, 'info.csv'), 'utf8').trim().split(/\r?\n/);
  const names = header.split(',');
  return rows
    .map(row => Object.fromEntries(row.split(',').map((value, index) => [names[index], value])))
    .filter(row => row.time_signature === '4-4')
    .map(row => ({
      drummer: row.drummer,
      style: row.style,
      bpm: Number(row.bpm),
      type: row.beat_type,
      file: row.midi_filename
    }));
}

/** The hits of a recording as { drum, beat, velocity }, in order. Beats count from 0, velocities go from 0 to 1. */
export function readHits(recording) {
  return readMidiHits(readFileSync(join(GROOVE_FOLDER, recording.file)))
    .filter(({ note }) => DRUM_OF_NOTE[note])
    .map(({ note, beat, velocity }) => ({ drum: DRUM_OF_NOTE[note], beat, velocity }));
}
