/*
 * What Lyrebird costs on this computer. The browser computes audio on a thread of its own, so the frame
 * rate alone would not show it: the audio load is measured by rendering an excerpt as fast as possible.
 */

import { renderSong } from '../src/index.js';

const UPDATE_MILLISECONDS = 500;
const BENCHMARK_SECONDS = 3;
const NOT_AVAILABLE = 'n/a';

/** Where the section with the most notes in its first two bars starts: the heaviest moment to compute. */
function busiestSectionBeat(song) {
  const starts = song.markers.map(marker => marker.beat);
  const density = start =>
    song.events.filter(event => event.beat >= start && event.beat < start + song.beatsPerBar * 2).length;
  return starts.reduce((busiest, start) => (density(start) > density(busiest) ? start : busiest), 0);
}

/**
 * @param {{fps:HTMLElement, audioLoad:HTMLElement, mainThread:HTMLElement, dropouts:HTMLElement}} elements
 * @param {Lyrebird} sound
 * @returns {{countFrame: (now:number) => void, startSong: () => void, measureAudioLoad: (song:object) => Promise<void>}}
 */
export function createPerformanceView(elements, sound) {
  // Chromium counts the moments the audio thread was late; other browsers may not have this.
  const playbackStats = sound.context.playbackStats ?? null;
  let frames = 0;
  let periodStart = performance.now();
  let schedulingAtStart = 0;
  let dropoutsAtStart = 0;

  function showPeriod(now) {
    const elapsed = now - periodStart;
    const scheduling = sound.music.schedulingMilliseconds;
    elements.fps.textContent = String(Math.round((frames * 1000) / elapsed));
    elements.mainThread.textContent = `${(((scheduling - schedulingAtStart) / elapsed) * 100).toFixed(1)} %`;
    elements.dropouts.textContent = playbackStats
      ? String(playbackStats.underrunEvents - dropoutsAtStart)
      : NOT_AVAILABLE;
    frames = 0;
    periodStart = now;
    schedulingAtStart = scheduling;
  }

  return {
    countFrame(now) {
      frames++;
      if (now - periodStart >= UPDATE_MILLISECONDS) {
        showPeriod(now);
      }
    },

    /** Counts dropouts from here on. */
    startSong() {
      dropoutsAtStart = playbackStats?.underrunEvents ?? 0;
    },

    /** Renders the start of the song's fullest section and shows the time it took against its length. */
    async measureAudioLoad(song) {
      const startBeat = busiestSectionBeat(song);
      // A first, short render warms up the browser's code and caches, which would otherwise count as load.
      await renderSong(song, { startBeat, seconds: 0.5 });
      const start = performance.now();
      await renderSong(song, { startBeat, seconds: BENCHMARK_SECONDS });
      const seconds = (performance.now() - start) / 1000;
      elements.audioLoad.textContent = `${Math.round((seconds / BENCHMARK_SECONDS) * 100)} % of one core`;
    }
  };
}
