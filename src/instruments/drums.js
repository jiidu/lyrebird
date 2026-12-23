/*
 * Synthesized drums. Each drum kind is a function that schedules one hit; presets in presets.js choose
 * the kind and its parameters (a techno kick and a house kick are the same kind with different values).
 */

import { midiToFrequency } from '../core/theory.js';
import { schedulePercussive, velocityToGain, disconnectWhenEnded, sweepFrequency } from '../dsp/envelope.js';
import { createNoiseSource, startNoise } from '../dsp/noise.js';
import { createSaturator } from '../dsp/shaper.js';

const STOP_MARGIN_SECONDS = 0.05;
const SEMITONES_PER_OCTAVE = 12;
const HARD_KICK_ATTACK_SECONDS = 0.001;
/** Long enough not to click where the tail is cut. */
const HARD_KICK_FADE_SECONDS = 0.02;
/** Drum parameters that are frequencies: re-pitching a hit multiplies them by the playback rate. */
const FREQUENCY_PARAMS = [
  'startFrequency',
  'endFrequency',
  'tone',
  'clickFrequency',
  'frequency',
  'tune',
  'lowCut',
  'noiseLowCut',
  'sweepTo'
];
/** Drum parameters that are times: re-pitching a hit divides them by the playback rate, as a sampler does. */
const TIME_PARAMS = ['pitchDecay', 'hold', 'decay', 'toneDecay', 'noiseDecay'];
/** The six square-wave frequencies of the Roland TR-808 cymbal circuit, the classic metallic hi-hat. */
const METALLIC_FREQUENCIES = [205.3, 304.4, 369.6, 522.7, 540, 800];

function createVoice(context, destination) {
  const nodes = [];
  const add = node => {
    nodes.push(node);
    return node;
  };
  const sources = [];
  const noiseSources = new Set();
  return {
    nodes,
    add,
    gain(value = 0) {
      const node = add(context.createGain());
      node.gain.value = value;
      return node;
    },
    filter(type, frequency, q = 0.7) {
      const node = add(context.createBiquadFilter());
      node.type = type;
      node.frequency.value = frequency;
      node.Q.value = q;
      return node;
    },
    oscillator(type, frequency) {
      const node = add(context.createOscillator());
      node.type = type;
      node.frequency.value = frequency;
      sources.push(node);
      return node;
    },
    noise(color = 'white') {
      const node = add(createNoiseSource(context, color));
      sources.push(node);
      noiseSources.add(node);
      return node;
    },
    /** Starts every source at time, stops them at stopTime and cleans up after the last one ends. */
    run(time, stopTime) {
      for (const source of sources) {
        if (noiseSources.has(source)) {
          startNoise(source, time);
        } else {
          source.start(time);
        }
        source.stop(stopTime + STOP_MARGIN_SECONDS);
      }
      disconnectWhenEnded(sources[sources.length - 1], nodes);
    },
    destination
  };
}

/** Kick: a sine whose pitch drops fast (the punch), a click for definition, saturation for weight. */
function playKick(context, destination, time, level, params) {
  const voice = createVoice(context, destination);
  const body = voice.oscillator('sine', params.startFrequency);
  body.frequency.setValueAtTime(params.startFrequency, time);
  body.frequency.setTargetAtTime(params.endFrequency, time, params.pitchDecay / 3);
  const bodyGain = voice.gain();
  const end = schedulePercussive(bodyGain.gain, {
    start: time,
    attack: 0.001,
    hold: params.hold,
    decay: params.decay,
    peak: level
  });
  const drive = voice.add(createSaturator(context, params.drive));
  body.connect(bodyGain).connect(drive).connect(destination);

  if (params.click > 0) {
    const click = voice.noise();
    const clickFilter = voice.filter('bandpass', params.clickFrequency ?? 3500, 0.8);
    const clickGain = voice.gain();
    schedulePercussive(clickGain.gain, { start: time, attack: 0.0005, decay: 0.012, peak: level * params.click });
    click.connect(clickFilter).connect(clickGain).connect(destination);
  }
  voice.run(time, end);
}

/**
 * Hardstyle kick: a punch and a long tail that go through two distortions with a boost of the middle between them, so
 * that the second one has harmonics to tear apart. note.midi tunes the tail and note.duration cuts it.
 */
