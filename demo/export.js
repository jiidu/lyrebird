/*
 * The export button: renders the round that is showing into a WAV file and downloads it. WAV because it is lossless,
 * every audio program opens it, and it needs neither an encoder library nor a licence.
 */

import { encodeWav, renderSong } from '../src/index.js';

const LABEL = 'Export WAV';
/** Time for the browser to start the download before the file is let go from memory. */
const RELEASE_MILLISECONDS = 60_000;
/** How long the button tells that the export failed. */
const FAILED_MILLISECONDS = 4000;

/**
 * @param {{button:HTMLButtonElement, getExport:() => {song:object, tempo:number, name:string}}} options getExport
 *   returns what to render when the button is pressed; name becomes the name of the file, without its ending.
 */
export function setUpExport({ button, getExport }) {
  button.textContent = LABEL;
  button.addEventListener('click', async () => {
    const { song, tempo, name } = getExport();
    const showProgress = share => {
      button.textContent = `Exporting ${Math.floor(share * 100)} %`;
    };
    button.disabled = true;
    showProgress(0);
    try {
      const audio = await renderSong(song, { tempo, onProgress: showProgress });
      download(new Blob([encodeWav(audio)], { type: 'audio/wav' }), `${name}.wav`);
      button.textContent = LABEL;
    } catch (error) {
      console.error('The export failed:', error);
      button.textContent = 'Export failed';
      setTimeout(() => {
        button.textContent = LABEL;
      }, FAILED_MILLISECONDS);
    } finally {
      button.disabled = false;
    }
  });
}

function download(blob, fileName) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), RELEASE_MILLISECONDS);
}
