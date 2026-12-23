/*
 * The Good song button and the window of liked songs. The likes stay in this browser; they leave it only if the
 * visitor opens the ready-made GitHub issue and sends it.
 */

const STORAGE_KEY = 'lyrebird-likes';
const NEW_ISSUE_URL = 'https://github.com/jiidu/lyrebird/issues/new';
/** GitHub refuses very long addresses, so a report has only the latest likes. */
const LARGEST_REPORT = 50;

/** @returns {Array<{code:string, version:string, name:string, traits:object}>} */
function readLikes() {
  try {
    const likes = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(likes) ? likes.filter(like => like?.code && like.traits) : [];
  } catch {
    // Storage can be forbidden or hold something broken: the page works without it, only without a memory.
    return [];
  }
}

function writeLikes(likes) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(likes));
  } catch {
    // The likes last until the page is closed.
  }
}

/** The address of a GitHub issue that is ready to send. */
export function reportAddress(likes) {
  const lines = likes.slice(-LARGEST_REPORT).map(({ code, version }) => `- \`${code}\` (version ${version})`);
  const url = new URL(NEW_ISSUE_URL);
  url.searchParams.set('title', 'Songs I like');
  url.searchParams.set('body', ['These songs sound good:', '', ...lines, '', 'What I like in them: '].join('\n'));
  return url.href;
}

/**
 * @param {{likeButton:HTMLElement, listButton:HTMLElement, dialog:HTMLDialogElement, version:string,
 *   getSong:() => {code:string, name:string, traits:object}, playCode:(code:string) => void}} options getSong
 *   describes the round that is showing; name is that of its algorithm.
 */
export function setUpLikes({ likeButton, listButton, dialog, version, getSong, playCode }) {
  let likes = readLikes();
  const list = dialog.querySelector('#liked-songs');
  const report = dialog.querySelector('#report-likes');

  const isLiked = code => likes.some(like => like.code === code && like.version === version);

  function update() {
    const liked = isLiked(getSong().code);
    likeButton.setAttribute('aria-pressed', String(liked));
    listButton.textContent = `Liked (${likes.length})`;
    listButton.hidden = likes.length === 0;
  }

  function toggle() {
    const { code, name, traits } = getSong();
    likes = isLiked(code)
      ? likes.filter(like => like.code !== code || like.version !== version)
      : [...likes, { code, version, name, traits }];
    writeLikes(likes);
    update();
  }

  function openList() {
    list.replaceChildren(...likes.toReversed().map(createItem));
    report.href = reportAddress(likes);
    dialog.showModal();
  }

  function createItem({ code, version: likedVersion }) {
    const button = document.createElement('button');
    button.className = 'chip';
    button.textContent = code;
    button.addEventListener('click', () => {
      dialog.close();
      playCode(code);
    });
    const item = document.createElement('li');
    item.append(button);
    if (likedVersion !== version) {
      item.append(` liked in version ${likedVersion}, may sound different now`);
    }
    return item;
  }

  likeButton.addEventListener('click', toggle);
  listButton.addEventListener('click', openList);

  return {
    /** Call when another round is showing. */
    update,
    /** The traits of the songs liked in one algorithm. */
    traitsFor: name => likes.filter(like => like.name === name).map(like => like.traits)
  };
}
