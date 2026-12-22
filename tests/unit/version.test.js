import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { VERSION } from '../../src/index.js';

test('the engine reports the version of the package, and the changelog describes it', async () => {
  const { version } = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
  assert.equal(VERSION, version);
  const changelog = await readFile(new URL('../../CHANGELOG.md', import.meta.url), 'utf8');
  assert.ok(changelog.includes(`## ${version}`), `CHANGELOG.md has no section for ${version}`);
});
