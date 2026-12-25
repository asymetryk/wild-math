// A minimal static file server for the browser checks, used only inside the throwaway test
// pod on k3s (deploy/k3s/try.sh) so a branch can be tested without touching the shared
// preview. Never run this on a workstation.
//
//   node serve.mjs <folder> <port>

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';

const root = resolve(process.argv[2] ?? 'site');
const port = Number(process.argv[3] ?? 8080);
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon',
};

// Send the same headers as the live site (site/_headers), so the suites run under its policy.
const siteHeaders = {};
for (const line of (await readFile(join(root, '_headers'), 'utf8').catch(() => '')).split('\n')) {
  const match = /^\s+([A-Za-z-]+):\s*(.+)$/.exec(line);
  if (match) siteHeaders[match[1].toLowerCase()] = match[2].trim();
}

createServer(async (request, response) => {
  try {
    let path = decodeURIComponent(new URL(request.url, 'http://x').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(root, path));
    if (!file.startsWith(root)) throw new Error('outside root');
    const body = await readFile(file);
    response.writeHead(200, { ...siteHeaders, 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    response.end(body);
  } catch {
    response.writeHead(404, { 'content-type': 'text/plain' });
    response.end('Not found');
  }
}).listen(port, '127.0.0.1');
