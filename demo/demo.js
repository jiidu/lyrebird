/* The Lyrebird website: demo tracks, a composer playground, sound effects and an instrument keyboard. */

import { Lyrebird, GENRES, SFX_PRESETS, listInstruments, renderSong, encodeWav, midiToNoteName } from '../src/index.js';
import { DEMO_TRACKS } from './tracks.js';

const sound = new Lyrebird();
sound.unlockOnFirstGesture();

const elements = {
  tracks: document.getElementById('tracks'),
  nowPlaying: document.getElementById('now-playing'),
  transport: document.getElementById('transport'),
  seek: document.getElementById('seek'),
  time: document.getElementById('time'),
  genre: document.getElementById('genre'),
  seed: document.getElementById('seed'),
  era: document.getElementById('era'),
  play: document.getElementById('play'),
  next: document.getElementById('next'),
  stop: document.getElementById('stop'),
  exportButton: document.getElementById('export'),
  intensity: document.getElementById('intensity'),
  musicVolume: document.getElementById('music-volume'),
  sfxVolume: document.getElementById('sfx-volume'),
  beatDots: [...document.querySelectorAll('#beat span')],
  sfx: document.getElementById('sfx'),
  instrument: document.getElementById('instrument'),
  demoPhrase: document.getElementById('demo-phrase'),
  keyboard: document.getElementById('keyboard')
};

/** Computer keys for one octave from C4, laid out like a piano keyboard. */
const KEYBOARD_KEYS = ['a', 'w', 's', 'e', 'd', 'f', 't', 'g', 'y', 'h', 'u', 'j', 'k'];
const KEYBOARD_START_MIDI = 60;
const PHRASE = [60, 64, 67, 72, 71, 67, 69, 65, 64, 62, 60];
const PHRASE_STEP_SECONDS = 0.28;
const EXPORT_SECONDS = 60;
const SECONDS_PER_MINUTE = 60;
const TRANSITION_EFFECTS = ['riser', 'downlifter', 'impact', 'reverseCymbal', 'pitchRiser'];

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
    elements.nowPlaying.textContent = 'Press play on any track.';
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

function playgroundOptions() {
  const options = { seed: Number(elements.seed.value) };
  if (elements.era.value === 'none') {
    options.era = null;
  } else if (elements.era.value !== 'default') {
    options.era = elements.era.value;
  }
  return options;
}

function playPlayground() {
  const song = sound.generate(elements.genre.value, playgroundOptions());
  return startSong(song, `${elements.genre.value} #${elements.seed.value}`, null);
}

async function exportWav() {
  elements.exportButton.disabled = true;
  elements.exportButton.textContent = 'Rendering…';
  try {
    const song = sound.generate(elements.genre.value, playgroundOptions());
    const buffer = await renderSong(song, { seconds: EXPORT_SECONDS });
    const url = URL.createObjectURL(new Blob([encodeWav(buffer)], { type: 'audio/wav' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${song.title.replace(/\s+/g, '-').toLowerCase()}.wav`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) {
    elements.nowPlaying.textContent = `Export failed: ${error.message}`;
    throw error;
  } finally {
    elements.exportButton.disabled = false;
    elements.exportButton.textContent = `Export ${EXPORT_SECONDS} s WAV`;
  }
}

function buildSfxButtons() {
  for (const name of Object.keys(SFX_PRESETS)) {
    const button = document.createElement('button');
    button.textContent = name;
    button.addEventListener('click', async () => {
      await sound.unlock();
      sound.playSfx(name);
    });
    elements.sfx.append(button);
  }
}

function playKey(midi, button) {
  sound.unlock();
  sound.playNote(elements.instrument.value, midi, { duration: 0.6, velocity: 0.8 });
  button?.classList.add('active');
  setTimeout(() => button?.classList.remove('active'), 150);
}

function buildKeyboard() {
  KEYBOARD_KEYS.forEach((key, index) => {
    const midi = KEYBOARD_START_MIDI + index;
    const button = document.createElement('button');
    const name = midiToNoteName(midi);
    button.textContent = name;
    button.title = `${name} (key ${key.toUpperCase()})`;
    button.classList.toggle('sharp', name.includes('#'));
    button.addEventListener('click', () => playKey(midi, button));
    elements.keyboard.append(button);
  });
  document.addEventListener('keydown', event => {
    if (event.repeat || event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) {
      return;
    }
    const index = KEYBOARD_KEYS.indexOf(event.key.toLowerCase());
    if (index >= 0) {
      playKey(KEYBOARD_START_MIDI + index, elements.keyboard.children[index]);
    }
  });
}

async function playPhrase() {
  await sound.unlock();
  const start = sound.context.currentTime + 0.05;
  PHRASE.forEach((midi, index) => {
    const isLast = index === PHRASE.length - 1;
    sound.playNote(elements.instrument.value, midi, {
      time: start + index * PHRASE_STEP_SECONDS,
      duration: isLast ? 1.2 : PHRASE_STEP_SECONDS * 0.95,
      velocity: 0.6 + 0.3 * Math.sin((index / PHRASE.length) * Math.PI)
    });
  });
}

function flashBeat({ beat }) {
  const beatInBar = beat % elements.beatDots.length;
  elements.beatDots.forEach((dot, index) => dot.classList.toggle('on', index === beatInBar));
}

function fillSelect(select, values) {
  for (const value of values) {
    select.append(new Option(value, value));
  }
}

fillSelect(elements.genre, Object.keys(GENRES));
fillSelect(
  elements.instrument,
  listInstruments().filter(name => !TRANSITION_EFFECTS.includes(name))
);
elements.instrument.value = 'piano';
buildTrackList();
buildSfxButtons();
buildKeyboard();

elements.play.addEventListener('click', playPlayground);
elements.next.addEventListener('click', () => {
  elements.seed.value = String(Math.floor(Math.random() * 100000));
  playPlayground();
});
elements.stop.addEventListener('click', stopSong);
elements.exportButton.addEventListener('click', exportWav);
elements.intensity.addEventListener('input', () => sound.setIntensity(Number(elements.intensity.value), 1.5));
elements.musicVolume.addEventListener('input', () => sound.setVolume('music', Number(elements.musicVolume.value)));
elements.sfxVolume.addEventListener('input', () => sound.setVolume('sfx', Number(elements.sfxVolume.value)));
elements.demoPhrase.addEventListener('click', playPhrase);
elements.seek.addEventListener('input', () => {
  seeking = true;
  if (playing) {
    showTime(sliderBeat());
  }
});
elements.seek.addEventListener('change', seekToSlider);
requestAnimationFrame(updateTransport);
sound.music.on('beat', flashBeat);
sound.music.on('marker', marker => showStatus(marker.name));

/* Exposed for the browser tests and for experimenting in the console. */
window.lyrebird = sound;
