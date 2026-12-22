/* The Lyrebird website: an algorithm that composes music, with play, stop and seeking, over visualizers that follow the beat. */

import { Lyrebird, VERSION, createRoundComposer } from '../src/index.js';
import { ALGORITHMS } from './algorithms.js';
import { createArrangementView } from './arrangement-view.js';
import { EFFECTS } from './effects.js';
import { createNotesView } from './notes-view.js';
import { setUpPatchNotes } from './patch-notes.js';
import { createPerformanceView } from './performance-view.js';
import { createSpectrumView } from './spectrum-view.js';
import { SCENES, startStage } from './stage/stage.js';

const sound = new Lyrebird();
sound.unlockOnFirstGesture();

const elements = {
  stage: document.getElementById('stage'),
  performance: {
    fps: document.getElementById('fps'),
    audioLoad: document.getElementById('audio-load'),
    mainThread: document.getElementById('main-thread'),
    dropouts: document.getElementById('dropouts')
  },
  spectrum: document.getElementById('spectrum'),
  notes: document.getElementById('notes'),
  arrangement: document.getElementById('arrangement'),
  play: document.getElementById('play'),
  algorithm: document.getElementById('algorithm'),
  hint: document.getElementById('start-hint'),
  nowPlaying: document.getElementById('now-playing'),
  transport: document.getElementById('transport'),
  seek: document.getElementById('seek'),
  time: document.getElementById('time')
};

const SECONDS_PER_MINUTE = 60;
const spectrumView = createSpectrumView(elements.spectrum, sound.createAnalyser());
const performanceView = createPerformanceView(elements.performance, sound);
/** The views that follow the song's notes: show(song) and update(beat). */
const songViews = [createNotesView(elements.notes), createArrangementView(elements.arrangement)];

/** What is playing: { song, algorithm, section } or null. */
let playing = null;
/** True until the song has started for the first time, by itself or from the button. */
let startsByItself = true;
/** True while the seek slider is being dragged, so the position display does not fight the hand. */
let seeking = false;

function describe(song) {
  const length = formatTime((song.lengthBeats * SECONDS_PER_MINUTE) / song.bpm);
  const era = song.era ? ` · ${song.era.toUpperCase()} colour` : '';
  return `${song.bpm} bpm · ${length} · round ${song.round + 1}${era}`;
}

function showStatus() {
  if (!playing) {
    elements.nowPlaying.textContent = 'Press play.';
    return;
  }
  const { section } = playing;
  elements.nowPlaying.textContent = `Now playing: ${describe(playing.song)}${section ? ` · ${section}` : ''}`;
}

/** The button shows what a press does next: play or stop. */
function markPlaying(isPlaying) {
  elements.play.classList.toggle('playing', isPlaying);
  elements.play.setAttribute('aria-label', isPlaying ? 'Stop' : 'Play');
}

/** Starts a song at once: the page updates before the audio, and switching algorithms cuts instead of crossfading. */
async function startSong(song, algorithm, startBeat = 0) {
  startsByItself = false;
  elements.hint.hidden = true;
  playing = { song, algorithm };
  markPlaying(true);
  elements.transport.hidden = false;
  showSong(song);
  showStatus();
  await sound.unlock();
  await sound.music.play(song, { startBeat, nextRound: createRoundComposer(algorithm.genre, algorithm.options) });
  performanceView.startSong();
}

/**
 * Plays the chosen algorithm as soon as the browser allows sound: at once, or after the visitor's first click or
 * key press anywhere on the page, which the hint asks for.
 */
function startWhenAllowed() {
  if (startsByItself && sound.isUnlocked) {
    startChosenAlgorithm();
  }
}

/** If the first press is on the play button, the button starts the song; starting it here too would stop it again. */
function leaveStartToButton({ target }) {
  if (target instanceof Node && elements.play.contains(target)) {
    startsByItself = false;
  }
}

function showSong(song) {
  songViews.forEach(view => view.show(song));
}

/** The song has come around with a new melody: show its notes. */
function showNextRound({ song }) {
  // Stopping or seeking just before the turn leaves a round behind that is never heard.
  if (!playing || sound.music.song !== song) {
    return;
  }
  playing.song = song;
  showSong(song);
  // The first section of the round may have been announced a moment before the round itself.
  showStatus();
}

function showSection({ name }) {
  if (playing) {
    playing.section = name;
    showStatus();
  }
}

function stopSong() {
  sound.stopMusic({ fadeOut: 0 });
  markPlaying(false);
  playing = null;
  elements.transport.hidden = true;
  showStatus();
}

function formatTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / SECONDS_PER_MINUTE)}:${String(whole % SECONDS_PER_MINUTE).padStart(2, '0')}`;
}

function showTime(beat) {
  const secondsPerBeat = SECONDS_PER_MINUTE / playing.song.bpm;
  elements.time.textContent = `${formatTime(beat * secondsPerBeat)} / ${formatTime(playing.song.lengthBeats * secondsPerBeat)}`;
}

function sliderBeat() {
  return Number(elements.seek.value) * playing.song.lengthBeats;
}

/** Jumps to the bar the slider points at: starting on a bar line keeps the music in phrase. */
function seekToSlider() {
  seeking = false;
  if (!playing) {
    return;
  }
  const beatsPerBar = playing.song.beatsPerBar ?? 4;
  const startBeat = Math.floor(sliderBeat() / beatsPerBar) * beatsPerBar;
  startSong(playing.song, playing.algorithm, startBeat);
}

function updateTransport(now) {
  performanceView.countFrame(now);
  const position = playing && !seeking ? sound.music.getPosition() : null;
  if (position) {
    elements.seek.value = String(position.beat / playing.song.lengthBeats);
    showTime(position.beat);
  }
  spectrumView.update();
  const beat = currentBeat();
  songViews.forEach(view => view.update(beat));
  requestAnimationFrame(updateTransport);
}

/** The song's position in beats, or null when nothing plays. */
function currentBeat() {
  return playing ? (sound.music.getPosition()?.beat ?? null) : null;
}

/** One button per visualizer; the pressed one is showing. */
function buildScenePicker() {
  const buttons = Object.entries(SCENES).map(([name, { label }], index) => {
    const button = document.createElement('button');
    button.className = 'chip';
    button.textContent = label;
    button.setAttribute('aria-pressed', String(index === 0));
    button.addEventListener('click', () => {
      stage.show(name);
      buttons.forEach(other => other.setAttribute('aria-pressed', String(other === button)));
    });
    return button;
  });
  document.getElementById('scenes').append(...buttons);
}

/** Hides the player to show only the visualizer, and brings it back. */
function toggleFullView({ currentTarget: button }) {
  const isFull = document.body.classList.toggle('full-view');
  button.setAttribute('aria-pressed', String(isFull));
}

function buildEffectLegend() {
  for (const { label, color } of Object.values(EFFECTS)) {
    const item = document.createElement('li');
    item.textContent = label;
    item.style.color = color;
    document.getElementById('effect-legend').append(item);
  }
}

function buildAlgorithmMenu() {
  elements.algorithm.append(...ALGORITHMS.map(({ name }) => new Option(name)));
}

function chosenAlgorithm() {
  return ALGORITHMS[elements.algorithm.selectedIndex];
}

function composeWith({ genre, options }) {
  return sound.generate(genre, options);
}

function startChosenAlgorithm() {
  const algorithm = chosenAlgorithm();
  startSong(composeWith(algorithm), algorithm);
}

function togglePlaying() {
  if (playing) {
    stopSong();
  } else {
    startChosenAlgorithm();
  }
}

/** Music that is playing changes to the new algorithm; otherwise only its notes are shown. */
function changeAlgorithm() {
  if (playing) {
    startChosenAlgorithm();
  } else {
    showSong(composeWith(chosenAlgorithm()));
  }
}

document.getElementById('version').textContent = VERSION;
buildEffectLegend();
buildAlgorithmMenu();
const firstSong = composeWith(chosenAlgorithm());
showSong(firstSong);
performanceView.measureAudioLoad(firstSong);
const stage = startStage(elements.stage, { getBeat: currentBeat, analyser: sound.createAnalyser() });
buildScenePicker();
setUpPatchNotes({
  button: document.getElementById('open-patch-notes'),
  dialog: document.getElementById('patch-notes'),
  content: document.getElementById('patch-notes-content'),
  sourceUrl: document.getElementById('changelog').href
});

elements.play.addEventListener('click', togglePlaying);
elements.algorithm.addEventListener('change', changeAlgorithm);
elements.seek.addEventListener('input', () => {
  seeking = true;
  if (playing) {
    showTime(sliderBeat());
  }
});
elements.seek.addEventListener('change', seekToSlider);
document.getElementById('open-info').addEventListener('click', () => document.getElementById('info').showModal());
document.getElementById('full-view').addEventListener('click', toggleFullView);
requestAnimationFrame(updateTransport);
for (const eventName of ['pointerdown', 'keydown']) {
  document.addEventListener(eventName, leaveStartToButton, { capture: true });
}
sound.context.addEventListener('statechange', startWhenAllowed);
startWhenAllowed();
sound.music.on('round', showNextRound);
sound.music.on('marker', showSection);

/* Exposed for the browser tests and for experimenting in the console. */
window.lyrebird = sound;
