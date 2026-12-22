/* How loud the music is right now in the bass, the middle and the treble, for scenes to move to. */

const FFT_SIZE = 1024;
const SMOOTHING = 0.6;
const BYTE_MAX = 255;
/** The bands in Hz: the kick and the bass, the acid and the snare, the hats. */
const BANDS = { bass: [30, 160], middle: [300, 2500], treble: [5000, 14000] };

/** @returns {() => {bass:number, middle:number, treble:number}} Reads the levels, 0-1. */
export function createLevelMeter(analyser) {
  analyser.fftSize = FFT_SIZE;
  analyser.smoothingTimeConstant = SMOOTHING;
  const bins = new Uint8Array(analyser.frequencyBinCount);
  const binHz = analyser.context.sampleRate / FFT_SIZE;

  function averageOf([lowest, highest]) {
    const band = bins.subarray(Math.floor(lowest / binHz), Math.ceil(highest / binHz));
    return band.reduce((sum, value) => sum + value, 0) / band.length / BYTE_MAX;
  }

  return () => {
    analyser.getByteFrequencyData(bins);
    return Object.fromEntries(Object.entries(BANDS).map(([name, band]) => [name, averageOf(band)]));
  };
}
