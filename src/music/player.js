/*
 * Real-time music playback for games: play, stop, crossfade between songs, adaptive intensity and
 * beat/bar/marker callbacks for syncing game events to the music.
 *
 * Scheduling follows the "tale of two clocks" pattern: a JavaScript timer wakes up often and schedules
 * every note due within the next fraction of a second on the sample-accurate audio clock. Background tabs
 * throttle timers to about once a second, so a hidden page schedules further ahead.
 */

import { createSession } from './session.js';
import { clamp } from '../core/units.js';

const TICK_MILLISECONDS = 25;
const LOOKAHEAD_SECONDS = 0.3;
/** Hidden tabs run timers at most once per second; this covers that with room to spare. */
const HIDDEN_LOOKAHEAD_SECONDS = 1.6;
/** A short gap before the first note, so it is never scheduled in the past. */
const START_DELAY_SECONDS = 0.08;
const QUICK_FADE_SECONDS = 0.05;
/** Two songs running side by side can overload the audio thread, so a faded one is taken down almost at once. */
const DISPOSE_MARGIN_SECONDS = 0.05;

function isPageHidden() {
  return typeof document !== 'undefined' && document.hidden;
}

export class MusicPlayer {
  /**
   * @param {AudioContext} context
   * @param {AudioNode} destination The music bus.
   */
  constructor(context, destination) {
    this.context = context;
    this.destination = destination;
    this.current = null;
    this.fading = new Set();
    this.intensity = 1;
    this.timer = null;
    this.listeners = { beat: new Set(), bar: new Set(), marker: new Set(), round: new Set(), end: new Set() };
    this.lastNotifiedBeat = -1;
    this.playToken = 0;
    /** Total time spent scheduling notes on the page's own thread: the music's cost to a game's frame. */
    this.schedulingMilliseconds = 0;
    if (typeof document !== 'undefined') {
      // Catch up immediately when a tab becomes visible again instead of waiting for the next tick.
      document.addEventListener('visibilitychange', () => this.tick());
    }
  }

  /**
   * Starts a song. Pre-rendered instruments are prepared first, so the returned promise resolves once
   * the music actually starts.
   * @param {object} song Song data (from a genre generator or SongBuilder).
   * @param {{fadeIn?:number, crossfade?:number, startBeat?:number, tempo?:number, nextRound?:Function}} [options] Times in
   *   seconds. tempo is in beats per minute, by default the song's own. nextRound gets the round that ends and returns the next one, each time the song loops.
   */
  async play(song, { fadeIn = 0, crossfade = 0, startBeat = 0, tempo = song.bpm, nextRound = null } = {}) {
    const token = ++this.playToken;
    const session = createSession(this.context, song, this.destination, { nextRound, tempo });
    await session.prepare();
    if (token !== this.playToken) {
      // Another play() or stop() was called while this song was preparing.
      session.dispose();
      return;
    }
    const now = this.context.currentTime;
    const startTime = now + START_DELAY_SECONDS;
    if (crossfade > 0) {
      this.retireCurrent(startTime, crossfade);
    } else {
      this.retireCurrent(now, QUICK_FADE_SECONDS);
    }
    session.onMarker((marker, time) => this.notifyAt(time, 'marker', marker));
    session.onRound((nextSong, time) => this.notifyAt(time, 'round', { song: nextSong }));
    session.setIntensity(this.intensity, startTime, 0);
    session.fade(fadeIn > 0 || crossfade > 0 ? 0 : 1, 1, startTime, Math.max(fadeIn, crossfade, 0.01));
    session.start(startTime, startBeat);
    this.current = session;
    this.lastNotifiedBeat = startBeat - 1;
    this.ensureTimer();
    this.tick();
  }

  /** Stops the music, fading out over the given number of seconds. */
  stop({ fadeOut = 0.5 } = {}) {
    this.playToken++;
    this.retireCurrent(this.context.currentTime, Math.max(QUICK_FADE_SECONDS, fadeOut));
  }

  /**
   * Adaptive music: channels whose minIntensity is above the level fade out, the rest fade in.
   * 0 is calm (exploring), 1 is everything (combat, boss).
   */
  setIntensity(level, rampSeconds = 2) {
    this.intensity = clamp(level, 0, 1);
    this.current?.setIntensity(this.intensity, this.context.currentTime, rampSeconds);
  }

