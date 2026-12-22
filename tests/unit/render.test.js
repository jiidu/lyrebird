import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderPartials, renderPluck } from '../../src/dsp/render.js';
import { generateImpulseResponse } from '../../src/dsp/impulse.js';

const SAMPLE_RATE = 44100;

/**
 * Estimates the pitch of a signal by autocorrelation over a window. A parabola through the best lag and
 * its neighbours finds the peak between samples; whole-sample lags alone are ~17 cents apart at 440 Hz.
 */
function estimateFrequency(data, sampleRate, start, length, minHz = 50, maxHz = 2000) {
  const window = data.subarray(start, start + length);
  const correlate = lag => {
    let score = 0;
    for (let index = 0; index + lag < window.length; index++) {
      score += window[index] * window[index + lag];
    }
    return score;
  };
  let bestLag = 0;
  let bestScore = -Infinity;
  for (let lag = Math.floor(sampleRate / maxHz); lag <= Math.ceil(sampleRate / minHz); lag++) {
    const score = correlate(lag);
    if (score > bestScore) {
      bestScore = score;
      bestLag = lag;
    }
  }
  const before = correlate(bestLag - 1);
  const after = correlate(bestLag + 1);
  const offset = (0.5 * (before - after)) / (before - 2 * bestScore + after);
  return sampleRate / (bestLag + offset);
}

test('plucked strings sound at the requested pitch after playback-rate correction', () => {
  for (const frequency of [110, 220, 440]) {
    const { data, playbackRate } = renderPluck({
      sampleRate: SAMPLE_RATE,
      frequency,
      duration: 0.5,
      decay: 2,
      brightness: 0.5
    });
    const rendered = estimateFrequency(data, SAMPLE_RATE, 2000, 8000);
    const heard = rendered * playbackRate;
    const centsOff = 1200 * Math.log2(heard / frequency);
    assert.ok(Math.abs(centsOff) < 15, `${frequency} Hz is ${centsOff.toFixed(1)} cents off`);
  }
});

test('rendered partials decay and never produce invalid samples', () => {
  const data = renderPartials({
    sampleRate: SAMPLE_RATE,
    frequency: 220,
    duration: 1,
    partials: [
      { ratio: 1, amplitude: 1, decay: 0.5 },
      { ratio: 2.01, amplitude: 0.5, decay: 0.3, detuneCents: 0.4 },
      { ratio: 200, amplitude: 1, decay: 1 }
    ],
    noise: { amplitude: 0.1, decay: 0.02, cutoff: 3000 }
  });
  assert.ok(data.every(Number.isFinite));
  const energy = (start, end) => data.subarray(start, end).reduce((sum, sample) => sum + sample * sample, 0);
  assert.ok(energy(0, 4410) > 20 * energy(SAMPLE_RATE - 4410, SAMPLE_RATE), 'the note dies away');
  assert.equal(data[data.length - 1], 0, 'the buffer ends silent so it cannot click');
});

test('reverb impulse responses are stereo, decorrelated and decaying', () => {
  const [left, right] = generateImpulseResponse(SAMPLE_RATE, { rt60: 1 });
  assert.equal(left.length, right.length);
  let correlation = 0;
  let leftEnergy = 0;
  for (let index = 4000; index < 20000; index++) {
    correlation += left[index] * right[index];
    leftEnergy += left[index] * left[index];
  }
  assert.ok(Math.abs(correlation / leftEnergy) < 0.3, 'left and right differ, which makes the reverb wide');
  const early = left.subarray(4410, 8820).reduce((sum, sample) => sum + Math.abs(sample), 0);
  const late = left.subarray(left.length - 4410).reduce((sum, sample) => sum + Math.abs(sample), 0);
  assert.ok(early > 50 * late);
});
