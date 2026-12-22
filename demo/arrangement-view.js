/* The song as it is played: one lane per mixer channel, every note where it sounds, and a moving playhead. */

import { prepareCanvas } from './canvas.js';

const LANE_HEIGHT = 14;
/** Matches the label column of the transport below, so the playhead and the slider line up. */
const LABEL_WIDTH = 96;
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
    const beatToX = beat => LABEL_WIDTH + (beat / song.lengthBeats) * (width - LABEL_WIDTH);
    drawBarLines(context, song, beatToX, height);
    lanes.forEach((lane, index) => drawLane(context, lane, index * LANE_HEIGHT, beatToX, width, currentBeat));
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
      return { label: toLabel(channel), notes, lowest: Math.min(...pitches), highest: Math.max(...pitches) };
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

/** Higher notes sit higher in the lane; a lane with a single pitch keeps them in the middle. */
function noteOffset({ lowest, highest }, note) {
  const travel = LANE_HEIGHT - NOTE_HEIGHT - LANE_PADDING * 2;
  const share = highest === lowest ? 0.5 : (note.midi - lowest) / (highest - lowest);
  return LANE_PADDING + (1 - share) * travel;
}
