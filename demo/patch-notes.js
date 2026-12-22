/* The patch notes window: shows CHANGELOG.md, so that the notes are written in one place only. */

const HEADING = '## ';
const BULLET = '- ';

/**
 * Reads the changelog's sections: headings, each followed by bullet points that may go on over several lines,
 * or by plain text, which becomes one note.
 * @param {string} markdown
 * @returns {Array<{title:string, notes:string[]}>}
 */
export function parseChangelog(markdown) {
  const sections = [];
  for (const line of markdown.split(/\r?\n/)) {
    const section = sections.at(-1);
    if (line.startsWith(HEADING)) {
      sections.push({ title: line.slice(HEADING.length).trim(), notes: [] });
    } else if (section && line.startsWith(BULLET)) {
      section.notes.push(withoutCodeMarks(line.slice(BULLET.length)));
    } else if (section && line.trim()) {
      const unfinishedNote = section.notes.pop() ?? '';
      section.notes.push(`${unfinishedNote} ${withoutCodeMarks(line)}`.replace(/\s+/g, ' ').trim());
    }
  }
  return sections;
}

function withoutCodeMarks(text) {
  return text.replaceAll('`', '');
}

/**
 * Opens the window from a button. The notes are loaded when they are first asked for.
 * @param {{button:HTMLElement, dialog:HTMLDialogElement, content:HTMLElement, sourceUrl:string}} options
 */
export function setUpPatchNotes({ button, dialog, content, sourceUrl }) {
  let isLoaded = false;
  button.addEventListener('click', async () => {
    dialog.showModal();
    if (isLoaded) {
      return;
    }
    try {
      const sections = parseChangelog(await loadText(sourceUrl));
      content.replaceChildren(...sections.map(createSection));
      isLoaded = true;
    } catch (error) {
      content.textContent = 'The patch notes could not be loaded.';
      console.error(error);
    }
  });
}

async function loadText(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Loading ${url} failed with status ${response.status}`);
  }
  return response.text();
}

function createSection({ title, notes }) {
  const section = document.createElement('section');
  const heading = document.createElement('h3');
  heading.textContent = title;
  const list = document.createElement('ul');
  for (const note of notes) {
    const item = document.createElement('li');
    item.textContent = note;
    list.append(item);
  }
  section.append(heading, list);
  return section;
}
