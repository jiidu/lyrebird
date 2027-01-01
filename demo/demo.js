/* The Lyrebird website: an algorithm that composes music, with play, stop and seeking, over visualizers that follow the beat. */

import { Lyrebird, VERSION, createRoundComposer } from '../src/index.js';
import { ALGORITHMS, byLikes } from './algorithms.js';
import { createArrangementView } from './arrangement-view.js';
import { EFFECTS } from './effects.js';
import { setUpExport } from './export.js';
import { createNotesView } from './notes-view.js';
import { setUpPatchNotes } from './patch-notes.js';
import { createPerformanceView } from './performance-view.js';
import { setUpRatings } from './ratings.js';
import { isOnline, setUpSharing } from './share.js';
import { addressWithoutSong, formatSongCode, parseSongCode, songInAddress } from './song-code.js';
import { createSpectrumView } from './spectrum-view.js';
import { SCENES, startStage } from './stage/stage.js';
import { traitsOf, withSeedToTaste } from './taste.js';
import { createTempoControl } from './tempo.js';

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
  genre: document.getElementById('genre'),
  songCode: document.getElementById('song-code'),
  hint: document.getElementById('start-hint'),
  versionNote: document.getElementById('version-note'),
  nowPlaying: document.getElementById('now-playing'),
  transport: document.getElementById('transport'),
  seek: document.getElementById('seek'),
  time: document.getElementById('time')
};

const SECONDS_PER_MINUTE = 60;
/** How many of the latest songs a new one should differ from. */
const RECENT_SONGS = 5;
const spectrumView = createSpectrumView(elements.spectrum, sound.createAnalyser());
const performanceView = createPerformanceView(elements.performance, sound);
/** The views that follow the song's notes: show(song) and update(beat). */
const songViews = [createNotesView(elements.notes), createArrangementView(elements.arrangement)];

/** What is playing: { song, algorithm, section } or null. */
let playing = null;
/** The round on the page, playing or not: { song, code, algorithm }. */
let shown = null;
/** The code of a song that was shared from another version of Lyrebird, or null. */
let linkedOldCode = null;
/** The traits of the songs that the page has chosen lately, by the name of the algorithm. */
const recentTraits = new Map();
/** True until the song has started for the first time, by itself or from the button. */
let startsByItself = true;
/** True while the seek slider is being dragged, so the position display does not fight the hand. */
let seeking = false;

const tempo = createTempoControl({
  slider: document.getElementById('tempo'),
  resetButton: document.getElementById('tempo-reset'),
  onChange(bpm) {
    sound.setTempo(bpm);
    showStatus();
  }
});

const ratings = setUpRatings({
  buttons: { good: document.getElementById('rate-good'), bad: document.getElementById('rate-bad') },
  commentForm: document.getElementById('rating-comment-form'),
  commentStatus: document.getElementById('rating-comment-status'),
  listButton: document.getElementById('open-ratings'),
  reportLink: document.getElementById('report-ratings'),
  dialog: document.getElementById('ratings'),
  version: VERSION,
  getSong: () => ({ code: shown.code, name: shown.algorithm.name, traits: traitsOf(shown.song) }),
  playCode(code) {
    elements.songCode.value = code;
    startFromCode();
  }
});

