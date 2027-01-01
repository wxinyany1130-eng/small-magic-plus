// Serves dist/ (or the folder named first) on a port: `node tools/serve.mjs [folder] [port]`. No caching, so a
// rebuilt page is the page you get.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = resolve(fileURLToPath(import.meta.url), '..', '..');
const root = resolve(here, process.argv[2] ?? 'dist');
const rootPrefix = root.endsWith(sep) ? root : root + sep;
const port = Number(process.argv[3] ?? 5405);
const types = { '.webp': 'image/webp', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.mp4': 'video/mp4' };
const secHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

createServer((req, res) => {
  let path;
  try {
    path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  } catch {
    res.writeHead(400, secHeaders).end('bad request');
    return;
  }
  let file = resolve(normalize(join(root, path)));
  if (file !== root && !file.startsWith(rootPrefix)) {
    res.writeHead(403, secHeaders).end();
    return;
  }
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) {
    res.writeHead(404, secHeaders).end('not found');
    return;
  }
  res.writeHead(200, { ...secHeaders, 'Content-Type': types[extname(file).toLowerCase()] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
  createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', () => console.log(`painted-wanderer on http://127.0.0.1:${port}/`));
