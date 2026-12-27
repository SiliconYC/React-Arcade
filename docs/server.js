'use strict';

/**
 * 每日玩站点服务器（零依赖，仅用 Node 内置模块）。
 *
 * 为什么需要它：WorkBuddy 页面网关不会压缩 text/javascript，900KB 的 3D 游戏脚本
 * 原样传输在慢速链路上要一两分钟。这里在启动时把可压缩资源预压缩成 brotli / gzip，
 * 并附带 ETag 与 Cache-Control，让浏览器走 304 或直接命中缓存。
 *
 * 本地预览：node docs/server.js  →  http://127.0.0.1:3000/
 * 沙箱运行：PORT=xxxx node server.js
 */

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const SELF_FILES = new Set(['server.js', 'package.json']);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.txt']);

/** @type {Map<string, {mtimeMs:number,size:number,ext:string,raw:Buffer,br:Buffer|null,gzip:Buffer|null,etag:string,cacheControl:string}>} */
const cache = new Map();

function cacheControlFor(rel, ext) {
  if (ext === '.html' || ext === '.webmanifest') return 'no-cache';
  // Vite 产物带内容哈希，可以永久缓存
  if (rel.startsWith('games/') && rel.includes('/assets/')) return 'public, max-age=31536000, immutable';
  // Banner、字体等稳定资源缓存 7 天
  return 'public, max-age=604800';
}

function buildEntry(file) {
  const stat = fs.statSync(file);
  const rel = path.relative(ROOT, file).split(path.sep).join('/');
  const ext = path.extname(file).toLowerCase();
  const raw = fs.readFileSync(file);
  const entry = {
    mtimeMs: stat.mtimeMs,
    size: stat.size,
    ext,
    raw,
    br: null,
    gzip: null,
    etag: `"${stat.size.toString(16)}-${Math.round(stat.mtimeMs).toString(16)}"`,
    cacheControl: cacheControlFor(rel, ext),
  };
  if (COMPRESSIBLE.has(ext) && raw.length > 1024) {
    try {
      entry.br = zlib.brotliCompressSync(raw, {
        params: {
          [zlib.constants.BROTLI_PARAM_QUALITY]: 11,
          [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length,
          [zlib.constants.BROTLI_PARAM_MODE]: zlib.constants.BROTLI_MODE_TEXT,
        },
      });
      entry.gzip = zlib.gzipSync(raw, { level: 9 });
    } catch {
      entry.br = null;
      entry.gzip = null;
    }
  }
  return entry;
}

function getEntry(file) {
  const stat = fs.statSync(file);
  const cached = cache.get(file);
  if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) return cached;
  const entry = buildEntry(file);
  cache.set(file, entry);
  return entry;
}

function resolveFile(urlPath) {
  let pathname;
  try {
    pathname = decodeURIComponent(urlPath.split('?')[0].split('#')[0]);
  } catch {
    return null;
  }
  if (!pathname.startsWith('/') || pathname.includes('\0')) return null;
  if (pathname.endsWith('/')) pathname += 'index.html';
  const abs = path.resolve(ROOT, '.' + pathname);
  if (abs !== ROOT && !abs.startsWith(ROOT + path.sep)) return null;
  if (SELF_FILES.has(path.relative(ROOT, abs))) return null;
  try {
    const stat = fs.statSync(abs);
    if (stat.isDirectory()) return resolveFile(pathname + '/');
    if (stat.isFile()) return abs;
  } catch {
    // fall through
  }
  return null;
}

function accepts(header, coding) {
  if (!header) return false;
  const re = new RegExp(`(?:^|,)\\s*${coding}\\s*(?:;\\s*q=([0-9.]+))?`, 'i');
  const match = re.exec(header);
  if (!match) return false;
  return match[1] === undefined || Number(match[1]) > 0;
}

function sendNotFound(req, res) {
  const body = Buffer.from('404 Not Found');
  res.writeHead(404, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
  });
  res.end(req.method === 'HEAD' ? undefined : body);
}

function handle(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('405 Method Not Allowed');
    return;
  }

  const file = resolveFile(req.url || '/');
  if (!file) {
    sendNotFound(req, res);
    return;
  }

  let entry;
  try {
    entry = getEntry(file);
  } catch {
    sendNotFound(req, res);
    return;
  }

  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  const useBr = Boolean(entry.br) && accepts(acceptEncoding, 'br');
  const useGzip = !useBr && Boolean(entry.gzip) && accepts(acceptEncoding, 'gzip');
  const body = useBr ? entry.br : useGzip ? entry.gzip : entry.raw;

  const headers = {
    'Content-Type': MIME[entry.ext] || 'application/octet-stream',
    'Content-Length': body.length,
    Vary: 'Accept-Encoding',
    'Cache-Control': entry.cacheControl,
    ETag: entry.etag,
    'Last-Modified': new Date(entry.mtimeMs).toUTCString(),
    'X-Content-Type-Options': 'nosniff',
  };
  if (useBr) headers['Content-Encoding'] = 'br';
  else if (useGzip) headers['Content-Encoding'] = 'gzip';

  const ifNoneMatch = req.headers['if-none-match'];
  if (ifNoneMatch && String(ifNoneMatch).split(',').some((tag) => tag.trim() === entry.etag)) {
    delete headers['Content-Length'];
    delete headers['Content-Encoding'];
    res.writeHead(304, headers);
    res.end();
    return;
  }

  res.writeHead(200, headers);
  res.end(req.method === 'HEAD' ? undefined : body);
}

// 启动时预压缩全部静态资源，避免首个请求承担 brotli 压缩耗时
function warm(dir) {
  for (const dirent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (dirent.name.startsWith('.') || dirent.name === 'node_modules') continue;
    const full = path.join(dir, dirent.name);
    if (dirent.isDirectory()) {
      warm(full);
    } else if (!SELF_FILES.has(dirent.name)) {
      try {
        getEntry(full);
      } catch {
        // 忽略无法读取的文件
      }
    }
  }
}

const startedAt = Date.now();
warm(ROOT);

const server = http.createServer((req, res) => {
  try {
    handle(req, res);
  } catch (err) {
    console.error('request failed', req.url, err);
    if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('500 Internal Server Error');
  }
});

server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;

server.listen(PORT, HOST, () => {
  console.log(`每日玩 site ready on http://${HOST}:${PORT} (pre-compressed ${cache.size} files in ${Date.now() - startedAt} ms)`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
