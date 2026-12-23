/*
 * The Good song and Not for me buttons and the window of rated songs. The ratings stay in this browser; they leave it
 * only when the visitor opens the ready-made GitHub issue and sends it. The page cannot send it by itself: that would
 * take a GitHub password inside the page, where anyone could read it.
 */

/** From the time when songs could only be liked: those ratings have no verdict and count as good. */
const STORAGE_KEY = 'lyrebird-likes';
const NEW_ISSUE_URL = 'https://github.com/jiidu/lyrebird/issues/new';
/** GitHub refuses very long addresses, so one report has at most this many songs. */
const LARGEST_REPORT = 50;
const VERDICTS = { good: 'These songs sound good:', bad: 'These songs do not sound good:' };

/** @returns {Array<{code:string, version:string, name:string, traits:object, verdict:string, isReported:boolean}>} */
function readRatings() {
  try {
    const ratings = JSON.parse(localStorage.getItem(STORAGE_KEY));
    const valid = Array.isArray(ratings) ? ratings.filter(rating => rating?.code && rating.traits) : [];
    return valid.map(rating => ({ verdict: 'good', isReported: false, ...rating }));
  } catch {
    // Storage can be forbidden or hold something broken: the page works without it, only without a memory.
    return [];
  }
}

function writeRatings(ratings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ratings));
  } catch {
    // The ratings last until the page is closed.
  }
}

/** The address of a GitHub issue that is ready to send. */
export function reportAddress(ratings) {
  const lines = Object.entries(VERDICTS).flatMap(([verdict, heading]) => {
    const songs = ratings.filter(rating => rating.verdict === verdict);
    return songs.length === 0
      ? []
      : [heading, '', ...songs.map(({ code, version }) => `- \`${code}\` (version ${version})`), ''];
  });
  const url = new URL(NEW_ISSUE_URL);
  url.searchParams.set('title', 'My song ratings');
  url.searchParams.set('body', [...lines, 'What makes them good or bad: '].join('\n'));
  return url.href;
}

/**
 * @param {{buttons:{good:HTMLElement, bad:HTMLElement}, listButton:HTMLElement, reportLink:HTMLAnchorElement,
 *   dialog:HTMLDialogElement, version:string, getSong:() => {code:string, name:string, traits:object},
 *   playCode:(code:string) => void}} options getSong describes the round that is showing; name is that of its algorithm.
 */
export function setUpRatings({ buttons, listButton, reportLink, dialog, version, getSong, playCode }) {
  let ratings = readRatings();

  const isOf = (rating, code) => rating.code === code && rating.version === version;
  const unreported = () => ratings.filter(({ isReported }) => !isReported);
  /** The latest ones that have not been sent, or else all of them: the page cannot know if the issue was really sent. */
  const reportable = () => (unreported().length > 0 ? unreported() : ratings).slice(-LARGEST_REPORT);

  function save(changed) {
    ratings = changed;
    writeRatings(ratings);
    update();
  }

  function update() {
    const current = ratings.find(rating => isOf(rating, getSong().code));
    for (const [verdict, button] of Object.entries(buttons)) {
      button.setAttribute('aria-pressed', String(current?.verdict === verdict));
    }
    listButton.textContent = `Your ratings (${ratings.length})`;
    listButton.hidden = ratings.length === 0;
    const report = reportable();
    reportLink.textContent = `${unreported().length > 0 ? 'Send my ratings' : 'Send them again'} (${report.length})`;
    dialog.querySelector('#report-section').hidden = report.length === 0;
    reportLink.href = reportAddress(report);
  }

  /** Pressing the same button again takes the rating back. */
  function rate(verdict) {
    const { code, name, traits } = getSong();
    const previous = ratings.find(rating => isOf(rating, code));
    const others = ratings.filter(rating => rating !== previous);
    const isTakenBack = previous?.verdict === verdict;
    save(isTakenBack ? others : [...others, { code, version, name, traits, verdict, isReported: false }]);
  }

  function markReported() {
    const reported = new Set(reportable());
    // The browser follows the link first, with the address it has now.
    setTimeout(() => {
      save(ratings.map(rating => (reported.has(rating) ? { ...rating, isReported: true } : rating)));
    }, 0);
  }

  function openList() {
    for (const verdict of Object.keys(VERDICTS)) {
      const songs = ratings.filter(rating => rating.verdict === verdict).toReversed();
      dialog.querySelector(`#${verdict}-songs`).replaceChildren(...songs.map(createItem));
      dialog.querySelector(`#${verdict}-section`).hidden = songs.length === 0;
    }
    dialog.showModal();
  }

  function createItem({ code, version: ratedVersion }) {
    const button = document.createElement('button');
    button.className = 'chip';
    button.textContent = code;
    button.addEventListener('click', () => {
      dialog.close();
      playCode(code);
    });
    const item = document.createElement('li');
    item.append(button);
    if (ratedVersion !== version) {
      item.append(` rated in version ${ratedVersion}, may sound different now`);
    }
    return item;
  }

  for (const [verdict, button] of Object.entries(buttons)) {
    button.addEventListener('click', () => rate(verdict));
  }
  listButton.addEventListener('click', openList);
  reportLink.addEventListener('click', markReported);

  return {
    /** Call when another round is showing. */
    update,
    /** The traits of the songs rated in one algorithm: { good, bad }. */
    tasteFor(name) {
      const traitsWith = verdict =>
        ratings.filter(rating => rating.name === name && rating.verdict === verdict).map(({ traits }) => traits);
      return { good: traitsWith('good'), bad: traitsWith('bad') };
    }
  };
}
