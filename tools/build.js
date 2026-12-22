/*
 * Builds the distributable files:
 *   dist/lyrebird.js         ES module:      import { Lyrebird } from './lyrebird.js'
 *   dist/lyrebird.global.js  classic script: <script src="lyrebird.global.js"></script> → window.Lyrebird
 *   dist/lyrebird-demo.html  the demo page as one self-contained file: open it straight from disk
 * Nothing is minified, so the files stay readable.
 */

import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';

const packageInfo = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const banner = `/* Lyrebird ${packageInfo.version} by JP Hakoluoto – sound engine for browser games. License: GPL-3.0, see NOTICE. */`;
const shared = { bundle: true, target: 'es2020', banner: { js: banner }, logLevel: 'info' };

await build({ ...shared, entryPoints: ['src/index.js'], format: 'esm', outfile: 'dist/lyrebird.js' });
await build({
  ...shared,
  entryPoints: ['src/index.js'],
  format: 'iife',
  globalName: 'Lyrebird',
  outfile: 'dist/lyrebird.global.js'
});
await buildDemoPage();

/**
 * Browsers refuse ES modules on file:// pages, so the demo is bundled into one classic script and
 * inlined with its stylesheet, logo and changelog. The page then works from disk, from any static host or as an attachment.
 */
async function buildDemoPage() {
  const STYLESHEET_TAG = '<link rel="stylesheet" href="demo.css" />';
  const SCRIPT_TAG = '<script type="module" src="demo.js"></script>';
  const html = await readFile('demo/index.html', 'utf8');
  const LOGO_SOURCE = 'src="logo.svg"';
  const CHANGELOG_SOURCE = 'href="../CHANGELOG.md"';
  for (const tag of [STYLESHEET_TAG, SCRIPT_TAG, LOGO_SOURCE, CHANGELOG_SOURCE]) {
    if (!html.includes(tag)) {
      throw new Error(`demo/index.html no longer contains ${tag}; update tools/build.js`);
    }
  }
  const css = await readFile('demo/demo.css', 'utf8');
  const logo = await readFile('demo/logo.svg', 'base64');
  const changelog = await readFile('CHANGELOG.md', 'base64');
  const bundle = await build({ ...shared, entryPoints: ['demo/demo.js'], format: 'iife', write: false });
  // A literal "</script" inside the code would end the inline script element early.
  const script = bundle.outputFiles[0].text.replaceAll('</script', '<\\/script');
  const page = html
    .replace(LOGO_SOURCE, () => `src="data:image/svg+xml;base64,${logo}"`)
    .replace(CHANGELOG_SOURCE, () => `href="data:text/markdown;base64,${changelog}"`)
    .replace(STYLESHEET_TAG, () => `<style>\n${css}</style>`)
    .replace(SCRIPT_TAG, () => `<script>\n${script}</script>`);
  await writeFile('dist/lyrebird-demo.html', page);
  console.log('  dist/lyrebird-demo.html (self-contained demo page)');
}
