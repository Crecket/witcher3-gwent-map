// Tiny static server for local testing: node tools/serve.mjs [port], then http://localhost:8000
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const port = Number(process.argv[2] || process.env.PORT || 8000);
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8',
};

createServer(async (req, res) => {
  let path;
  try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { path = null; }
  if (path === '/index.html') { res.writeHead(307, { Location: '/' }); res.end(); return; }  // same as Cloudflare
  if (path === '/') path = '/index.html';
  else if (path && !extname(path)) path += '.html';  // guide pages have no .html in their address, as on Cloudflare
  const file = path && normalize(join(root, path));
  const type = file && types[extname(file).toLowerCase()];
  if (type && (file.startsWith(root + sep)) && (req.method === 'GET' || req.method === 'HEAD')) {
    try {
      if ((await stat(file)).isFile()) {
        const body = await readFile(file);
        res.writeHead(200, { 'Content-Type': type, 'Content-Length': body.length, 'Cache-Control': 'no-cache' });
        res.end(req.method === 'HEAD' ? undefined : body);
        console.log(200, req.url);
        return;
      }
    } catch {}
  }
  res.writeHead(404, { 'Content-Type': types['.html'] });
  res.end(await readFile(join(root, '404.html')));  // same as Cloudflare
  console.log(404, req.url);
}).listen(port, '127.0.0.1', () => console.log(`Serving ${root} at http://localhost:${port}/`));
