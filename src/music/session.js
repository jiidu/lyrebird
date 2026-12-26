/*
 * One playing song: its instruments, mixer channels and effect buses, and a cursor that schedules the
 * song's events ahead of time. The same code drives real-time playback (MusicPlayer calls scheduleUntil
 * a little ahead of the clock) and offline rendering (scheduleUntil the end in one go).
 */

import { createInstrument } from '../instruments/index.js';
import { createChannel, channelSetting } from '../mix/channel.js';
import { createReverb } from '../effects/reverb.js';
import { createPingPongDelay } from '../effects/delay.js';
import { createEraTone } from './tone.js';

/** How much of the delay's echoes also go into the reverb: echoes that melt into the room. */
const DELAY_TO_REVERB = 0.25;
/** The sidechain recovers over this share of a beat: the classic pump of dance music. */
const SIDECHAIN_RELEASE_BEATS = 0.55;
const SECONDS_PER_MINUTE = 60;

/**
 * @param {BaseAudioContext} context
 * @param {object} firstSong
 * @param {AudioNode} destination
 * @param {object} [options]
 * @param {(song:object) => object} [options.nextRound] Called each time the song loops, with the round that
 *   ends; returns the song to play next through the same instruments and effects.
 * @param {number} [options.tempo] Beats per minute to play at, if not the song's own bpm.
 */
