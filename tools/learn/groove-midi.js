/* Reads the Groove MIDI Dataset: human drummers on an electronic kit, recorded to a click. */

import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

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
const NOTE_ON = 0x90;
const META_EVENT = 0xff;
const SYSTEM_EXCLUSIVE = [0xf0, 0xf7];
/** Status bytes from here to the next 0x20 have one byte of data: program change and channel pressure. */
const SHORT_MESSAGES = 0xc0;
const LONG_MESSAGES_AGAIN = 0xe0;
const HIGHEST_VELOCITY = 127;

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
  const { ticksPerBeat, notes } = parseMidi(readFileSync(join(GROOVE_FOLDER, recording.file)));
  return notes
    .filter(({ note }) => DRUM_OF_NOTE[note])
    .map(({ note, tick, velocity }) => ({
      drum: DRUM_OF_NOTE[note],
      beat: tick / ticksPerBeat,
      velocity: velocity / HIGHEST_VELOCITY
    }))
    .sort((one, other) => one.beat - other.beat);
}

/** The note-ons of a Standard MIDI File in ticks. The click decides the tempo, so tempo events are not needed. */
function parseMidi(bytes) {
  if (bytes.toString('latin1', 0, 4) !== 'MThd') {
    throw new Error('Not a MIDI file');
  }
  const ticksPerBeat = bytes.readUInt16BE(12);
  const notes = [];
  let position = 8 + bytes.readUInt32BE(4);
  while (position < bytes.length) {
    const start = position + 8;
    const end = start + bytes.readUInt32BE(position + 4);
    if (bytes.toString('latin1', position, position + 4) === 'MTrk') {
      notes.push(...parseTrack(bytes.subarray(start, end)));
    }
    position = end;
  }
  return { ticksPerBeat, notes };
}

function parseTrack(bytes) {
  const notes = [];
  let position = 0;
  let tick = 0;
  let status = 0;
  const readNumber = () => {
    let value = 0;
    let byte;
    do {
      byte = bytes[position++];
      value = (value << 7) | (byte & 0x7f);
    } while (byte & 0x80);
    return value;
  };
  const skipBlock = () => {
    const length = readNumber();
    position += length;
  };
  while (position < bytes.length) {
    tick += readNumber();
    // A message without a status byte of its own repeats the one before it.
    if (bytes[position] & 0x80) {
      status = bytes[position++];
    }
    if (status === META_EVENT) {
      position++;
      skipBlock();
    } else if (SYSTEM_EXCLUSIVE.includes(status)) {
      skipBlock();
    } else if (status >= SHORT_MESSAGES && status < LONG_MESSAGES_AGAIN) {
      position++;
    } else {
      const [note, velocity] = [bytes[position++], bytes[position++]];
      if ((status & 0xf0) === NOTE_ON && velocity > 0) {
        notes.push({ tick, note, velocity });
      }
    }
  }
  return notes;
}
