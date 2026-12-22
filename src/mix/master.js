/*
 * The master bus: music and sound effect buses → glue compressor → gentle "air" EQ → limiter →
 * soft clipper → safety clip → master volume → speakers. The glue compressor holds the mix together,
 * the limiter keeps it loud without overloading, and the clipper rounds off any peak the limiter lets
 * through.
 */

import { createSaturator } from '../dsp/shaper.js';
import { clamp } from '../core/units.js';

/** Peak level the clipper lets through: just under full scale, so encoded files never clip. */
const OUTPUT_CEILING = 0.96;
/** A gentle tanh clipper: transparent at normal levels, rounding only the loudest peaks. */
const CLIPPER_DRIVE = 1.2;
const VOLUME_SMOOTHING_SECONDS = 0.05;
/** An identity curve: a WaveShaper clamps everything outside ±1 to the curve's ends. */
const IDENTITY_CURVE = new Float32Array([-1, 1]);

/**
 * The soft clipper is oversampled to avoid aliasing, and its resampling filter can ring slightly past the
 * curve on sharp transients (a noisy snare measured 1.007). This plain, non-oversampled clamp after it
 * cannot overshoot, so the output never exceeds the ceiling.
 */
function createSafetyClip(context) {
  const shaper = context.createWaveShaper();
  shaper.curve = IDENTITY_CURVE;
  shaper.oversample = 'none';
  return shaper;
}

function createCompressor(context, { threshold, knee, ratio, attack, release }) {
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = threshold;
  compressor.knee.value = knee;
  compressor.ratio.value = ratio;
  compressor.attack.value = attack;
  compressor.release.value = release;
  return compressor;
}

function createShelf(context, type, frequency, gain) {
  const filter = context.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency;
  filter.gain.value = gain;
  return filter;
}

export function createMaster(context, { masterVolume = 0.9, musicVolume = 0.8, sfxVolume = 1 } = {}) {
  const music = context.createGain();
  const sfx = context.createGain();
  const sum = context.createGain();
  const glue = createCompressor(context, { threshold: -14, knee: 8, ratio: 2, attack: 0.02, release: 0.25 });
  const lowEnd = createShelf(context, 'lowshelf', 90, 1);
  const air = createShelf(context, 'highshelf', 10000, 1.5);
  const limiter = createCompressor(context, { threshold: -4, knee: 0, ratio: 20, attack: 0.002, release: 0.1 });
  const clipper = createSaturator(context, CLIPPER_DRIVE);
  const safetyClip = createSafetyClip(context);
  const ceiling = context.createGain();
  ceiling.gain.value = OUTPUT_CEILING;
  const volume = context.createGain();

  const buses = { master: volume, music, sfx };
  music.gain.value = musicVolume;
  sfx.gain.value = sfxVolume;
  volume.gain.value = masterVolume;

  music.connect(sum);
  sfx.connect(sum);
  sum.connect(glue).connect(lowEnd).connect(air).connect(limiter).connect(clipper);
  clipper.connect(safetyClip).connect(ceiling).connect(volume).connect(context.destination);

  return {
    music,
    sfx,
    /** The last node before the speakers: what the listener hears. */
    output: volume,
    /** Sets the volume (0–1) of 'master', 'music' or 'sfx'. */
    setVolume(bus, value) {
      const node = buses[bus];
      if (!node) {
        throw new Error(`Unknown bus: ${bus}. Buses: ${Object.keys(buses).join(', ')}`);
      }
      node.gain.setTargetAtTime(clamp(value, 0, 1), context.currentTime, VOLUME_SMOOTHING_SECONDS);
    },
    getVolume(bus) {
      return buses[bus]?.gain.value;
    }
  };
}
