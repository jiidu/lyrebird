/* Reads the notes of a standard MIDI file: just enough to study recordings of drummers. */

const HEADER = 'MThd';
const TRACK = 'MTrk';
const NOTE_ON = 0x90;
const META = 0xff;
const SYSTEM_EXCLUSIVE = [0xf0, 0xf7];
/** Messages that carry one data byte in place of two: program change and channel pressure. */
const SHORT_MESSAGES = [0xc0, 0xd0];
const MAX_VELOCITY = 127;

/**
 * Every note that is struck in the file, in order of time.
 * @param {Uint8Array} bytes
 * @returns {Array<{beat:number, note:number, velocity:number}>} Beats are quarter notes from the start, velocities 0 to 1.
 */
export function readMidiHits(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (textAt(bytes, 0) !== HEADER) {
    throw new Error('Not a MIDI file');
  }
  const ticksPerBeat = view.getUint16(12);
  if (ticksPerBeat & 0x8000) {
    throw new Error('MIDI files that count in frames are not supported');
  }
  const hits = [];
  let offset = 8 + view.getUint32(4);
  while (offset + 8 <= bytes.length) {
    const end = offset + 8 + view.getUint32(offset + 4);
    if (textAt(bytes, offset) === TRACK) {
      hits.push(...hitsOfTrack(bytes.subarray(offset + 8, end), ticksPerBeat));
    }
    offset = end;
  }
  return hits.sort((one, other) => one.beat - other.beat);
}

const textAt = (bytes, offset) => String.fromCharCode(...bytes.subarray(offset, offset + 4));

function hitsOfTrack(bytes, ticksPerBeat) {
  const hits = [];
  let position = 0;
  let ticks = 0;
  let status = 0;

  /** Numbers of seven bits a byte, of which all but the last have the highest bit set. */
  function readLength() {
    let value = 0;
    let byte;
    do {
      byte = bytes[position++];
      value = (value << 7) | (byte & 0x7f);
    } while (byte & 0x80);
    return value;
  }

  function skipData() {
    const length = readLength();
    position += length;
  }

  while (position < bytes.length) {
    ticks += readLength();
    // A message without a status byte repeats the status of the one before it.
    if (bytes[position] & 0x80) {
      status = bytes[position++];
    }
    if (status === META) {
      position++;
      skipData();
    } else if (SYSTEM_EXCLUSIVE.includes(status)) {
      skipData();
    } else {
      const kind = status & 0xf0;
      const [note, velocity] = [bytes[position], bytes[position + 1]];
      if (kind === NOTE_ON && velocity > 0) {
        hits.push({ beat: ticks / ticksPerBeat, note, velocity: velocity / MAX_VELOCITY });
      }
      position += SHORT_MESSAGES.includes(kind) ? 1 : 2;
    }
  }
  return hits;
}
