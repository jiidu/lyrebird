/*
 * Game sound effects, synthesized on the fly. Each effect is a list of layers; a layer is a short
 * synthesized sound described by data (see DEFAULT_LAYER), so new effects need no new code.
 * Every play varies pitch slightly, so repeated sounds (footsteps, coins) do not become grating.
 */

import { clampFrequency, clamp } from '../core/units.js';
import { applyWave } from '../dsp/waves.js';
import { createNoiseSource, startNoise } from '../dsp/noise.js';
import { createSaturator } from '../dsp/shaper.js';
import { disconnectWhenEnded, TIME_CONSTANTS_TO_SILENCE } from '../dsp/envelope.js';

/**
 * wave: oscillator wave ('sine', 'square', 'sawtooth', 'triangle', 'pulse25', 'pulse12') or 'noise'.
 * frequency → frequencyEnd over the layer's duration (exponential sweep). steps: semitone offsets
 * played one after another every stepTime seconds (arpeggios). filter: optional, with its own sweep.
 * at: start offset in seconds. drive: saturation. volume: 0–1.
 * highpass: optional, in Hz: takes away the rumble below it, after the drive.
 */
const DEFAULT_LAYER = {
  wave: 'square',
  frequency: 440,
  frequencyEnd: null,
  duration: 0.15,
  attack: 0.002,
  release: 0.08,
  volume: 0.5,
  steps: null,
  stepTime: 0.06,
  vibrato: null,
  filter: null,
  highpass: null,
  drive: 0,
  at: 0,
  noiseColor: 'white'
};

