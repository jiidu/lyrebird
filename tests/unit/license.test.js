import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const LICENSE_ID = 'GPL-3.0-only';
const ATTRIBUTION = 'Lyrebird by JP Hakoluoto';

const readProjectFile = path => readFile(new URL(`../../${path}`, import.meta.url), 'utf8');

test('the package and its lockfile name the GPLv3, and the notices keep the attribution', async () => {
  const packageInfo = JSON.parse(await readProjectFile('package.json'));
  const lockfile = JSON.parse(await readProjectFile('package-lock.json'));
  assert.equal(packageInfo.license, LICENSE_ID);
  // The other entries of the lockfile are the licences of the development tools.
  assert.equal(lockfile.packages[''].license, LICENSE_ID);
  assert.match(await readProjectFile('LICENSE'), /GNU GENERAL PUBLIC LICENSE\s+Version 3/);
  for (const path of ['NOTICE', 'README.md']) {
    assert.ok((await readProjectFile(path)).includes(ATTRIBUTION), `${path} names the project and its author`);
  }
});
