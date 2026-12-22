import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseChangelog } from '../../demo/patch-notes.js';

test('the changelog is read into sections, with bullets over several lines and plain text', () => {
  const markdown = '# Changelog\n\n## 0.2.0\n\n- Adds `one`\n  thing.\n- Another.\n\n## 0.1.0\n\nFirst\nversion.\n';
  assert.deepEqual(parseChangelog(markdown), [
    { title: '0.2.0', notes: ['Adds one thing.', 'Another.'] },
    { title: '0.1.0', notes: ['First version.'] }
  ]);
});

test('every section of the real changelog has something to show', async () => {
  const sections = parseChangelog(await readFile(new URL('../../CHANGELOG.md', import.meta.url), 'utf8'));
  assert.equal(sections[0].title, 'Coming next');
  assert.ok(sections.every(({ notes }) => notes.length > 0));
});
