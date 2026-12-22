/* The song as it is played: one lane per mixer channel, every note where it sounds, and a moving playhead. */

import { prepareCanvas } from './canvas.js';
import { EFFECTS, GATE, effectMoves, formatEffectValue, moveValueAt, strengthOf, toPercent } from './effects.js';

const LANE_HEIGHT = 14;
/** Matches the label column of the transport below, so the playhead and the slider line up. */
const LABEL_WIDTH = 96;
/** What each track's effects are doing right now, right of the lanes; left out on narrow screens. */
const READOUT_WIDTH = 340;
const READOUT_MIN_CANVAS_WIDTH = 700;
const GATE_COLUMN = 66;
const EFFECT_COLUMN = 84;
/** A long text pushes the next one aside, so that they never overlap. */
const READOUT_GAP = 10;
const NOTE_HEIGHT = 4;
const LANE_PADDING = 2;
const MIN_NOTE_WIDTH = 2;
const COLORS = {
  label: '#a9adb8',
  labelActive: '#ffffff',
  lane: 'rgb(255 255 255 / 4%)',
  barLine: 'rgb(255 255 255 / 12%)',
  note: '#7d8494',
  noteActive: '#ffc93c',
  playhead: '#ffffff'
};

/**
 * @param {HTMLCanvasElement} canvas
 * @returns {{show: (song:object) => void, update: (beat:number|null) => void}}
 */
export function createArrangementView(canvas) {
  let song = null;
  let lanes = [];
  let currentBeat = null;

  function draw() {
    if (!song) {
      return;
    }
    const { context, width, height } = prepareCanvas(canvas, lanes.length * LANE_HEIGHT);
    const hasReadout = width >= READOUT_MIN_CANVAS_WIDTH;
    const lanesEnd = hasReadout ? width - READOUT_WIDTH : width;
    const beatToX = beat => LABEL_WIDTH + (beat / song.lengthBeats) * (lanesEnd - LABEL_WIDTH);
    drawBarLines(context, song, beatToX, height);
    lanes.forEach((lane, index) => {
      const top = index * LANE_HEIGHT;
      drawLane(context, lane, top, beatToX, lanesEnd, currentBeat);
      if (hasReadout && currentBeat !== null) {
        drawReadout(context, lane, top + LANE_HEIGHT / 2, lanesEnd + 10, currentBeat);
      }
    });
    if (currentBeat !== null) {
      context.fillStyle = COLORS.playhead;
      context.fillRect(Math.round(beatToX(currentBeat)), 0, 1, height);
    }
  }

  new ResizeObserver(draw).observe(canvas);

  return {
    show(nextSong) {
      song = nextSong;
      lanes = lanesOf(song);
      draw();
    },
    /** Moves the playhead; null when nothing plays. */
    update(beat) {
      if (beat !== currentBeat) {
        currentBeat = beat;
        draw();
      }
    }
  };
}

/** The channels that play something, with their notes and pitch range. */
function lanesOf(song) {
  return Object.keys(song.channels)
    .map(channel => ({ channel, notes: song.events.filter(event => event.channel === channel) }))
    .filter(({ notes }) => notes.length > 0)
    .map(({ channel, notes }) => {
      const pitches = notes.map(note => note.midi);
      return {
        label: toLabel(channel),
        notes,
        lowest: Math.min(...pitches),
        highest: Math.max(...pitches),
        moves: effectMoves(song, channel)
      };
    });
}

/** 'breakSnare' → 'Break snare' */
function toLabel(channel) {
  const words = channel.replace(/[A-Z]/g, letter => ` ${letter.toLowerCase()}`);
  return words[0].toUpperCase() + words.slice(1);
}

function drawBarLines(context, song, beatToX, height) {
  context.fillStyle = COLORS.barLine;
  for (let beat = 0; beat < song.lengthBeats; beat += song.beatsPerBar) {
    context.fillRect(Math.round(beatToX(beat)), 0, 1, height);
  }
}

