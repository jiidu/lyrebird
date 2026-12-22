/* The Lyrebird website: the demo track with play, stop and seeking. */

import { Lyrebird } from '../src/index.js';
import { DEMO_TRACKS } from './tracks.js';

const sound = new Lyrebird();
sound.unlockOnFirstGesture();

const elements = {
  tracks: document.getElementById('tracks'),
  nowPlaying: document.getElementById('now-playing'),
  transport: document.getElementById('transport'),
  seek: document.getElementById('seek'),
  time: document.getElementById('time')
};

const SECONDS_PER_MINUTE = 60;

/** What is playing: { song, label, button } or null. */
let playing = null;
/** True while the seek slider is being dragged, so the position display does not fight the hand. */
let seeking = false;

function describe(song) {
  const minutes = (song.lengthBeats * 60) / song.bpm / 60;
  const era = song.era ? ` · ${song.era.toUpperCase()} colour` : '';
  return `${song.title} · ${song.bpm} bpm · ${minutes.toFixed(1)} min, loops${era}`;
}

function showStatus(section) {
  if (!playing) {
    elements.nowPlaying.textContent = 'Press play.';
    return;
  }
  elements.nowPlaying.textContent = `Now playing: ${playing.label} — ${describe(playing.song)}${section ? ` · ${section}` : ''}`;
}

function markPlaying(button, isPlaying) {
  if (!button) {
    return;
  }
  button.classList.toggle('playing', isPlaying);
  button.textContent = isPlaying ? 'Stop' : 'Play';
}

/** Starts a song at once: the page updates before the audio, and switching tracks cuts instead of crossfading. */
async function startSong(song, label, button, startBeat = 0) {
  markPlaying(playing?.button, false);
  playing = { song, label, button };
  markPlaying(button, true);
  elements.transport.hidden = false;
  showStatus();
  await sound.unlock();
  await sound.music.play(song, { startBeat });
}

function stopSong() {
  sound.stopMusic({ fadeOut: 0 });
  markPlaying(playing?.button, false);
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
  startSong(playing.song, playing.label, playing.button, startBeat);
}

function updateTransport() {
  const position = playing && !seeking ? sound.music.getPosition() : null;
  if (position) {
    elements.seek.value = String(position.beat / playing.song.lengthBeats);
    showTime(position.beat);
  }
  requestAnimationFrame(updateTransport);
}

function buildTrackList() {
  for (const track of DEMO_TRACKS) {
    const card = document.createElement('article');
    card.className = 'track';
    const title = document.createElement('h3');
    title.textContent = track.title;
    const genre = document.createElement('p');
    genre.className = 'genre';
    genre.textContent = track.genre;
    const description = document.createElement('p');
    description.textContent = track.description;
    const button = document.createElement('button');
    button.className = 'primary';
    button.textContent = 'Play';
    button.setAttribute('aria-label', `Play ${track.title}`);
    button.addEventListener('click', () => {
      if (playing?.button === button) {
        stopSong();
      } else {
        startSong(sound.generate(track.genre, track.options), track.title, button);
      }
    });
    card.append(title, genre, description, button);
    elements.tracks.append(card);
  }
}

buildTrackList();

elements.seek.addEventListener('input', () => {
  seeking = true;
  if (playing) {
    showTime(sliderBeat());
  }
});
elements.seek.addEventListener('change', seekToSlider);
requestAnimationFrame(updateTransport);
sound.music.on('marker', marker => showStatus(marker.name));

/* Exposed for the browser tests and for experimenting in the console. */
window.lyrebird = sound;
