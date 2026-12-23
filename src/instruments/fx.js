/*
 * Transition effects for arrangements: risers before a drop, downlifters after it, impacts on the
 * downbeat and reversed cymbals. The note's duration sets how long the sweep takes.
 */

import { midiToFrequency } from '../core/theory.js';
import { disconnectWhenEnded, sweepFrequency, schedulePercussive, TIME_CONSTANTS_TO_SILENCE } from '../dsp/envelope.js';
import { createNoiseSource, startNoise } from '../dsp/noise.js';

const STOP_MARGIN_SECONDS = 0.1;

/**
 * Noise sweeping up through a resonant bandpass, getting louder: tension before a drop. params.pulse chops it into
 * pulses, as [first, last] per second.
 */
function playRiser(context, destination, time, note, params) {
  const duration = note.duration;
  const end = time + duration;
  const noise = createNoiseSource(context, 'white');
  const filter = context.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = params.q;
  sweepFrequency(filter.frequency, { start: time, end, from: params.from, to: params.to });
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(note.velocity ?? 0.8, end);
  gain.gain.setTargetAtTime(0, end, 0.02);
  const pulse = params.pulse ? createPulse(context, time, end, params.pulse) : null;
  noise
    .connect(filter)
    .connect(gain)
    .connect(pulse?.gate ?? destination);
  pulse?.gate.connect(destination);
  startNoise(noise, time);
  noise.stop(end + STOP_MARGIN_SECONDS);
  disconnectWhenEnded(noise, [noise, filter, gain, ...(pulse?.nodes ?? [])]);
}

/** A gain that a square wave opens and closes, at a rate that changes from one to another. */
function createPulse(context, time, end, [from, to]) {
  const gate = context.createGain();
  gate.gain.value = 0.5;
  const oscillator = context.createOscillator();
  oscillator.type = 'square';
  sweepFrequency(oscillator.frequency, { start: time, end, from, to });
  // The square swings between -1 and 1, so half of it around a half goes from closed to open.
  const depth = context.createGain();
  depth.gain.value = 0.5;
  oscillator.connect(depth).connect(gate.gain);
  oscillator.start(time);
  oscillator.stop(end + STOP_MARGIN_SECONDS);
  return { gate, nodes: [gate, oscillator, depth] };
}

/** The reverse: noise falling in pitch and fading, releasing the tension after a drop. */
function playDownlifter(context, destination, time, note, params) {
  const end = time + note.duration;
  const noise = createNoiseSource(context, 'white');
  const filter = context.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = params.q;
  sweepFrequency(filter.frequency, { start: time, end, from: params.to, to: params.from });
  const gain = context.createGain();
  gain.gain.setValueAtTime(note.velocity ?? 0.8, time);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);
  noise.connect(filter).connect(gain).connect(destination);
  startNoise(noise, time);
  noise.stop(end + STOP_MARGIN_SECONDS);
  disconnectWhenEnded(noise, [noise, filter, gain]);
}

/** A deep boom with a burst of dark noise: marks the first beat of a big section. */
function playImpact(context, destination, time, note, params) {
  const level = note.velocity ?? 0.8;
  const boom = context.createOscillator();
  boom.frequency.setValueAtTime(params.startFrequency, time);
  boom.frequency.setTargetAtTime(params.endFrequency, time, 0.15);
  const boomGain = context.createGain();
  const end = schedulePercussive(boomGain.gain, { start: time, decay: params.decay, peak: level });
  boom.connect(boomGain).connect(destination);
  const noise = createNoiseSource(context, 'pink');
  const lowpass = context.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 1200;
  const noiseGain = context.createGain();
  schedulePercussive(noiseGain.gain, { start: time, decay: params.decay * 0.6, peak: level * 0.5 });
  noise.connect(lowpass).connect(noiseGain).connect(destination);
  boom.start(time);
  startNoise(noise, time);
  boom.stop(end + STOP_MARGIN_SECONDS);
  noise.stop(end + STOP_MARGIN_SECONDS);
  disconnectWhenEnded(noise, [boom, boomGain, noise, lowpass, noiseGain]);
}

/** A cymbal played backwards: swells up and stops dead on the next downbeat. */
function playReverseCymbal(context, destination, time, note) {
  const end = time + note.duration;
  const noise = createNoiseSource(context, 'white');
  const highpass = context.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.value = 5000;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(note.velocity ?? 0.8, end - 0.01);
  gain.gain.linearRampToValueAtTime(0, end);
  noise.connect(highpass).connect(gain).connect(destination);
  startNoise(noise, time);
  noise.stop(end + STOP_MARGIN_SECONDS);
  disconnectWhenEnded(noise, [noise, highpass, gain]);
}

/** A pitched sine swell (a "tension" tone) that follows note.midi; it rises an octave over the note. */
function playPitchRiser(context, destination, time, note) {
  const end = time + note.duration;
  const frequency = midiToFrequency(note.midi ?? 48);
  const oscillator = context.createOscillator();
  oscillator.type = 'sawtooth';
  sweepFrequency(oscillator.frequency, { start: time, end, from: frequency, to: frequency * 2 });
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  sweepFrequency(filter.frequency, { start: time, end, from: 400, to: 6000 });
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime((note.velocity ?? 0.8) * 0.5, end);
  gain.gain.setTargetAtTime(0, end, 0.05 / TIME_CONSTANTS_TO_SILENCE);
  oscillator.connect(filter).connect(gain).connect(destination);
  oscillator.start(time);
  oscillator.stop(end + STOP_MARGIN_SECONDS);
  disconnectWhenEnded(oscillator, [oscillator, filter, gain]);
}

const FX_PLAYERS = {
  riser: playRiser,
  downlifter: playDownlifter,
  impact: playImpact,
  reverseCymbal: playReverseCymbal,
  pitchRiser: playPitchRiser
};

export function createFx(context, preset) {
  const player = FX_PLAYERS[preset.effect];
  if (!player) {
    throw new Error(`Unknown fx: ${preset.effect}`);
  }
  const output = context.createGain();
  output.gain.value = preset.gain ?? 0.5;
  return {
    output,
    play(time, note) {
      player(context, output, time, note, preset);
    },
    dispose() {
      output.disconnect();
    }
  };
}
