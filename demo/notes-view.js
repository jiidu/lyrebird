/* A piano roll of the pitched parts: the four bars around the playhead, each part in its own colour. */

import { INSTRUMENT_PRESETS, midiToNoteName } from '../src/index.js';
import { prepareCanvas } from './canvas.js';

const HEIGHT = 190;
const LEGEND_ROW_HEIGHT = 20;
const LEGEND_COLUMNS = 5;
const LABEL_WIDTH = 34;
const WINDOW_BARS = 4;
const UNPITCHED_ENGINES = ['drum', 'fx'];
const PART_COLORS = [
  '#7aa7ff',
  '#ffc93c',
  '#ff7a66',
  '#62d2a2',
  '#c99bff',
  '#5fd4e6',
  '#ff9bd0',
  '#b8e05a',
  '#ffa552',
  '#d0d4e0'
];
const COLORS = { text: '#a9adb8', grid: 'rgb(255 255 255 / 7%)', barLine: 'rgb(255 255 255 / 16%)', active: '#ffffff' };
const SEMITONES_PER_OCTAVE = 12;

/** @returns {{show: (song:object) => void, update: (beat:number|null) => void}} */
export function createNotesView(canvas) {
  let song = null;
  let parts = [];
  let range = { lowest: 0, highest: 1 };
  let currentBeat = null;

  function draw() {
    if (!song) {
      return;
    }
    const { context, width, height } = prepareCanvas(canvas, HEIGHT);
    const windowBeats = WINDOW_BARS * song.beatsPerBar;
    const startBeat = Math.floor((currentBeat ?? 0) / windowBeats) * windowBeats;
    const rollHeight = height - Math.ceil(parts.length / LEGEND_COLUMNS) * LEGEND_ROW_HEIGHT;
    const rowHeight = rollHeight / (range.highest - range.lowest + 1);
    const beatToX = beat => LABEL_WIDTH + ((beat - startBeat) / windowBeats) * (width - LABEL_WIDTH);
    const midiToY = midi => (range.highest - midi) * rowHeight;
    drawGrid(context, { width, height, rowHeight, range, midiToY });
    context.fillStyle = COLORS.barLine;
    for (let bar = 0; bar < WINDOW_BARS; bar++) {
      context.fillRect(Math.round(beatToX(startBeat + bar * song.beatsPerBar)), 0, 1, rollHeight);
    }
    const sounding = parts.map(part =>
      drawPart(context, part, { startBeat, endBeat: startBeat + windowBeats, beatToX, midiToY, rowHeight, currentBeat })
    );
    drawLegend(context, parts, sounding, rollHeight, width);
    if (currentBeat !== null) {
      context.fillStyle = COLORS.active;
      context.fillRect(Math.round(beatToX(currentBeat)), 0, 1, rollHeight);
    }
  }

  new ResizeObserver(draw).observe(canvas);

  return {
    show(nextSong) {
      song = nextSong;
      parts = pitchedParts(song);
      const pitches = parts.flatMap(part => part.notes.map(note => note.midi));
      range = { lowest: Math.min(...pitches) - 1, highest: Math.max(...pitches) + 1 };
      draw();
    },
    update(beat) {
      if (beat !== currentBeat) {
        currentBeat = beat;
        draw();
      }
    }
  };
}

function pitchedParts(song) {
  return Object.entries(song.channels)
    .filter(([, { instrument }]) => {
      const preset = typeof instrument === 'string' ? INSTRUMENT_PRESETS[instrument] : instrument;
      // A synth without oscillators plays only noise.
      const isNoise = preset.oscillators?.length === 0;
      return !isNoise && !UNPITCHED_ENGINES.includes(preset.engine);
    })
    .map(([channel]) => ({ channel, notes: song.events.filter(event => event.channel === channel) }))
    .filter(({ notes }) => notes.length > 0)
    .map((part, index) => ({ ...part, color: PART_COLORS[index % PART_COLORS.length] }));
}

/** A line and a name for every C, and a lighter line for every other octave landmark: the A the ear tunes to. */
function drawGrid(context, { width, rowHeight, range, midiToY }) {
  const LANDMARKS = { 0: 'C', 9: 'A', 4: 'E' };
  context.textAlign = 'left';
  for (let midi = range.lowest; midi <= range.highest; midi++) {
    if (LANDMARKS[midi % SEMITONES_PER_OCTAVE] === undefined) {
      continue;
    }
    const y = midiToY(midi) + rowHeight / 2;
    context.fillStyle = COLORS.grid;
    context.fillRect(LABEL_WIDTH, Math.round(y), width - LABEL_WIDTH, 1);
    context.fillStyle = COLORS.text;
    context.fillText(midiToNoteName(midi), 0, y);
  }
}

/** Draws a part's notes in the window and returns the names of those sounding now. */
function drawPart(context, part, { startBeat, endBeat, beatToX, midiToY, rowHeight, currentBeat }) {
  const sounding = new Set();
  for (const note of part.notes) {
    if (note.beat < startBeat || note.beat >= endBeat) {
      continue;
    }
    const isActive = currentBeat !== null && currentBeat >= note.beat && currentBeat < note.beat + note.duration;
    if (isActive) {
      sounding.add(midiToNoteName(note.midi));
    }
    const x = beatToX(note.beat);
    const noteWidth = Math.max(2, beatToX(note.beat + note.duration) - x - 1);
    context.fillStyle = isActive ? COLORS.active : part.color;
    context.fillRect(x, midiToY(note.midi), noteWidth, Math.max(3, rowHeight - 1));
  }
  return [...sounding];
}

/** The parts in their colours, each with the notes it is playing at this moment, in as many rows as they need. */
function drawLegend(context, parts, sounding, top, width) {
  const columnWidth = (width - LABEL_WIDTH) / Math.min(parts.length, LEGEND_COLUMNS);
  parts.forEach((part, index) => {
    const x = LABEL_WIDTH + (index % LEGEND_COLUMNS) * columnWidth;
    const y = top + (Math.floor(index / LEGEND_COLUMNS) + 0.5) * LEGEND_ROW_HEIGHT + 2;
    context.fillStyle = part.color;
    context.fillText(part.channel, x, y);
    const nameWidth = context.measureText(`${part.channel} `).width;
    context.fillStyle = COLORS.active;
    context.fillText(sounding[index].slice(0, 1).join(''), x + nameWidth + 2, y);
  });
}