export function createSession(context, firstSong, destination, { nextRound = null, tempo = firstSong?.bpm } = {}) {
  validateSong(firstSong);
  validateTempo(tempo);
  let song = firstSong;
  let secondsPerBeat = SECONDS_PER_MINUTE / tempo;
  const output = context.createGain();
  const eraTone = song.era ? createEraTone(context, song.era, destination) : null;
  output.connect(eraTone ? eraTone.input : destination);

  const reverb = createReverb(context, song.reverb ?? 'hall');
  reverb.output.connect(output);
  // A second, longer room next to the first: moving a channel's sends between them changes how long its
  // reverb rings while the song plays, which a single convolver cannot do.
  const longReverb = song.longReverb ? createReverb(context, song.longReverb) : null;
  longReverb?.output.connect(output);
  const delaySettings = song.delay ?? { beats: 0.75, feedback: 0.35 };
  const delay = createPingPongDelay(context, {
    time: delaySettings.beats * secondsPerBeat,
    feedback: delaySettings.feedback
  });
  delay.output.connect(output);
  const delayToReverb = context.createGain();
  delayToReverb.gain.value = DELAY_TO_REVERB;
  delay.output.connect(delayToReverb).connect(reverb.input);

  const tracks = new Map();
  for (const [name, config] of Object.entries(song.channels)) {
    const instrument = createInstrument(context, config.instrument);
    const channel = createChannel(context, config, {
      destination: output,
      reverbInput: reverb.input,
      longReverbInput: longReverb?.input,
      delayInput: delay.input,
      secondsPerBeat
    });
    instrument.output.connect(channel.input);
    tracks.set(name, { instrument, channel, config });
  }
  const duckedTracks = [...tracks.values()].filter(track => (track.config.sidechain ?? 0) > 0);

  const cursor = {
    started: false,
    startTime: 0,
    startBeat: 0,
    /** The tempo before startTime, which a change of tempo moves to the moment of the change. */
    earlierSecondsPerBeat: secondsPerBeat,
    /** Everything before this has been handed to the audio clock. */
    scheduledUntil: 0,
    loopOffset: 0,
    event: 0,
    automation: 0,
    marker: 0,
    finished: false
  };
  const listeners = { marker: null, round: null };

  function notesByChannel() {
    const notes = new Map();
    for (const event of song.events) {
      if (!notes.has(event.channel)) {
        notes.set(event.channel, []);
      }
      notes.get(event.channel).push({ midi: event.midi, velocity: event.velocity });
    }
    return notes;
  }

  /** Renders every pre-rendered note the song needs, yielding between channels to keep the page responsive. */
  async function prepare({ yieldBetweenChannels = true } = {}) {
    for (const [name, notes] of notesByChannel()) {
      const instrument = tracks.get(name).instrument;
      if (instrument.prepare) {
        instrument.prepare(notes);
        if (yieldBetweenChannels) {
          await new Promise(resolve => setTimeout(resolve, 0));
        }
      }
    }
  }

  function beatToTime(absoluteBeat) {
    return cursor.startTime + (absoluteBeat - cursor.startBeat) * secondsPerBeat;
  }

  function timeToBeat(time) {
    const tempoThen = time < cursor.startTime ? cursor.earlierSecondsPerBeat : secondsPerBeat;
    return cursor.startBeat + (time - cursor.startTime) / tempoThen;
  }

  /**
   * Changes the tempo while the song plays. The notes that are already on the audio clock keep their times, so the
   * new tempo starts right after them, a fraction of a second from now.
   */
  function setTempo(bpm) {
    validateTempo(bpm);
    const changeTime = Math.max(cursor.scheduledUntil, cursor.startTime);
    const changeBeat = timeToBeat(changeTime);
    if (changeTime > cursor.startTime) {
      cursor.earlierSecondsPerBeat = secondsPerBeat;
    }
    cursor.startTime = changeTime;
    cursor.startBeat = changeBeat;
    secondsPerBeat = SECONDS_PER_MINUTE / bpm;
    delay.setTime(delaySettings.beats * secondsPerBeat, changeTime);
    tracks.forEach(({ channel }) => channel.setTempo(secondsPerBeat, changeTime));
  }

  function firstIndexAtOrAfter(list, beat) {
    const index = list.findIndex(item => item.beat >= beat);
    return index === -1 ? list.length : index;
  }

  function start(startTime, startBeat = 0) {
    Object.assign(cursor, {
      started: true,
      startTime,
      startBeat,
      earlierSecondsPerBeat: secondsPerBeat,
      scheduledUntil: startTime,
      loopOffset: 0,
      event: firstIndexAtOrAfter(song.events, startBeat),
      automation: firstIndexAtOrAfter(song.automation, startBeat),
      marker: firstIndexAtOrAfter(song.markers, startBeat),
      finished: false
    });
    applyAutomationState(automationStateAt(song, startBeat), startTime);
    const beatsPerBar = song.beatsPerBar ?? 4;
    const firstBarLine = beatToTime(Math.ceil(startBeat / beatsPerBar) * beatsPerBar);
    tracks.forEach(({ channel }) => channel.syncTo(firstBarLine));
  }

  function playEvent(event, time) {
    const track = tracks.get(event.channel);
    track.instrument.play(time, {
      midi: event.midi,
      duration: event.duration * secondsPerBeat,
      velocity: event.velocity,
      glideFrom: event.glideFrom,
      glide: event.glide,
      attack: event.attack,
      release: event.release,
      cutoffScale: event.cutoffScale,
      decayScale: event.decayScale,
      wave: event.wave,
      pitch: event.pitch
    });
    if (track.config.sidechainSource) {
      for (const ducked of duckedTracks) {
        ducked.channel.duck(time, SIDECHAIN_RELEASE_BEATS * secondsPerBeat);
      }
    }
  }

  function applyAutomation(item, time) {
    tracks.get(item.channel).channel.automate(item.param, time, item.value, (item.rampBeats ?? 0) * secondsPerBeat);
  }

  function applyAutomationState(state, time) {
    for (const [channelName, params] of Object.entries(state)) {
      for (const [param, value] of Object.entries(params)) {
        tracks.get(channelName).channel.automate(param, time, value, 0);
      }
    }
  }

  /** Schedules everything in [current position, untilTime). Returns false once a non-looping song has ended. */
  function scheduleUntil(untilTime) {
    if (!cursor.started || cursor.finished) {
      return !cursor.finished;
    }
    cursor.scheduledUntil = Math.max(cursor.scheduledUntil, untilTime);
    const untilBeat = timeToBeat(untilTime);
    for (;;) {
      const segmentEnd = cursor.loopOffset + song.lengthBeats;
      const limit = Math.min(untilBeat, segmentEnd);
      drain(song.events, 'event', limit, playEvent);
      drain(song.automation, 'automation', limit, applyAutomation);
      drain(song.markers, 'marker', limit, (marker, time) => listeners.marker?.(marker, time));
      if (untilBeat < segmentEnd) {
        return true;
      }
      if (song.loopStartBeat === null || song.loopStartBeat === undefined) {
        cursor.finished = true;
        return false;
      }
      wrapToLoopStart(segmentEnd);
    }
  }

  function drain(list, key, limitBeat, handle) {
    while (cursor[key] < list.length) {
      const item = list[cursor[key]];
      const absoluteBeat = item.beat + cursor.loopOffset;
      if (absoluteBeat >= limitBeat) {
        break;
      }
      handle(item, beatToTime(absoluteBeat));
      cursor[key]++;
    }
  }

  function wrapToLoopStart(segmentEnd) {
    const finished = song;
    if (nextRound) {
      song = nextRound(finished);
      validateNextRound(finished, song);
      listeners.round?.(song, beatToTime(segmentEnd));
    }
    cursor.loopOffset += song.lengthBeats - song.loopStartBeat;
    cursor.event = firstIndexAtOrAfter(song.events, song.loopStartBeat);
    cursor.automation = firstIndexAtOrAfter(song.automation, song.loopStartBeat);
    cursor.marker = firstIndexAtOrAfter(song.markers, song.loopStartBeat);
    // Filters and levels jump back to how they were at the loop point, so the loop sounds like the first pass.
    applyAutomationState(automationStateAt(song, song.loopStartBeat, finished.automation), beatToTime(segmentEnd));
  }

  function setIntensity(level, time, rampSeconds) {
    for (const track of tracks.values()) {
      track.channel.setIntensity(level, time, rampSeconds);
    }
  }

  function fade(fromLevel, toLevel, time, seconds) {
    output.gain.setValueAtTime(fromLevel, time);
    output.gain.linearRampToValueAtTime(toLevel, time + Math.max(0.01, seconds));
  }

  function dispose() {
    for (const track of tracks.values()) {
      track.instrument.dispose();
      track.channel.dispose();
    }
    reverb.dispose();
    longReverb?.dispose();
    delay.dispose();
    delayToReverb.disconnect();
    output.disconnect();
    eraTone?.dispose();
  }

  return {
    /** The round being scheduled, which can be a moment ahead of the one being heard. */
    get song() {
      return song;
    },
    /** Beats per minute now, which setTempo can move away from the song's own bpm. */
    get tempo() {
      return SECONDS_PER_MINUTE / secondsPerBeat;
    },
    setTempo,
    prepare,
    start,
    scheduleUntil,
    timeToBeat,
    beatToTime,
    setIntensity,
    fade,
    dispose,
    /** The playing position in song beats, folded back into the loop. */
    positionAt(time) {
      const absoluteBeat = timeToBeat(time);
      if (absoluteBeat < song.lengthBeats || song.loopStartBeat === null || song.loopStartBeat === undefined) {
        return absoluteBeat;
      }
      const loopLength = song.lengthBeats - song.loopStartBeat;
      return song.loopStartBeat + ((absoluteBeat - song.lengthBeats) % loopLength);
    },
    onMarker(callback) {
      listeners.marker = callback;
    },
    onRound(callback) {
      listeners.round = callback;
    }
  };
}