export const SFX_PRESETS = {
  coin: [
    { wave: 'square', frequency: 988, duration: 0.07, volume: 0.3, release: 0.02 },
    { wave: 'square', frequency: 1319, duration: 0.25, at: 0.07, volume: 0.3, release: 0.2 }
  ],
  pickup: [
    {
      wave: 'triangle',
      frequency: 660,
      steps: [0, 4, 7, 12],
      stepTime: 0.045,
      duration: 0.22,
      volume: 0.5,
      release: 0.1
    }
  ],
  jump: [
    {
      wave: 'square',
      frequency: 180,
      frequencyEnd: 720,
      duration: 0.18,
      volume: 0.28,
      filter: { type: 'lowpass', frequency: 3000 }
    }
  ],
  laser: [
    {
      wave: 'sawtooth',
      frequency: 1800,
      frequencyEnd: 180,
      duration: 0.2,
      volume: 0.25,
      filter: { type: 'lowpass', frequency: 5000, frequencyEnd: 800 }
    },
    { wave: 'square', frequency: 2400, frequencyEnd: 300, duration: 0.12, volume: 0.12 }
  ],
  shoot: [
    {
      wave: 'noise',
      duration: 0.16,
      volume: 0.5,
      filter: { type: 'lowpass', frequency: 6000, frequencyEnd: 600 },
      release: 0.1
    },
    { wave: 'square', frequency: 300, frequencyEnd: 60, duration: 0.12, volume: 0.3, drive: 3 }
  ],
  explosion: [
    {
      wave: 'noise',
      duration: 1.2,
      volume: 0.8,
      attack: 0.003,
      release: 1,
      noiseColor: 'pink',
      filter: { type: 'lowpass', frequency: 3500, frequencyEnd: 120, q: 1.2 },
      drive: 2,
      // Pink noise drifts slowly up and down: nobody hears it, but it pushes the whole sound off its centre.
      highpass: 30
    },
    { wave: 'sine', frequency: 110, frequencyEnd: 32, duration: 0.8, volume: 0.9, release: 0.6, drive: 2.5 }
  ],
  hit: [
    {
      wave: 'noise',
      duration: 0.08,
      volume: 0.6,
      filter: { type: 'bandpass', frequency: 1800, q: 0.8 },
      release: 0.05
    },
    { wave: 'sine', frequency: 160, frequencyEnd: 60, duration: 0.12, volume: 0.8, drive: 2 }
  ],
  hurt: [
    {
      wave: 'sawtooth',
      frequency: 440,
      frequencyEnd: 140,
      duration: 0.25,
      volume: 0.3,
      vibrato: { rate: 30, depth: 60 },
      filter: { type: 'lowpass', frequency: 2500 }
    }
  ],
  powerUp: [
    {
      wave: 'square',
      frequency: 330,
      steps: [0, 4, 7, 12, 16, 19, 24],
      stepTime: 0.055,
      duration: 0.42,
      volume: 0.22,
      vibrato: { rate: 12, depth: 20 }
    },
    {
      wave: 'triangle',
      frequency: 165,
      steps: [0, 4, 7, 12, 16, 19, 24],
      stepTime: 0.055,
      duration: 0.42,
      volume: 0.35
    }
  ],
  powerDown: [
    { wave: 'square', frequency: 660, steps: [0, -3, -7, -12, -15, -19], stepTime: 0.07, duration: 0.45, volume: 0.22 }
  ],
  levelUp: [
    { wave: 'square', frequency: 523, steps: [0, 4, 7], stepTime: 0.1, duration: 0.3, volume: 0.2 },
    {
      wave: 'square',
      frequency: 1047,
      duration: 0.6,
      at: 0.32,
      volume: 0.22,
      vibrato: { rate: 6, depth: 15 },
      release: 0.4
    },
    { wave: 'triangle', frequency: 262, steps: [0, 4, 7, 12], stepTime: 0.1, duration: 0.9, volume: 0.35, release: 0.4 }
  ],
  magic: [
    {
      wave: 'sine',
      frequency: 1047,
      steps: [0, 7, 12, 16, 19, 24, 28],
      stepTime: 0.04,
      duration: 0.5,
      volume: 0.25,
      release: 0.5
    },
    {
      wave: 'noise',
      duration: 0.6,
      volume: 0.08,
      filter: { type: 'highpass', frequency: 6000 },
      attack: 0.15,
      release: 0.4
    }
  ],
  select: [{ wave: 'triangle', frequency: 880, frequencyEnd: 1320, duration: 0.06, volume: 0.35, release: 0.04 }],
  click: [{ wave: 'sine', frequency: 1500, frequencyEnd: 900, duration: 0.025, volume: 0.35, release: 0.02 }],
  hover: [{ wave: 'sine', frequency: 1200, duration: 0.03, volume: 0.15, release: 0.03 }],
  confirm: [
    { wave: 'triangle', frequency: 660, duration: 0.07, volume: 0.35 },
    { wave: 'triangle', frequency: 990, duration: 0.16, at: 0.07, volume: 0.35, release: 0.12 }
  ],
  cancel: [
    { wave: 'triangle', frequency: 660, duration: 0.07, volume: 0.35 },
    { wave: 'triangle', frequency: 440, duration: 0.16, at: 0.07, volume: 0.35, release: 0.12 }
  ],
  error: [
    {
      wave: 'square',
      frequency: 150,
      duration: 0.25,
      volume: 0.25,
      steps: [0, 0],
      stepTime: 0.12,
      filter: { type: 'lowpass', frequency: 1200 }
    }
  ],
  footstep: [
    {
      wave: 'noise',
      duration: 0.06,
      volume: 0.5,
      noiseColor: 'pink',
      filter: { type: 'lowpass', frequency: 900, frequencyEnd: 300 },
      release: 0.05
    },
    { wave: 'sine', frequency: 90, frequencyEnd: 50, duration: 0.05, volume: 0.4 }
  ],
  whoosh: [
    {
      wave: 'noise',
      duration: 0.4,
      attack: 0.15,
      release: 0.2,
      volume: 0.5,
      filter: { type: 'bandpass', frequency: 400, frequencyEnd: 2500, q: 2 }
    }
  ],
  death: [
    {
      wave: 'square',
      frequency: 494,
      steps: [0, -1, -2, -3, -5, -7, -9, -12],
      stepTime: 0.11,
      duration: 0.95,
      volume: 0.22,
      vibrato: { rate: 8, depth: 25 }
    }
  ],
  door: [
    {
      wave: 'noise',
      duration: 0.5,
      volume: 0.25,
      noiseColor: 'pink',
      filter: { type: 'bandpass', frequency: 700, frequencyEnd: 400, q: 3 },
      attack: 0.05
    },
    { wave: 'sine', frequency: 70, frequencyEnd: 45, duration: 0.25, at: 0.42, volume: 0.7 }
  ]
};

/** Default random pitch variation per play, as a fraction (0.04 = ±4 %, about ±0.7 semitones). */
const DEFAULT_VARIATION = 0.04;
const STOP_MARGIN_SECONDS = 0.05;

/**
 * Plays one effect.
 * @param {BaseAudioContext} context
 * @param {AudioNode} destination
 * @param {Array<object>} layers
 * @param {{time?:number, volume?:number, pitch?:number, pan?:number, variation?:number}} options pitch in semitones.
 */
