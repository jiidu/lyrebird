/*
 * A mixer channel strip:
 * input → inserts → highpass → EQ (low shelf, mid peak, high shelf) → lowpass → sidechain duck
 *       → intensity gain → fader → pan → bus, with post-fader sends to the reverb and delay buses.
 */

import { createInsert } from '../effects/inserts.js';
import { dbToGain, clampFrequency } from '../core/units.js';

const OPEN_LOWPASS_HZ = 20000;
const OPEN_HIGHPASS_HZ = 10;
/** Time constant for parameter changes that should be quick but click-free. */
const SMOOTHING_SECONDS = 0.02;

export const DEFAULT_CHANNEL = {
  volume: 0,
  pan: 0,
  reverb: 0,
  longReverb: 0,
  delay: 0,
  highpass: OPEN_HIGHPASS_HZ,
  lowpass: OPEN_LOWPASS_HZ,
  eq: { low: 0, mid: 0, midFrequency: 1000, high: 0 },
  inserts: [],
  sidechain: 0,
  minIntensity: 0
};

/** Inserts that do not say how much of them is mixed in are half wet, as in effects/inserts.js. */
const DEFAULT_INSERT_MIX = 0.5;

/** A channel's own value of an automatable parameter: where it starts and returns to. */
export function channelSetting(config, param) {
  const settings = { ...DEFAULT_CHANNEL, ...config };
  if (param in settings) {
    return settings[param];
  }
  // The automatable 'cutoff' is the channel's lowpass; any other name is one of its inserts.
  if (param === 'cutoff') {
    return settings.lowpass;
  }
  const insert = settings.inserts.find(({ type }) => type === param);
  return insert ? (insert.mix ?? DEFAULT_INSERT_MIX) : 0;
}

function createFilter(context, type, frequency, gain = 0, q = 0.7) {
  const filter = context.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency;
  filter.gain.value = gain;
  filter.Q.value = q;
  return filter;
}

/**
 * @param {AudioContext} context
 * @param {object} config See DEFAULT_CHANNEL. volume in dB, reverb/longReverb/delay send levels 0–1, sidechain duck depth 0–1.
 * @param {{destination:AudioNode, reverbInput?:AudioNode, longReverbInput?:AudioNode, delayInput?:AudioNode, secondsPerBeat?:number}} buses
 *   secondsPerBeat sets the tempo of inserts whose LFO is given in beats.
 */