/**
 * The value of every automated parameter at the given beat (the last automation that has finished by then).
 * Parameters that only the previous round moved are included, so that they return to the channel's setting.
 */
function automationStateAt(song, beat, previousAutomation = []) {
  const state = {};
  for (const item of song.automation) {
    if (item.beat >= beat) {
      break;
    }
    state[item.channel] ??= {};
    state[item.channel][item.param] = item.value;
  }
  // Parameters automated only later in the song start from the channel's own setting.
  for (const item of [...song.automation, ...previousAutomation]) {
    const config = song.channels[item.channel];
    state[item.channel] ??= {};
    if (state[item.channel][item.param] === undefined) {
      state[item.channel][item.param] = channelSetting(config, item.param);
    }
  }
  return state;
}

/** The rounds share one set of instruments, channels and a clock, so only their notes and automation may differ. */
function validateNextRound(previous, next) {
  validateSong(next);
  for (const field of ['bpm', 'lengthBeats', 'loopStartBeat']) {
    if (next[field] !== previous[field]) {
      throw new Error(`The next round must keep the song's ${field} (${previous[field]}, got ${next[field]})`);
    }
  }
  const missing = Object.keys(next.channels).find(name => !previous.channels[name]);
  if (missing) {
    throw new Error(`The next round uses channel "${missing}", which the song does not have`);
  }
}

function validateTempo(bpm) {
  if (!(bpm > 0 && Number.isFinite(bpm))) {
    throw new Error(`The tempo must be a positive number of beats per minute (got ${bpm})`);
  }
}

function isDuration(seconds) {
  return Number.isFinite(seconds) && seconds >= 0;
}

/** Catches the mistakes that would otherwise fail silently in the middle of playback. */
export function validateSong(song) {
  if (!song || !(song.bpm > 0) || !(song.lengthBeats > 0)) {
    throw new Error('A song needs bpm and lengthBeats (build it with SongBuilder.build)');
  }
  for (const list of ['events', 'automation', 'markers']) {
    if (!Array.isArray(song[list])) {
      throw new Error(`A song needs a ${list} array`);
    }
  }
  for (const item of [...song.events, ...song.automation]) {
    if (!song.channels[item.channel]) {
      throw new Error(`The song uses channel "${item.channel}" but does not define it`);
    }
  }
  const badCutoff = song.events.find(event => event.cutoffScale !== undefined && !(event.cutoffScale > 0));
  if (badCutoff) {
    throw new Error(`cutoffScale must be a positive number (beat ${badCutoff.beat}, channel "${badCutoff.channel}")`);
  }
  for (const field of ['attack', 'release']) {
    const badTime = song.events.find(event => event[field] !== undefined && !isDuration(event[field]));
    if (badTime) {
      throw new Error(`${field} must be a time in seconds (beat ${badTime.beat}, channel "${badTime.channel}")`);
    }
  }
  const badPitch = song.events.find(event => event.pitch !== undefined && !Number.isFinite(event.pitch));
  if (badPitch) {
    throw new Error(`pitch must be a number of semitones (beat ${badPitch.beat}, channel "${badPitch.channel}")`);
  }
  if (song.loopStartBeat !== null && song.loopStartBeat !== undefined && song.loopStartBeat >= song.lengthBeats) {
    throw new Error('loopStartBeat must be before the end of the song');
  }
}
