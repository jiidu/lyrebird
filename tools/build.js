/*
 * Builds the distributable files:
 *   dist/lyrebird.js         ES module:      import { Lyrebird } from './lyrebird.js'
 *   dist/lyrebird.global.js  classic script: <script src="lyrebird.global.js"></script> → window.Lyrebird
 *   dist/site/               the website with the demo tracks, self-contained for static hosting
 * Nothing is minified, so the files stay readable.
 */

import { build } from 'esbuild';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';

const packageInfo = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const banner = `/* Lyrebird ${packageInfo.version} – sound engine for browser games. License: MIT. */`;
const shared = {
  entryPoints: ['src/index.js'],
  bundle: true,
  target: 'es2020',
  banner: { js: banner },
  logLevel: 'info'
};

await build({ ...shared, format: 'esm', outfile: 'dist/lyrebird.js' });
await build({ ...shared, format: 'iife', globalName: 'Lyrebird', outfile: 'dist/lyrebird.global.js' });
await buildSite();

/** The demo imports the engine from src/ during development; the site version uses the bundle next to it. */
async function buildSite() {
  const SOURCE_IMPORT = "from '../src/index.js'";
  const BUNDLE_IMPORT = "from './lyrebird.js'";
  await mkdir('dist/site', { recursive: true });
  const demoScript = await readFile('demo/demo.js', 'utf8');
  if (!demoScript.includes(SOURCE_IMPORT)) {
    throw new Error(`demo/demo.js no longer contains ${SOURCE_IMPORT}; update tools/build.js`);
  }
  await writeFile('dist/site/demo.js', demoScript.replace(SOURCE_IMPORT, BUNDLE_IMPORT));
  for (const file of ['index.html', 'demo.css', 'tracks.js']) {
    await copyFile(`demo/${file}`, `dist/site/${file}`);
  }
  await copyFile('dist/lyrebird.js', 'dist/site/lyrebird.js');
  console.log('  dist/site/ (website)');
}
