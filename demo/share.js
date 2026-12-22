/* The share window: gives a link to the round that is playing and tells how to send it to somebody else. */

import { addressWithCode } from './song-code.js';

/** Where the demo page is going to be published: a page opened from disk has no address that others could open. */
const PUBLIC_ADDRESS = 'https://jiidu.github.io/lyrebird/';
/** How long the copy button tells that it has copied. */
const COPIED_MILLISECONDS = 1500;

/** True on a web server; false for a page opened from disk. */
export function isOnline() {
  return location.protocol.startsWith('http');
}

/**
 * @param {{button:HTMLElement, dialog:HTMLDialogElement, getCode:() => string}} options getCode returns the song
 *   code of what is playing.
 */
export function setUpSharing({ button, dialog, getCode }) {
  const linkField = dialog.querySelector('#share-link');
  const copyButton = dialog.querySelector('#share-copy');

  button.addEventListener('click', () => {
    linkField.value = addressWithCode(isOnline() ? location.href : PUBLIC_ADDRESS, getCode());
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
