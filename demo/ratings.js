/*
 * The Good song and Not for me buttons and the window of rated songs. The ratings stay in this browser; they leave it
 * only when the visitor opens the ready-made GitHub issue and sends it. The page cannot send it by itself: that would
 * take a GitHub password inside the page, where anyone could read it.
 */

/** From the time when songs could only be liked: those ratings have no verdict and count as good. */
const STORAGE_KEY = 'lyrebird-likes';
const NEW_ISSUE_URL = 'https://github.com/jiidu/lyrebird/issues/new';
/** GitHub refuses addresses of about 8000 characters, so a report has only as many songs as fit into this. */
const LONGEST_ADDRESS = 7000;
/** How long the writer of a comment has to pause before it is stored: storing at every key made the music stutter. */
const STORING_DELAY_MS = 500;
/** What the comment field asks about a song with each verdict. */
const QUESTIONS = { good: 'What did you like in', bad: 'What did you not like in' };
/** The title and the headings of a report. tools/rating-reports.js reads them again. */
export const REPORT_TITLE = 'My song ratings';
export const VERDICTS = { good: 'These songs sound good:', bad: 'These songs do not sound good:' };

/** @returns {Array<{code:string, version:string, name:string, traits:object, verdict:string, comment:string, isReported:boolean}>} */
function readRatings() {
  try {
    const ratings = JSON.parse(localStorage.getItem(STORAGE_KEY));
    const valid = Array.isArray(ratings) ? ratings.filter(rating => rating?.code && rating.traits) : [];
    return valid.map(rating => ({ verdict: 'good', comment: '', isReported: false, ...rating }));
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

function reportLine({ code, version, comment }) {
  const song = `- \`${code}\` (version ${version})`;
  return comment ? `${song}: ${comment}` : song;
}

/** The latest of the ratings that fit into one report. */
export function latestThatFit(ratings) {
  let first = 0;
  while (first < ratings.length - 1 && reportAddress(ratings.slice(first)).length > LONGEST_ADDRESS) {
    first++;
  }
  return ratings.slice(first);
}

/** The address of a GitHub issue that is ready to send. */
export function reportAddress(ratings) {
  const lines = Object.entries(VERDICTS).flatMap(([verdict, heading]) => {
    const songs = ratings.filter(rating => rating.verdict === verdict);
    return songs.length === 0 ? [] : [heading, '', ...songs.map(reportLine), ''];
  });
  const url = new URL(NEW_ISSUE_URL);
  url.searchParams.set('title', REPORT_TITLE);
  url.searchParams.set('body', [...lines, 'What makes them good or bad: '].join('\n'));
  return url.href;
}

/**
 * @param {{buttons:{good:HTMLElement, bad:HTMLElement}, commentForm:HTMLFormElement, commentStatus:HTMLElement, listButton:HTMLElement, reportLink:HTMLAnchorElement,
 *   dialog:HTMLDialogElement, version:string, getSong:() => {code:string, name:string, traits:object},
 *   playCode:(code:string) => void}} options getSong describes the round that is showing; name is that of its algorithm.
 */
export function setUpRatings({
  buttons,
  commentForm,
  commentStatus,
  listButton,
  reportLink,
  dialog,
  version,
  getSong,
  playCode
}) {
  let ratings = readRatings();
  const commentField = commentForm.querySelector('input');
  /** The code of the song that the comment field is about. */
  let commentedCode = null;
  /** The song that was showing when a comment was confirmed: the confirmation goes away with it. */
  let confirmedDuring = null;
  /** The timer that will store a comment that is being written, or null. */
  let pendingStore = null;

  const isOf = (rating, code) => rating.code === code && rating.version === version;
  const unreported = () => ratings.filter(({ isReported }) => !isReported);
  /** The latest ones that have not been sent, or else all of them: the page cannot know if the issue was really sent. */
  const reportable = () => latestThatFit(unreported().length > 0 ? unreported() : ratings);

  function store() {
    clearTimeout(pendingStore);
    pendingStore = null;
    writeRatings(ratings);
  }

  /** Nothing is lost if the page is closed in the middle of a comment. */
  function storePending() {
    if (pendingStore !== null) {
      store();
    }
  }

  function save(changed) {
    ratings = changed;
    store();
    update();
  }

  function update() {
    const current = ratings.find(rating => isOf(rating, getSong().code));
    for (const [verdict, button] of Object.entries(buttons)) {
      button.setAttribute('aria-pressed', String(current?.verdict === verdict));
    }
    showComment(current);
    const unsent = unreported().length;
    listButton.textContent = `Your ratings (${ratings.length})${unsent > 0 ? ` · ${unsent} not sent` : ''}`;
    listButton.classList.toggle('has-unsent', unsent > 0);
    listButton.hidden = ratings.length === 0;
    if (dialog.open) {
      updateReport();
    }
  }

  /** Slow with many ratings, so only for the window that shows it. */
  function updateReport() {
    const report = reportable();
    reportLink.textContent = `${unreported().length > 0 ? 'Send my ratings' : 'Send them again'} (${report.length})`;
    dialog.querySelector('#report-section').hidden = report.length === 0;
    reportLink.href = reportAddress(report);
  }

  /** The music may go on to the next round while a comment is being written: the field stays with its song until then. */
  function showComment(rating) {
    if (confirmedDuring !== getSong().code) {
      commentStatus.textContent = '';
    }
    if (document.activeElement === commentField) {
      return;
    }
    commentForm.hidden = !rating;
    if (rating) {
      commentedCode = rating.code;
      commentForm.querySelector('label').textContent = `${QUESTIONS[rating.verdict]} ${rating.code}?`;
      commentField.value = rating.comment;
    }
  }

  /** Tells that the comment is safe, and that it has not been sent to anyone yet. */
  function confirmComment() {
    const hasComment = commentField.value.trim() !== '';
    const code = commentedCode;
    commentField.blur();
    confirmedDuring = getSong().code;
    commentStatus.textContent = hasComment
      ? `✓ Comment on ${code} saved. To send it to the developer, open Your ratings.`
      : '';
  }

  /** Called at every key, so it must be quick. A changed comment makes the rating worth sending again. */
  function saveComment() {
    commentStatus.textContent = '';
    const comment = commentField.value.trim();
    ratings = ratings.map(rating =>
      isOf(rating, commentedCode) && rating.comment !== comment ? { ...rating, comment, isReported: false } : rating
    );
    clearTimeout(pendingStore);
    pendingStore = setTimeout(store, STORING_DELAY_MS);
  }

  /** Pressing the same button again takes the rating back. */
  function rate(verdict) {
    commentStatus.textContent = '';
    const { code, name, traits } = getSong();
    const previous = ratings.find(rating => isOf(rating, code));
    const others = ratings.filter(rating => rating !== previous);
    const isTakenBack = previous?.verdict === verdict;
    const comment = previous?.comment ?? '';
    save(isTakenBack ? others : [...others, { code, version, name, traits, verdict, comment, isReported: false }]);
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
    updateReport();
    dialog.showModal();
  }

  function createItem({ code, version: ratedVersion, comment }) {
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
    if (comment) {
      const quote = document.createElement('p');
      quote.className = 'comment';
      quote.textContent = comment;
      item.append(quote);
    }
    return item;
  }

  for (const [verdict, button] of Object.entries(buttons)) {
    button.addEventListener('click', () => rate(verdict));
  }
  commentField.addEventListener('input', saveComment);
  commentField.addEventListener('blur', () => {
    storePending();
    update();
  });
  window.addEventListener('pagehide', storePending);
  commentForm.addEventListener('submit', event => {
    event.preventDefault();
    confirmComment();
  });
  // Pressing the button must not take the focus from the field: the form could move on to another song before the click.
  commentForm.querySelector('button').addEventListener('mousedown', event => event.preventDefault());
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
