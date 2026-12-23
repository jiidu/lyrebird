/* A tiny static file server for the demo and the browser tests (ES modules do not load from file://). */

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const DEMO_PATH = '/demo/index.html';
const DEFAULT_PORT = 8317;
const PORT = Number(process.env.PORT ?? DEFAULT_PORT);
const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav'
};

const server = createServer(async (request, response) => {
  const { pathname, search } = new URL(request.url, 'http://localhost');
  // The page finds its styles and scripts next to itself, so the browser has to know where the page is.
  if (pathname === '/') {
    response.writeHead(302, { Location: DEMO_PATH + search }).end();
    return;
  }
  const relativePath = normalize(decodeURIComponent(pathname));
  const filePath = join(ROOT, relativePath);
  // Refuse paths that climb out of the project folder.
  if (!filePath.startsWith(ROOT)) {
    response.writeHead(403).end('Forbidden');
    return;
  }
  try {
    const content = await readFile(filePath);
    response.writeHead(200, { 'Content-Type': CONTENT_TYPES[extname(filePath)] ?? 'application/octet-stream' });
    response.end(content);
  } catch (error) {
    const status = error.code === 'ENOENT' || error.code === 'EISDIR' ? 404 : 500;
    response.writeHead(status).end(status === 404 ? 'Not found' : 'Server error');
  }
});

server.listen(PORT, () => {
  console.log(`Lyrebird demo: http://localhost:${PORT}/`);
});
