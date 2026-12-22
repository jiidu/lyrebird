/* Copies the version of package.json into src/version.js. npm runs this on every `npm version`. */

import { readFile, writeFile } from 'node:fs/promises';

const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
await writeFile(
  new URL('../src/version.js', import.meta.url),
  `/* Written by tools/sync-version.js: change the version with \`npm run bump\`. */\n\nexport const VERSION = '${version}';\n`
);