function playHardKick(context, destination, time, level, params, note) {
  const voice = createVoice(context, destination);
  const tailFrequency = midiToFrequency(note.midi);
  const end = time + Math.min(params.longest, note.duration);
  const body = voice.oscillator(params.wave, tailFrequency * params.punch);
  body.frequency.setValueAtTime(tailFrequency * params.punch, time);
  body.frequency.setTargetAtTime(tailFrequency, time, params.pitchDecay / 3);
  const firstDrive = voice.add(createSaturator(context, params.drive));
  const middle = voice.filter('peaking', params.middleFrequency, 1);
  middle.gain.value = params.middleGain;
  const secondDrive = voice.add(createSaturator(context, params.secondDrive));
  const top = voice.filter('lowpass', params.brightness);
  // The envelope comes after the distortion, which would otherwise flatten it.
  const gain = voice.gain();
  const fadeStart = Math.max(time + HARD_KICK_ATTACK_SECONDS, end - HARD_KICK_FADE_SECONDS);
  gain.gain.setValueAtTime(0, time);
  gain.gain.linearRampToValueAtTime(level, time + HARD_KICK_ATTACK_SECONDS);
  gain.gain.linearRampToValueAtTime(level * params.tailLevel, fadeStart);
  gain.gain.linearRampToValueAtTime(0, fadeStart + HARD_KICK_FADE_SECONDS);
  body.connect(firstDrive).connect(middle).connect(secondDrive).connect(top).connect(gain).connect(destination);
  voice.run(time, end);
}

/** Snare: two tuned drum-head tones plus the rattle of the snare wires (filtered noise). */
function playSnare(context, destination, time, level, params) {
  const voice = createVoice(context, destination);
  let end = time;
  for (const [frequency, share] of [
    [params.tone, 1],
    [params.tone * 1.78, 0.5]
  ]) {
    const tone = voice.oscillator('triangle', frequency * 1.3);
    tone.frequency.setTargetAtTime(frequency, time, 0.01);
    const toneGain = voice.gain();
    end = Math.max(
      end,
      schedulePercussive(toneGain.gain, {
        start: time,
        decay: params.toneDecay,
        peak: level * params.toneLevel * share
      })
    );
    tone.connect(toneGain).connect(destination);
  }
  const noise = voice.noise();
  const highpass = voice.filter('highpass', params.noiseLowCut);
  const presence = voice.filter('peaking', 5000, 0.8);
  presence.gain.value = 4;
  const noiseGain = voice.gain();
  end = Math.max(
    end,
    schedulePercussive(noiseGain.gain, { start: time, decay: params.noiseDecay, peak: level * params.noiseLevel })
  );
  noise.connect(highpass).connect(presence).connect(noiseGain).connect(destination);
  voice.run(time, end);
}

/** Clap: several hands a few milliseconds apart (quick bursts), then a short room tail. */
function playClap(context, destination, time, level, params) {
  const voice = createVoice(context, destination);
  const noise = voice.noise();
  const bandpass = voice.filter('bandpass', params.frequency, 1.1);
  const highpass = voice.filter('highpass', 500);
  const gain = voice.gain();
  const burstGap = 0.011;
  gain.gain.setValueAtTime(0, time);
  for (let burst = 0; burst < params.bursts; burst++) {
    const burstTime = time + burst * burstGap;
    gain.gain.setValueAtTime(level, burstTime);
    gain.gain.setTargetAtTime(level * 0.15, burstTime + 0.001, 0.003);
  }
  const tailStart = time + params.bursts * burstGap;
  gain.gain.setValueAtTime(level * 0.8, tailStart);
  gain.gain.setTargetAtTime(0, tailStart, params.decay / 6.9);
  noise.connect(bandpass).connect(highpass).connect(gain).connect(destination);
  voice.run(time, tailStart + params.decay);
}

/** Hi-hats, rides and crashes: six detuned square waves (808 style) and noise through bright filters. */
function playMetal(context, destination, time, level, params) {
  const voice = createVoice(context, destination);
  const mix = voice.gain(1 / METALLIC_FREQUENCIES.length);
  for (const frequency of METALLIC_FREQUENCIES) {
    voice.oscillator('square', frequency * params.tune).connect(mix);
  }
  const bandpass = voice.filter('bandpass', params.frequency, 0.9);
  const highpass = voice.filter('highpass', params.lowCut);
  const gain = voice.gain();
  const end = schedulePercussive(gain.gain, {
    start: time,
    attack: params.attack ?? 0.001,
    decay: params.decay,
    peak: level * params.metalLevel
  });
  mix.connect(bandpass).connect(highpass).connect(gain).connect(destination);

  const noise = voice.noise();
  const noiseFilter = voice.filter('highpass', params.lowCut);
  const noiseGain = voice.gain();
  schedulePercussive(noiseGain.gain, { start: time, decay: params.decay * 0.8, peak: level * params.noiseLevel });
  noise.connect(noiseFilter).connect(noiseGain).connect(destination);
  voice.run(time, end);
}

