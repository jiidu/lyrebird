/* A live spectrum of what the engine puts out: logarithmic bands from sub bass to air, with falling peaks. */

import { prepareCanvas } from './canvas.js';

const HEIGHT = 190;
const AXIS_HEIGHT = 20;
const LOWEST_HZ = 30;
const HIGHEST_HZ = 16000;
const BAR_WIDTH = 7;
const BAR_GAP = 2;
/** How far a peak marker falls per frame, as a share of the height. */
const PEAK_FALL = 0.008;
const AXIS_MARKS = [
  [50, '50'],
  [200, '200'],
  [1000, '1k'],
  [4000, '4k'],
  [12000, '12k Hz']
];
const COLORS = { bar: '#ffc93c', peak: '#ffffff', axis: '#a9adb8', grid: 'rgb(255 255 255 / 10%)' };
/** The level range the bars show, in decibels. */
const MIN_DECIBELS = -85;
const MAX_DECIBELS = -18;

/**
 * @param {HTMLCanvasElement} canvas
 * @param {AnalyserNode} analyser
 * @returns {{update: () => void}}
 */
export function createSpectrumView(canvas, analyser) {
  analyser.fftSize = 4096;
  analyser.smoothingTimeConstant = 0.72;
  analyser.minDecibels = MIN_DECIBELS;
  analyser.maxDecibels = MAX_DECIBELS;
  const bins = new Uint8Array(analyser.frequencyBinCount);
  const binHz = analyser.context.sampleRate / analyser.fftSize;
  let peaks = [];

  function update() {
    analyser.getByteFrequencyData(bins);
    const { context, width, height } = prepareCanvas(canvas, HEIGHT);
    const plotHeight = height - AXIS_HEIGHT;
    drawAxis(context, width, plotHeight);
    const count = Math.floor(width / (BAR_WIDTH + BAR_GAP));
    for (let index = 0; index < count; index++) {
      const level = bandLevel(bins, binHz, index / count, (index + 1) / count);
      peaks[index] = Math.max(level, (peaks[index] ?? 0) - PEAK_FALL);
      const x = (index * width) / count;
      context.fillStyle = COLORS.bar;
      context.fillRect(x, plotHeight * (1 - level), BAR_WIDTH, plotHeight * level);
      if (peaks[index] > 0) {
        context.fillStyle = COLORS.peak;
        context.fillRect(x, plotHeight * (1 - peaks[index]), BAR_WIDTH, 1);
      }
    }
  }

  return { update };
}

function shareToHz(share) {
  return LOWEST_HZ * Math.pow(HIGHEST_HZ / LOWEST_HZ, share);
}

/** The loudest bin between two positions on the frequency axis, 0–1. Low bands are narrower than one bin. */
function bandLevel(bins, binHz, fromShare, toShare) {
  const first = Math.round(shareToHz(fromShare) / binHz);
  const last = Math.max(first, Math.round(shareToHz(toShare) / binHz) - 1);
  let loudest = 0;
  for (let bin = first; bin <= last && bin < bins.length; bin++) {
    loudest = Math.max(loudest, bins[bin]);
  }
  return loudest / 255;
}

function drawAxis(context, width, plotHeight) {
  for (const [hertz, label] of AXIS_MARKS) {
    const x = Math.round((Math.log(hertz / LOWEST_HZ) / Math.log(HIGHEST_HZ / LOWEST_HZ)) * width);
    context.fillStyle = COLORS.grid;
    context.fillRect(x, 0, 1, plotHeight);
    context.fillStyle = COLORS.axis;
    context.textAlign = 'center';
    context.fillText(label, Math.min(x, width - 20), plotHeight + AXIS_HEIGHT / 2 + 2);
  }
}