function describe(song) {
  const era = song.era ? ` · ${song.era.toUpperCase()} colour` : '';
  return `${tempo.bpm} bpm · round ${song.round + 1}${era}`;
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

/** Starts a song at once: the page updates before the audio, and switching genres cuts instead of crossfading. */
async function startSong(song, algorithm, startBeat = 0) {
  startsByItself = false;
  elements.hint.hidden = true;
  playing = { song, algorithm };
  showSong(song, algorithm);
  markPlaying(true);
  elements.transport.hidden = false;
  showStatus();
  await sound.unlock();
  await sound.music.play(song, {
    startBeat,
    tempo: tempo.bpm,
    nextRound: createRoundComposer(algorithm.genre, algorithm.options)
  });
  performanceView.startSong();
}

/**
 * Plays the chosen algorithm as soon as the browser allows sound: at once, or after the visitor's first click or
 * key press anywhere on the page, which the hint asks for.
 */
function startWhenAllowed() {
  if (startsByItself && sound.isUnlocked) {
    startFromCode();
  }
}

/** If the first press is on the play button, the button starts the song; starting it here too would stop it again. */
function leaveStartToButton({ target }) {
  if (target instanceof Node && elements.play.contains(target)) {
    startsByItself = false;
  }
}

function showSong(song, algorithm) {
  shown = { song, code: codeOf(algorithm, song.round), algorithm };
  songViews.forEach(view => view.show(song));
  showCode(shown.code);
  ratings.update();
  elements.versionNote.hidden = shown.code !== linkedOldCode;
}

/** The song has come around with a new melody: show its notes. */
function showNextRound({ song }) {
  // Stopping or seeking just before the turn leaves a round behind that is never heard.
  if (!playing || sound.music.song !== song) {
    return;
  }
  playing.song = song;
  showSong(song, playing.algorithm);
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
  const secondsPerBeat = SECONDS_PER_MINUTE / tempo.bpm;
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

function buildScenePicker() {
  const menu = document.getElementById('scenes');
  menu.append(...Object.entries(SCENES).map(([name, { label }]) => new Option(label, name)));
  menu.addEventListener('change', () => stage.show(menu.value));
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

function buildGenreMenu() {
  const unfinished = document.createElement('optgroup');
  unfinished.label = 'Work in progress';
  for (const { name, label, isUnfinished } of byLikes(ALGORITHMS)) {
    const group = isUnfinished ? unfinished : elements.genre;
    group.append(new Option(label, name));
  }
  elements.genre.append(unfinished);
}

function composeWith({ genre, options }, round = 0) {
  return sound.generate(genre, { ...options, round });
}

function codeOf({ name, options }, round) {
  return formatSongCode({ name, seed: options.seed, round });
}

/** Puts a round's code in the field, unless the visitor is typing there. */
function showCode(code) {
  if (document.activeElement !== elements.songCode) {
    elements.songCode.value = code;
  }
}

/**
 * Browsers offer the addresses they remember, and one with a song in it would open the same song again and again.
 * Some browsers do not let a page opened from disk change its address.
 */
function removeSongFromAddress() {
  if (isOnline()) {
    history.replaceState(null, '', addressWithoutSong(location.href));
  }
}

/** The code field decides what plays, so stopping and starting again repeats the round that was heard last. */
function startFromCode() {
  const chosen = parseSongCode(elements.songCode.value);
  elements.songCode.setCustomValidity(chosen ? '' : 'A song code looks like lyre-1.6.3');
  if (!chosen) {
    elements.songCode.reportValidity();
    return;
  }
  elements.genre.value = chosen.algorithm.name;
  const song = composeWith(chosen.algorithm, chosen.round);
  // The same song keeps the tempo that the visitor has given it; another one starts at its own.
  if (codeOf(chosen.algorithm, chosen.round) !== shown.code) {
    tempo.show(song);
  }
  startSong(song, chosen.algorithm);
}

function playTypedCode(event) {
  event.preventDefault();
  elements.songCode.blur();
  startFromCode();
}

function togglePlaying() {
  if (playing) {
    stopSong();
  } else {
    startFromCode();
  }
}

function anyFinishedAlgorithm() {
  const finished = ALGORITHMS.filter(({ isUnfinished }) => !isUnfinished);
  return finished[Math.floor(Math.random() * finished.length)];
}

function chosenAlgorithm() {
  return ALGORITHMS.find(({ name }) => name === elements.genre.value);
}

/** A song that the page has not chosen before, to the visitor's taste but not always like the previous ones. */
function newSongOf(algorithm) {
  const recent = recentTraits.get(algorithm.name) ?? [];
  const chosen = withSeedToTaste(algorithm, { ...ratings.tasteFor(algorithm.name), recent }, composeWith);
  recentTraits.set(algorithm.name, [...recent, traitsOf(composeWith(chosen))].slice(-RECENT_SONGS));
  return chosen;
}

function playNewSong() {
  showRound(newSongOf(chosenAlgorithm()));
  startFromCode();
}

/** Music that is playing changes to the new genre; otherwise only its notes are shown. */
function changeGenre() {
  showRound(newSongOf(chosenAlgorithm()));
  if (playing) {
    startFromCode();
  }
}

function showRound(algorithm, round = 0) {
  const song = composeWith(algorithm, round);
  tempo.show(song);
  showSong(song, algorithm);
  return song;
}

/** Opens the round in the page's address (?song=lyre-1.6.3), or else a new song in any finished genre. */
function openFirstSong() {
  const link = songInAddress(location.href);
  const linked = parseSongCode(link.code);
  const { algorithm, round } = linked ?? { algorithm: newSongOf(anyFinishedAlgorithm()), round: 0 };
  elements.genre.value = algorithm.name;
  const song = showRound(algorithm, round);
  if (linked && link.tempo) {
    tempo.set(link.tempo);
  }
  if (linked && link.version && link.version !== VERSION) {
    linkedOldCode = shown.code;
    elements.versionNote.textContent = `Shared from version ${link.version}: this may sound different.`;
    elements.versionNote.hidden = false;
  }
  removeSongFromAddress();
  return song;
}

document.getElementById('version').textContent = VERSION;
buildEffectLegend();
buildGenreMenu();
performanceView.measureAudioLoad(openFirstSong());
const stage = startStage(elements.stage, { getBeat: currentBeat, analyser: sound.createAnalyser() });
buildScenePicker();
setUpSharing({
  button: document.getElementById('open-share'),
  dialog: document.getElementById('share'),
  getSong: () => ({
    code: shown.code,
    genre: shown.algorithm.label,
    tempo: tempo.bpm,
    round: shown.song.round + 1,
    version: VERSION
  })
});
setUpExport({
  button: document.getElementById('export'),
  getExport: () => ({ song: shown.song, tempo: tempo.bpm, name: `lyrebird-${shown.code}` })
});
setUpPatchNotes({
  button: document.getElementById('open-patch-notes'),
  dialog: document.getElementById('patch-notes'),
  content: document.getElementById('patch-notes-content'),
  sourceUrl: document.getElementById('changelog').href
});

elements.play.addEventListener('click', togglePlaying);
elements.genre.addEventListener('change', changeGenre);
document.getElementById('song-code-form').addEventListener('submit', playTypedCode);
document.getElementById('new-song').addEventListener('click', playNewSong);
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
