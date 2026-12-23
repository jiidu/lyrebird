/*
 * Lyrebird: the engine object a game creates once. It owns the audio context, the master bus, the
 * music player and the sound effect player.
 *
 *   const sound = new Lyrebird();
 *   sound.unlockOnFirstGesture();             // browsers start audio only after a click or key press
 *   sound.playMusic('techno', { seed: 7 });
 *   sound.playSfx('coin');
 */

import { createMaster } from './mix/master.js';
import { createReverb } from './effects/reverb.js';
import { MusicPlayer } from './music/player.js';
import { createRoundComposer, generateSong } from './genres/index.js';
import { SFX_PRESETS, playSfxLayers } from './sfx/sfx.js';
import { createInstrument } from './instruments/index.js';
import { noteToMidi } from './core/theory.js';

/** A mouse press counts as a gesture at once, but a touch only when the finger lifts. */
const UNLOCK_EVENTS = ['pointerdown', 'pointerup', 'keydown', 'touchend', 'click'];

function createAudioContext() {
  const AudioContextClass = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (!AudioContextClass) {
    throw new Error('This browser does not support the Web Audio API');
  }
  return new AudioContextClass({ latencyHint: 'interactive' });
}

export class Lyrebird {
  /**
   * @param {object} [options]
   * @param {BaseAudioContext} [options.context] An existing audio context to share; one is created if left out.
   * @param {number} [options.masterVolume] 0–1.
   * @param {number} [options.musicVolume] 0–1.
   * @param {number} [options.sfxVolume] 0–1.
   * @param {string} [options.sfxReverb] Reverb preset for sound effects and played notes.
   * @param {number} [options.sfxReverbLevel] How much of every effect goes to that reverb, 0–1.
   */
  constructor({
    context,
    masterVolume = 0.9,
    musicVolume = 0.8,
    sfxVolume = 1,
    sfxReverb = 'room',
    sfxReverbLevel = 0.12
  } = {}) {
    this.context = context ?? createAudioContext();
    this.master = createMaster(this.context, { masterVolume, musicVolume, sfxVolume });
    this.music = new MusicPlayer(this.context, this.master.music);

    this.sfxInput = this.context.createGain();
    this.sfxInput.connect(this.master.sfx);
    this.sfxReverb = createReverb(this.context, sfxReverb);
    this.sfxReverbSend = this.context.createGain();
    this.sfxReverbSend.gain.value = sfxReverbLevel;
    this.sfxInput.connect(this.sfxReverbSend).connect(this.sfxReverb.input);
    this.sfxReverb.output.connect(this.master.sfx);

    this.instruments = new Map();
    this.removeUnlockListeners = null;
  }

  /** Resumes audio. Call from a user gesture (click, key press); browsers keep audio suspended until one. */
  async unlock() {
    if (this.context.state === 'suspended') {
      await this.context.resume();
    }
  }

  /** Unlocks audio on the first click, touch or key press anywhere on the page. */
  unlockOnFirstGesture(target = globalThis.document) {
    if (!target || this.removeUnlockListeners) {
      return;
    }
    const handler = async () => {
      await this.unlock();
      // A browser may refuse the first of a gesture's events, so keep listening until sound really runs.
      if (this.isUnlocked) {
        this.removeUnlockListeners();
      }
    };
    UNLOCK_EVENTS.forEach(eventName => target.addEventListener(eventName, handler, { passive: true }));
    this.removeUnlockListeners = () => {
      UNLOCK_EVENTS.forEach(eventName => target.removeEventListener(eventName, handler));
      this.removeUnlockListeners = () => {};
    };
  }

  get isUnlocked() {
    return this.context.state === 'running';
  }

  /** Composes a song: see genres/index.js. */
  generate(genre, options) {
    return generateSong(genre, options);
  }

  /**
   * Plays music: a genre name (composed with options.seed etc.) or song data.
   * @param {string|object} songOrGenre
   * @param {object} [options] Genre options plus fadeIn, crossfade, startBeat and tempo (see MusicPlayer.play),
   *   and endless: true to compose a new round each time a genre's song loops.
   * @returns {Promise<object>} The song that is playing.
   */
  async playMusic(songOrGenre, options = {}) {
    const { fadeIn, crossfade, startBeat, tempo, endless = false, ...genreOptions } = options;
    const isGenre = typeof songOrGenre === 'string';
    const song = isGenre ? generateSong(songOrGenre, genreOptions) : songOrGenre;
    const nextRound = isGenre && endless ? createRoundComposer(songOrGenre, genreOptions) : null;
    await this.music.play(song, { fadeIn, crossfade, startBeat, tempo, nextRound });
    return song;
  }

  stopMusic(options) {
    this.music.stop(options);
  }

  /** Adaptive music: 0 calm … 1 full. See MusicPlayer.setIntensity. */
  setIntensity(level, rampSeconds) {
    this.music.setIntensity(level, rampSeconds);
  }

  /** Changes the music's tempo while it plays, in beats per minute. */
  setTempo(bpm) {
    this.music.setTempo(bpm);
  }

  /**
   * Plays a sound effect: a name from SFX_PRESETS or a list of layers (see sfx/sfx.js).
   * @param {string|Array<object>} nameOrLayers
   * @param {{volume?:number, pitch?:number, pan?:number, variation?:number, time?:number}} [options]
   */
  playSfx(nameOrLayers, options = {}) {
    const layers = typeof nameOrLayers === 'string' ? SFX_PRESETS[nameOrLayers] : nameOrLayers;
    if (!layers) {
      throw new Error(`Unknown sound effect: ${nameOrLayers}. Effects: ${Object.keys(SFX_PRESETS).join(', ')}`);
    }
    playSfxLayers(this.context, this.sfxInput, layers, options);
  }

  /**
   * Plays a single note on an instrument, e.g. for a playable piano in a game or musical feedback.
   * @param {string|object} instrument Preset name or preset object.
   * @param {string|number} note 'C4' or a MIDI number.
   * @param {{duration?:number, velocity?:number, time?:number}} [options] duration in seconds.
   */
  playNote(instrument, note, { duration = 0.5, velocity = 0.8, time = this.context.currentTime } = {}) {
    this.getInstrument(instrument).play(time, { midi: noteToMidi(note), duration, velocity });
  }

  getInstrument(instrument) {
    const cacheKey = typeof instrument === 'string' ? instrument : JSON.stringify(instrument);
    if (!this.instruments.has(cacheKey)) {
      const created = createInstrument(this.context, instrument);
      created.output.connect(this.sfxInput);
      this.instruments.set(cacheKey, created);
    }
    return this.instruments.get(cacheKey);
  }

  /** Sets the volume (0–1) of 'master', 'music' or 'sfx'. */
  setVolume(bus, value) {
    this.master.setVolume(bus, value);
  }

  getVolume(bus) {
    return this.master.getVolume(bus);
  }

  /** An AnalyserNode on the final output, for spectrum displays and graphics that react to the sound. */
  createAnalyser() {
    const analyser = this.context.createAnalyser();
    this.master.output.connect(analyser);
    return analyser;
  }

  /** Stops everything and releases the audio context. */
  async dispose() {
    this.music.stop({ fadeOut: 0 });
    this.removeUnlockListeners?.();
    if (this.context.close) {
      await this.context.close();
    }
  }
}
