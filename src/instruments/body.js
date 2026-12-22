/*
 * An instrument's "body": processing shared by all its voices, between the voices and the instrument
 * output. Doing it once per instrument instead of per note keeps it cheap.
 *   drive: saturation amount (warmth on bass, grit on leads)
 *   filters: serial filters, e.g. the wooden resonances of a violin body
 *   formants: parallel bandpass filters, e.g. the vowel of a choir
 */

import { createSaturator } from '../dsp/shaper.js';

function createBiquad(context, { type = 'peaking', frequency, q = 1, gain = 0 }) {
  const filter = context.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency;
  filter.Q.value = q;
  filter.gain.value = gain;
  return filter;
}

/** Each stage takes the node before it and returns the node after it. */
function addDrive(context, drive, previous, nodes) {
  const saturator = createSaturator(context, drive);
  previous.connect(saturator);
  nodes.push(saturator);
  return saturator;
}

function addFilters(context, filters, previous, nodes) {
  let current = previous;
  for (const definition of filters) {
    const filter = createBiquad(context, definition);
    current.connect(filter);
    nodes.push(filter);
    current = filter;
  }
  return current;
}

function addFormants(context, formants, previous, nodes) {
  const sum = context.createGain();
  for (const formant of formants) {
    const filter = createBiquad(context, { type: 'bandpass', ...formant });
    const level = context.createGain();
    level.gain.value = formant.level ?? 1;
    previous.connect(filter).connect(level).connect(sum);
    nodes.push(filter, level);
  }
  nodes.push(sum);
  return sum;
}

export function createBody(context, body, output) {
  const input = context.createGain();
  const nodes = [input];
  let current = input;
  if (body?.drive) {
    current = addDrive(context, body.drive, current, nodes);
  }
  if (body?.filters) {
    current = addFilters(context, body.filters, current, nodes);
  }
  if (body?.formants) {
    current = addFormants(context, body.formants, current, nodes);
  }
  current.connect(output);
  return {
    input,
    dispose() {
      nodes.forEach(node => node.disconnect());
    }
  };
}
