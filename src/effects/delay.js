/* Stereo ping-pong delay whose repeats get darker and thinner, like tape echo. */

const MAX_DELAY_SECONDS = 4;
/** Feedback above this would build up instead of dying away. */
const MAX_FEEDBACK = 0.9;

/**
 * @param {AudioContext} context
 * @param {{time?:number, feedback?:number, lowCut?:number, highCut?:number}} options time in seconds.
 */
export function createPingPongDelay(context, { time = 0.375, feedback = 0.35, lowCut = 300, highCut = 5000 } = {}) {
  const input = context.createGain();
  const output = context.createGain();
  const left = context.createDelay(MAX_DELAY_SECONDS);
  const right = context.createDelay(MAX_DELAY_SECONDS);
  const feedbackGain = context.createGain();
  const lowCutFilter = context.createBiquadFilter();
  const highCutFilter = context.createBiquadFilter();
  const merger = context.createChannelMerger(2);
  const monoSum = context.createGain();
  monoSum.channelCount = 1;
  monoSum.channelCountMode = 'explicit';

  lowCutFilter.type = 'highpass';
  lowCutFilter.frequency.value = lowCut;
  highCutFilter.type = 'lowpass';
  highCutFilter.frequency.value = highCut;
  feedbackGain.gain.value = Math.min(MAX_FEEDBACK, feedback);
  left.delayTime.value = time;
  right.delayTime.value = time;

  // input → left → right → (filters, feedback) → left: each repeat jumps to the other side.
  input.connect(monoSum).connect(lowCutFilter).connect(highCutFilter).connect(left);
  left.connect(right);
  right.connect(feedbackGain).connect(left);
  left.connect(merger, 0, 0);
  right.connect(merger, 0, 1);
  merger.connect(output);

  const nodes = [input, output, left, right, feedbackGain, lowCutFilter, highCutFilter, merger, monoSum];

  return {
    input,
    output,
    /** Changes the delay time smoothly, without the pitch jump of an instant change. */
    setTime(seconds, when = context.currentTime) {
      left.delayTime.setTargetAtTime(seconds, when, 0.05);
      right.delayTime.setTargetAtTime(seconds, when, 0.05);
    },
    setFeedback(amount, when = context.currentTime) {
      feedbackGain.gain.setTargetAtTime(Math.min(MAX_FEEDBACK, amount), when, 0.05);
    },
    dispose() {
      nodes.forEach(node => node.disconnect());
    }
  };
}