export function createChannel(context, config, buses) {
  const settings = { ...DEFAULT_CHANNEL, ...config, eq: { ...DEFAULT_CHANNEL.eq, ...config.eq } };
  const input = context.createGain();
  const inserts = settings.inserts.map(insertConfig => createInsert(context, insertConfig, buses.secondsPerBeat));
  const highpass = createFilter(context, 'highpass', settings.highpass);
  const lowShelf = createFilter(context, 'lowshelf', 200, settings.eq.low);
  const midPeak = createFilter(context, 'peaking', settings.eq.midFrequency, settings.eq.mid, 0.9);
  const highShelf = createFilter(context, 'highshelf', 6000, settings.eq.high);
  const lowpass = createFilter(context, 'lowpass', settings.lowpass);
  const duck = context.createGain();
  const intensity = context.createGain();
  const fader = context.createGain();
  fader.gain.value = dbToGain(settings.volume);
  const panner = context.createStereoPanner();
  panner.pan.value = settings.pan;
  const reverbSend = context.createGain();
  reverbSend.gain.value = settings.reverb;
  const longReverbSend = context.createGain();
  longReverbSend.gain.value = settings.longReverb;
  const delaySend = context.createGain();
  delaySend.gain.value = settings.delay;

  let chainEnd = input;
  for (const insert of inserts) {
    chainEnd.connect(insert.input);
    chainEnd = insert.output;
  }
  chainEnd.connect(highpass).connect(lowShelf).connect(midPeak).connect(highShelf).connect(lowpass);
  lowpass.connect(duck).connect(intensity).connect(fader).connect(panner).connect(buses.destination);
  if (buses.reverbInput) {
    panner.connect(reverbSend).connect(buses.reverbInput);
  }
  if (buses.longReverbInput) {
    panner.connect(longReverbSend).connect(buses.longReverbInput);
  }
  if (buses.delayInput) {
    panner.connect(delaySend).connect(buses.delayInput);
  }

  const automatable = {
    cutoff: { param: lowpass.frequency, kind: 'frequency', last: settings.lowpass },
    highpass: { param: highpass.frequency, kind: 'frequency', last: settings.highpass },
    volume: { param: fader.gain, kind: 'decibels', last: settings.volume },
    pan: { param: panner.pan, kind: 'linear', last: settings.pan },
    reverb: { param: reverbSend.gain, kind: 'linear', last: settings.reverb },
    longReverb: { param: longReverbSend.gain, kind: 'linear', last: settings.longReverb },
    delay: { param: delaySend.gain, kind: 'linear', last: settings.delay }
  };

  // An insert's dry/wet balance is automated under the insert's own name: automate('phaser', ...).
  inserts.forEach((insert, index) => {
    const { type } = settings.inserts[index];
    if (insert.mix) {
      const { wet, dry } = insert.mix;
      automatable[type] = { param: wet, inverseParam: dry, kind: 'linear', last: wet.value };
    }
  });

  function toParamValue(kind, value) {
    if (kind === 'frequency') {
      return clampFrequency(value, context.sampleRate);
    }
    if (kind === 'decibels') {
      return dbToGain(value);
    }
    return value;
  }

  return {
    input,
    settings,

    /**
     * Moves a parameter to value, reaching it rampSeconds after time. Frequencies ramp exponentially,
     * which sounds like an even filter sweep. Params: cutoff, highpass, volume (dB), pan, reverb, longReverb, delay,
     * and the type of an insert (flanger, phaser...) for its dry/wet mix, 0–1.
     * Calls must come in time order: each ramp starts from the value the previous call left behind.
     */
    automate(name, time, value, rampSeconds = 0) {
      const target = automatable[name];
      if (!target) {
        throw new Error(`Cannot automate ${name}. Automatable: ${Object.keys(automatable).join(', ')}`);
      }
      const startValue = toParamValue(target.kind, target.last);
      const endValue = toParamValue(target.kind, value);
      target.last = value;
      // Even an "instant" change takes SMOOTHING_SECONDS, because a jump in gain or cutoff clicks.
      const duration = Math.max(SMOOTHING_SECONDS, rampSeconds);
      target.param.setValueAtTime(startValue, time);
      if (target.kind === 'linear') {
        target.param.linearRampToValueAtTime(endValue, time + duration);
        target.inverseParam?.setValueAtTime(1 - startValue, time);
        target.inverseParam?.linearRampToValueAtTime(1 - endValue, time + duration);
      } else {
        // An exponential ramp cannot touch zero, so silence is approximated by -80 dB.
        target.param.exponentialRampToValueAtTime(Math.max(0.0001, endValue), time + duration);
      }
    },

    /** Starts the tempo-synced LFOs on a beat. */
    syncTo(time) {
      inserts.forEach(insert => insert.syncTo?.(time));
    },

    /** Keeps the tempo-synced LFOs in step when the tempo changes. */
    setTempo(secondsPerBeat, time) {
      inserts.forEach(insert => insert.setTempo?.(secondsPerBeat, time));
    },

    /** Sidechain ducking: dips the channel when a sidechain source, such as the kick, hits, the pumping sound of dance music. */
    duck(time, releaseSeconds) {
      if (settings.sidechain <= 0) {
        return;
      }
      const ducked = 1 - settings.sidechain;
      // Two chained setTargetAtTime calls always continue from the current value, so overlapping ducks stay smooth.
      duck.gain.setTargetAtTime(ducked, time, 0.003);
      duck.gain.setTargetAtTime(1, time + 0.02, releaseSeconds / 4);
    },

    /** Fades the channel in or out as the game's music intensity crosses its minIntensity. */
    setIntensity(level, time, rampSeconds) {
      const target = level >= settings.minIntensity ? 1 : 0;
      intensity.gain.setTargetAtTime(target, time, Math.max(SMOOTHING_SECONDS, rampSeconds / 4));
    },

    dispose() {
      inserts.forEach(insert => insert.dispose());
      const nodes = [
        input,
        highpass,
        lowShelf,
        midPeak,
        highShelf,
        lowpass,
        duck,
        intensity,
        fader,
        panner,
        reverbSend,
        longReverbSend,
        delaySend
      ];
      nodes.forEach(node => node.disconnect());
    }
  };
}
