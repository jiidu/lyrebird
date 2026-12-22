/* The share window: tells how to send the round that is playing to somebody else, and helps to do it. */

import { addressWithCode } from './song-code.js';

/** How long the copy button tells that it has copied. */
const COPIED_MILLISECONDS = 1500;
const STEPS = {
  link: ['Copy the link.', 'Send it to a friend in a message.', 'The friend opens it, and the song starts.'],
  code: [
    'Copy the song code.',
    'Send it to a friend in a message.',
    'The friend opens Lyrebird, types the code in the Song code field and presses Enter.'
  ]
};

/** True on a web server; false for a page opened from disk. */
export function isOnline() {
  return location.protocol.startsWith('http');
}

/** On a web server a link does everything; a page opened from disk has no address that others could open. */
function describeShare(code) {
  return isOnline()
    ? { text: addressWithCode(location.href, code), steps: STEPS.link, isLink: true }
    : { text: code, steps: STEPS.code, isLink: false };
}

/**
 * @param {{button:HTMLElement, dialog:HTMLDialogElement, version:string, getCode:() => string}} options getCode
 *   returns the song code of what is playing.
 */
export function setUpSharing({ button, dialog, version, getCode }) {
  const find = id => dialog.querySelector(`#${id}`);
  const field = find('share-text');
  const copyButton = find('share-copy');
  const sendButton = find('share-send');
  let shared = null;

  find('share-version').textContent = version;
  // Phones have a share menu of their own, with the visitor's messaging apps in it.
  sendButton.hidden = !navigator.share;

  button.addEventListener('click', () => {
    shared = describeShare(getCode());
    field.value = shared.text;
    find('share-steps').replaceChildren(
      ...shared.steps.map(step => Object.assign(document.createElement('li'), { textContent: step }))
    );
    dialog.showModal();
  });

  copyButton.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(shared.text);
    } catch {
      // Without permission to use the clipboard, the visitor can still copy the selected text by hand.
      field.select();
      return;
    }
    copyButton.textContent = 'Copied';
    setTimeout(() => {
      copyButton.textContent = 'Copy';
    }, COPIED_MILLISECONDS);
  });

  sendButton.addEventListener('click', async () => {
    const title = 'A song by Lyrebird';
    try {
      await navigator.share(shared.isLink ? { title, url: shared.text } : { title, text: shared.text });
    } catch (error) {
      // Closing the phone's share menu without choosing anything is not an error.
      if (error.name !== 'AbortError') {
        console.error(error);
      }
    }
  });
}
