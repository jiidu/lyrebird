/* The share window: gives a link to the round that is playing and tells how to send it to somebody else. */

import { addressWithSong } from './song-code.js';

/** The published demo page: a page opened from disk or from one's own computer has no address that others could open. */
const PUBLIC_ADDRESS = 'https://jiidu.github.io/lyrebird/';
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];
/** How long the copy button tells that it has copied. */
const COPIED_MILLISECONDS = 1500;

/** True on a web server; false for a page opened from disk. */
export function isOnline() {
  return location.protocol.startsWith('http');
}

function shareableAddress() {
  return isOnline() && !LOCAL_HOSTS.includes(location.hostname) ? location.href : PUBLIC_ADDRESS;
}

/**
 * @param {{button:HTMLElement, dialog:HTMLDialogElement,
 *   getSong:() => {code:string, genre:string, tempo:number, round:number, version:string}}} options getSong describes
 *   what is playing.
 */
export function setUpSharing({ button, dialog, getSong }) {
  const linkField = dialog.querySelector('#share-link');
  const summary = dialog.querySelector('#share-summary');
  const copyButton = dialog.querySelector('#share-copy');

  button.addEventListener('click', () => {
    const song = getSong();
    summary.textContent = `${song.genre} · ${song.tempo} bpm · round ${song.round} · ${song.code}`;
    linkField.value = addressWithSong(shareableAddress(), song);
    dialog.showModal();
  });

  copyButton.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(linkField.value);
    } catch {
      // Without permission to use the clipboard, the visitor can still copy the selected link by hand.
      linkField.select();
      return;
    }
    copyButton.textContent = 'Copied';
    setTimeout(() => {
      copyButton.textContent = 'Copy';
    }, COPIED_MILLISECONDS);
  });
}