function drawLane(context, lane, top, beatToX, width, currentBeat) {
  context.fillStyle = COLORS.lane;
  context.fillRect(LABEL_WIDTH, top + 1, width - LABEL_WIDTH, LANE_HEIGHT - 2);
  drawMoves(context, lane.moves, top, beatToX);
  let isSounding = false;
  for (const note of lane.notes) {
    const isActive = currentBeat !== null && currentBeat >= note.beat && currentBeat < note.beat + note.duration;
    isSounding ||= isActive;
    const x = beatToX(note.beat);
    const noteWidth = Math.max(MIN_NOTE_WIDTH, beatToX(note.beat + note.duration) - x - 1);
    context.fillStyle = isActive ? COLORS.noteActive : COLORS.note;
    context.fillRect(x, top + noteOffset(lane, note), noteWidth, NOTE_HEIGHT);
  }
  context.fillStyle = isSounding ? COLORS.labelActive : COLORS.label;
  context.fillText(lane.label, 0, top + LANE_HEIGHT / 2);
}

/** Every effect move as a wedge behind the notes, rising as the effect is turned up. */
function drawMoves(context, moves, top, beatToX) {
  const bottom = top + LANE_HEIGHT - 1;
  const height = LANE_HEIGHT - 2;
  context.globalAlpha = 0.55;
  for (const move of moves) {
    context.fillStyle = EFFECTS[move.effect].color;
    context.beginPath();
    const startTop = bottom - height * strengthOf(move, move.start);
    const levelTop = bottom - height * strengthOf(move, move.level);
    context.moveTo(beatToX(move.from), bottom);
    context.lineTo(beatToX(move.from), startTop);
    context.lineTo(beatToX(Math.min(move.rampEnd, move.to)), levelTop);
    context.lineTo(beatToX(move.to), levelTop);
    context.lineTo(beatToX(move.to), bottom);
    context.fill();
  }
  context.globalAlpha = 1;
}

/** The effects being moved on this track, side by side, and the gate of its latest note. */
function drawReadout(context, lane, y, x, beat) {
  const activeMoves = lane.moves.filter(({ from, to }) => beat >= from && beat < to);
  let nextFreeX = x;
  const write = (text, color, column) => {
    const start = Math.max(x + column, nextFreeX);
    const { width } = context.measureText(text);
    // In a rare bar where everything moves at once, the last text is left out rather than cut in half.
    if (start + width > x + READOUT_WIDTH - READOUT_GAP) {
      return;
    }
    context.fillStyle = color;
    context.fillText(text, start, y);
    nextFreeX = start + width + READOUT_GAP;
  };
  const writeMove = (move, column) => {
    const { label, color } = EFFECTS[move.effect];
    write(`${label} ${formatEffectValue(move.effect, moveValueAt(move, beat))}`, color, column);
  };
  const latest = lane.notes.findLast(note => note.beat <= beat);
  if (latest?.gate !== undefined && beat - latest.beat < 1) {
    write(`${GATE.label} ${toPercent(latest.gate)}`, GATE.color, 0);
  }
  // Arpeggios have no gate, so their speed takes its place.
  activeMoves.filter(({ effect }) => effect === 'arp').forEach(move => writeMove(move, 0));
  activeMoves
    .filter(({ effect }) => effect !== 'arp')
    .forEach((move, index) => writeMove(move, GATE_COLUMN + index * EFFECT_COLUMN));
}

/** Higher notes sit higher in the lane; a lane with a single pitch keeps them in the middle. */
function noteOffset({ lowest, highest }, note) {
  const travel = LANE_HEIGHT - NOTE_HEIGHT - LANE_PADDING * 2;
  const share = highest === lowest ? 0.5 : (note.midi - lowest) / (highest - lowest);
  return LANE_PADDING + (1 - share) * travel;
}