export function playSfxLayers(
  context,
  destination,
  layers,
  { time = context.currentTime, volume = 1, pitch = 0, pan = 0, variation = DEFAULT_VARIATION } = {}
) {
  const pitchFactor = Math.pow(2, pitch / 12) * (1 + (Math.random() * 2 - 1) * variation);
  const panner = context.createStereoPanner();
  panner.pan.value = clamp(pan, -1, 1);
  panner.connect(destination);
  let lastSource = null;
  let lastEnd = 0;
  for (const layerConfig of layers) {
    const layer = { ...DEFAULT_LAYER, ...layerConfig };
    const { source, end } = playLayer(context, panner, layer, time + layer.at, volume, pitchFactor);
    if (end >= lastEnd) {
      lastEnd = end;
      lastSource = source;
    }
  }
  if (lastSource) {
    const previousHandler = lastSource.onended;
    lastSource.onended = event => {
      previousHandler?.(event);
      panner.disconnect();
    };
  }
}

function playLayer(context, destination, layer, start, volume, pitchFactor) {
  const end = start + layer.duration;
  const nodes = [];
  const source =
    layer.wave === 'noise'
      ? createNoiseSource(context, layer.noiseColor)
      : createOscillator(context, layer, start, end, pitchFactor, nodes);
  let current = source;
  nodes.push(source);
  if (layer.filter) {
    const filter = createLayerFilter(context, layer.filter, start, end, pitchFactor);
    current.connect(filter);
    current = filter;
    nodes.push(filter);
  }
  if (layer.drive > 0) {
    const saturator = createSaturator(context, layer.drive);
    current.connect(saturator);
    current = saturator;
    nodes.push(saturator);
  }
  if (layer.highpass) {
    const highpass = context.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = layer.highpass;
    current.connect(highpass);
    current = highpass;
    nodes.push(highpass);
  }
  const gain = context.createGain();
  const peak = layer.volume * volume;
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(peak, start + layer.attack);
  gain.gain.setValueAtTime(peak, Math.max(start + layer.attack, end - layer.release));
  gain.gain.setTargetAtTime(
    0,
    Math.max(start + layer.attack, end - layer.release),
    layer.release / TIME_CONSTANTS_TO_SILENCE
  );
  current.connect(gain).connect(destination);
  nodes.push(gain);
  if (layer.wave === 'noise') {
    startNoise(source, start);
  } else {
    source.start(start);
  }
  const stopTime = end + STOP_MARGIN_SECONDS;
  source.stop(stopTime);
  disconnectWhenEnded(source, nodes);
  return { source, end: stopTime };
}

function createOscillator(context, layer, start, end, pitchFactor, nodes) {
  const oscillator = context.createOscillator();
  applyWave(oscillator, layer.wave);
  const base = clampFrequency(layer.frequency * pitchFactor, context.sampleRate);
  oscillator.frequency.setValueAtTime(base, start);
  if (layer.steps) {
    layer.steps.forEach((semitones, index) => {
      oscillator.frequency.setValueAtTime(
        clampFrequency(base * Math.pow(2, semitones / 12), context.sampleRate),
        start + index * layer.stepTime
      );
    });
  } else if (layer.frequencyEnd) {
    oscillator.frequency.exponentialRampToValueAtTime(
      clampFrequency(layer.frequencyEnd * pitchFactor, context.sampleRate),
      end
    );
  }
  if (layer.vibrato) {
    const lfo = context.createOscillator();
    lfo.frequency.value = layer.vibrato.rate;
    const depth = context.createGain();
    depth.gain.value = layer.vibrato.depth;
    lfo.connect(depth).connect(oscillator.detune);
    lfo.start(start);
    lfo.stop(end + STOP_MARGIN_SECONDS);
    nodes.push(lfo, depth);
  }
  return oscillator;
}

function createLayerFilter(context, settings, start, end, pitchFactor) {
  const filter = context.createBiquadFilter();
  filter.type = settings.type ?? 'lowpass';
  filter.Q.value = settings.q ?? 0.7;
  const from = clampFrequency(settings.frequency * pitchFactor, context.sampleRate);
  filter.frequency.setValueAtTime(from, start);
  if (settings.frequencyEnd) {
    filter.frequency.exponentialRampToValueAtTime(
      clampFrequency(settings.frequencyEnd * pitchFactor, context.sampleRate),
      end
    );
  }
  return filter;
}
