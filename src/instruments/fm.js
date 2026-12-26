/*
 * Two-operator FM synthesis: a modulator oscillator wobbles the carrier's frequency. A decaying
 * modulation index gives the bright attack and mellow tail of electric pianos, bells and FM basses.
 */

import { midiToFrequency } from '../core/theory.js';
import { scheduleAdsr, velocityToGain, disconnectWhenEnded, withNoteTimes } from '../dsp/envelope.js';
import { createBody } from './body.js';

const DEFAULT_FM = {
  carrierRatio: 1,
  modulatorRatio: 1,
  index: 2,
  indexSustain: 0.2,
  indexDecay: 0.6,
  /** A second, high modulator gives the metallic "tine" of an electric piano attack. */
  tine: null,
  amp: { attack: 0.003, decay: 1.2, sustain: 0.3, release: 0.4 },
  /** Cents between two carriers; any value above zero gives a chorused, wider tone. */
  detune: 0,
  velocity: 0.8,
  gain: 0.3,
  body: null
};
const STOP_MARGIN_SECONDS = 0.05;

export function createFm(context, preset) {
  const config = { ...DEFAULT_FM, ...preset, amp: { ...DEFAULT_FM.amp, ...preset.amp } };
  const output = context.createGain();
  output.gain.value = config.gain;
  const body = createBody(context, config.body, output);

  function play(time, note) {
    playVoice(context, body.input, config, time, note);
  }

  return {
    output,
    play,
    dispose() {
      body.dispose();
      output.disconnect();
    }
  };
}

function playVoice(context, destination, config, time, note) {
  const velocity = note.velocity ?? 0.8;
  const end = time + note.duration;
  const frequency = midiToFrequency(note.midi);
  const nodes = [];

  const ampGain = context.createGain();
  ampGain.gain.value = 0;
  ampGain.connect(destination);
  nodes.push(ampGain);
  const releaseEnd = scheduleAdsr(ampGain.gain, {
    start: time,
    end,
    ...withNoteTimes(config.amp, note),
    peak: velocityToGain(velocity, config.velocity)
  });
  const stopTime = releaseEnd + STOP_MARGIN_SECONDS;

  const carriers = config.detune > 0 ? [-config.detune / 2, config.detune / 2] : [0];
  const sources = [];
  for (const detune of carriers) {
    const carrier = context.createOscillator();
    carrier.frequency.value = frequency * config.carrierRatio;
    carrier.detune.value = detune;
    const level = context.createGain();
    level.gain.value = 1 / carriers.length;
    carrier.connect(level).connect(ampGain);
    // Harder notes are brighter: velocity scales the modulation index.
    const brightness = 0.5 + velocity * 0.7;
    addModulator(
      context,
      carrier,
      frequency * config.modulatorRatio,
      config.index * brightness,
      config,
      time,
      end,
      stopTime,
      nodes
    );
    if (config.tine) {
      const tine = config.tine;
      addModulator(
        context,
        carrier,
        frequency * tine.ratio,
        tine.index * brightness,
        { indexSustain: 0, indexDecay: tine.decay },
        time,
        end,
        stopTime,
        nodes
      );
    }
    carrier.start(time);
    carrier.stop(stopTime);
    nodes.push(carrier, level);
    sources.push(carrier);
  }
  disconnectWhenEnded(sources[sources.length - 1], nodes);
}

function addModulator(context, carrier, modulatorFrequency, index, envelope, time, end, stopTime, nodes) {
  const modulator = context.createOscillator();
  modulator.frequency.value = modulatorFrequency;
  const depth = context.createGain();
  // FM depth in Hz is index × modulator frequency.
  const peakDepth = index * modulatorFrequency;
  scheduleAdsr(depth.gain, {
    start: time,
    end,
    attack: 0.001,
    decay: envelope.indexDecay,
    sustain: envelope.indexSustain,
    release: 0.2,
    peak: peakDepth
  });
  modulator.connect(depth).connect(carrier.frequency);
  modulator.start(time);
  modulator.stop(stopTime);
  nodes.push(modulator, depth);
}