  /** Changes the tempo of the playing song on the fly, in beats per minute. The pitch stays the same. */
  setTempo(bpm) {
    this.current?.setTempo(bpm);
  }

  /** The tempo that is playing, or null. */
  get tempo() {
    return this.current?.tempo ?? null;
  }

  get isPlaying() {
    return this.current !== null;
  }

  get song() {
    return this.current?.song ?? null;
  }

  /** Current position: beat and bar (0-based, folded into the loop) of the playing song, or null. */
  getPosition() {
    if (!this.current) {
      return null;
    }
    const beat = Math.max(0, this.current.positionAt(this.context.currentTime));
    const beatsPerBar = this.current.song.beatsPerBar ?? 4;
    return { beat, bar: Math.floor(beat / beatsPerBar), beatInBar: beat % beatsPerBar };
  }

  /**
   * Subscribes to 'beat' and 'bar' ({beat, bar}), 'marker' ({beat, name}), 'round' ({song}) and
   * 'end' events.
   * Callbacks fire when the moment is heard, not when it is scheduled. Returns an unsubscribe function.
   */
  on(eventName, callback) {
    const set = this.listeners[eventName];
    if (!set) {
      throw new Error(`Unknown event: ${eventName}. Events: ${Object.keys(this.listeners).join(', ')}`);
    }
    set.add(callback);
    return () => set.delete(callback);
  }

  retireCurrent(time, fadeSeconds) {
    const session = this.current;
    if (!session) {
      return;
    }
    this.current = null;
    session.fade(1, 0, time, fadeSeconds);
    this.fading.add(session);
    const disposeDelay = (time - this.context.currentTime + fadeSeconds + DISPOSE_MARGIN_SECONDS) * 1000;
    setTimeout(() => {
      this.fading.delete(session);
      session.dispose();
    }, disposeDelay);
  }

  ensureTimer() {
    if (this.timer === null) {
      this.timer = setInterval(() => this.tick(), TICK_MILLISECONDS);
    }
  }

  tick() {
    const start = performance.now();
    this.scheduleAhead();
    this.schedulingMilliseconds += performance.now() - start;
  }

  scheduleAhead() {
    const lookahead = isPageHidden() ? HIDDEN_LOOKAHEAD_SECONDS : LOOKAHEAD_SECONDS;
    const until = this.context.currentTime + lookahead;
    for (const session of this.fading) {
      session.scheduleUntil(until);
    }
    if (this.current) {
      this.scheduleBeatCallbacks(until);
      const stillPlaying = this.current.scheduleUntil(until);
      if (!stillPlaying) {
        this.finishCurrent();
      }
    }
    if (!this.current && this.fading.size === 0 && this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  finishCurrent() {
    const session = this.current;
    const endTime = session.beatToTime(session.song.lengthBeats);
    this.notifyAt(endTime, 'end', { title: session.song.title });
    this.retireCurrent(endTime, QUICK_FADE_SECONDS);
  }

  scheduleBeatCallbacks(until) {
    if (this.listeners.beat.size === 0 && this.listeners.bar.size === 0) {
      this.lastNotifiedBeat = Math.floor(this.current.timeToBeat(until));
      return;
    }
    const session = this.current;
    const lastBeat = Math.floor(session.timeToBeat(until));
    const beatsPerBar = session.song.beatsPerBar ?? 4;
    for (let absoluteBeat = this.lastNotifiedBeat + 1; absoluteBeat <= lastBeat; absoluteBeat++) {
      const time = session.beatToTime(absoluteBeat);
      const beat = Math.round(session.positionAt(time));
      const bar = Math.floor(beat / beatsPerBar);
      this.notifyAt(time, 'beat', { beat, bar });
      if (beat % beatsPerBar === 0) {
        this.notifyAt(time, 'bar', { beat, bar });
      }
    }
    this.lastNotifiedBeat = lastBeat;
  }

  notifyAt(time, eventName, payload) {
    const listeners = this.listeners[eventName];
    if (listeners.size === 0) {
      return;
    }
    const delay = Math.max(0, (time - this.context.currentTime) * 1000);
    setTimeout(() => {
      for (const listener of listeners) {
        listener(payload);
      }
    }, delay);
  }
}