/** Tom (and other pitched membrane hits): note.midi sets the pitch. */
function playTom(context, destination, time, level, params, note) {
  const voice = createVoice(context, destination);
  const frequency = midiToFrequency(note.midi ?? params.midi);
  const body = voice.oscillator('sine', frequency * params.pitchDrop);
  body.frequency.setTargetAtTime(frequency, time, 0.02);
  const gain = voice.gain();
  const end = schedulePercussive(gain.gain, { start: time, decay: params.decay, peak: level });
  body.connect(gain).connect(destination);
  const noise = voice.noise('pink');
  const noiseFilter = voice.filter('lowpass', frequency * 8);
  const noiseGain = voice.gain();
  schedulePercussive(noiseGain.gain, { start: time, decay: 0.05, peak: level * 0.3 });
  noise.connect(noiseFilter).connect(noiseGain).connect(destination);
  voice.run(time, end);
}

/** Short filtered noise: shakers, rimshots, chiptune drums, percussion ticks. */
function playNoiseHit(context, destination, time, level, params) {
  const voice = createVoice(context, destination);
  const noise = voice.noise(params.color ?? 'white');
  const filter = voice.filter(params.filterType ?? 'bandpass', params.frequency, params.q ?? 1);
  if (params.sweepTo) {
    sweepFrequency(filter.frequency, {
      start: time,
      end: time + params.decay,
      from: params.frequency,
      to: params.sweepTo
    });
  }
  const gain = voice.gain();
  let end = schedulePercussive(gain.gain, {
    start: time,
    attack: params.attack ?? 0.001,
    decay: params.decay,
    peak: level
  });
  noise.connect(filter).connect(gain).connect(destination);
  if (params.tone) {
    const tone = voice.oscillator(params.toneWave ?? 'triangle', params.tone);
    const toneGain = voice.gain();
    end = Math.max(
      end,
      schedulePercussive(toneGain.gain, {
        start: time,
        decay: params.toneDecay ?? 0.03,
        peak: level * (params.toneLevel ?? 0.5)
      })
    );
    tone.connect(toneGain).connect(destination);
  }
  voice.run(time, end);
}

/** Cowbell: the 808's two square waves through a bandpass. */
function playCowbell(context, destination, time, level, params) {
  const voice = createVoice(context, destination);
  const mix = voice.gain(0.5);
  voice.oscillator('square', 540 * params.tune).connect(mix);
  voice.oscillator('square', 800 * params.tune).connect(mix);
  const bandpass = voice.filter('bandpass', 2640 * params.tune, 1.5);
  const gain = voice.gain();
  const end = schedulePercussive(gain.gain, { start: time, decay: params.decay, peak: level });
  mix.connect(bandpass).connect(gain).connect(destination);
  voice.run(time, end);
}

const DRUM_PLAYERS = {
  kick: playKick,
  hardKick: playHardKick,
  snare: playSnare,
  clap: playClap,
  metal: playMetal,
  tom: playTom,
  noise: playNoiseHit,
  cowbell: playCowbell
};

/**
 * The preset as a sampler would play it re-pitched by the given semitones: higher and shorter, or lower
 * and longer. This is how 90s producers tuned a break up or down between sections.
 */
function repitch(preset, semitones) {
  const rate = Math.pow(2, semitones / SEMITONES_PER_OCTAVE);
  const params = { ...preset };
  for (const name of FREQUENCY_PARAMS) {
    if (typeof params[name] === 'number') {
      params[name] *= rate;
    }
  }
  for (const name of TIME_PARAMS) {
    if (typeof params[name] === 'number') {
      params[name] /= rate;
    }
  }
  return params;
}

export function createDrum(context, preset) {
  const player = DRUM_PLAYERS[preset.kind];
  if (!player) {
    throw new Error(`Unknown drum kind: ${preset.kind}`);
  }
  const output = context.createGain();
  output.gain.value = preset.gain ?? 0.8;
  return {
    output,
    play(time, note) {
      const level = velocityToGain(note.velocity ?? 0.8, preset.velocity ?? 0.7);
      const params = note.pitch ? repitch(preset, note.pitch) : preset;
      player(context, output, time, level, params, note);
    },
    dispose() {
      output.disconnect();
    }
  };
}
