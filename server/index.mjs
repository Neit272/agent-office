import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { OfficeStore } from './store.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DIST = path.resolve(__dirname, '..', 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(Object.assign(new Error('Payload too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(Object.assign(new Error('Invalid JSON'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(res, distDir, reqPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(reqPath.split('?')[0] || '/');
  } catch {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }
  const rel = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  const resolved = path.resolve(distDir, rel);
  const rootWithSep = distDir.endsWith(path.sep) ? distDir : distDir + path.sep;
  if (resolved !== distDir && !resolved.startsWith(rootWithSep)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  let filePath = resolved;
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    const fallback = path.join(distDir, 'index.html');
    if (!path.extname(rel) && fs.existsSync(fallback)) {
      filePath = fallback;
    } else {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  try {
    const data = fs.readFileSync(filePath);
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300',
    });
    res.end(data);
  } catch {
    res.writeHead(500);
    res.end('Internal Error');
  }
}

export function createOfficeServer(options = {}) {
  const distDir = options.distDir ? path.resolve(options.distDir) : DEFAULT_DIST;
  const startedAt = Date.now();
  const store = new OfficeStore({
    brainDir: options.brainDir,
    eventsFile: options.eventsFile,
    initialMode: options.initialMode || 'live',
    pollMs: options.pollMs ?? 500,
    maxConversations: options.maxConversations || 8,
  });
  store.start();

  const sseClients = new Set();
  const unsubscribe = store.subscribe((snap) => {
    const frame = `data: ${JSON.stringify(snap)}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(frame);
      } catch {
        sseClients.delete(res);
      }
    }
  });

  const keepAlive = setInterval(() => {
    for (const res of sseClients) {
      try {
        res.write(': keepalive\n\n');
      } catch {
        sseClients.delete(res);
      }
    }
  }, 15000);
  if (typeof keepAlive.unref === 'function') keepAlive.unref();

  const server = http.createServer(async (req, res) => {
    const method = req.method || 'GET';
    const rawUrl = req.url || '/';
    const urlPath = rawUrl.split('?')[0] || '/';

    if (method === 'GET' && urlPath === '/api/health') {
      const snap = store.getSnapshot();
      sendJson(res, 200, {
        ok: true,
        uptimeMs: Date.now() - startedAt,
        mode: snap.mode,
        agentCount: snap.agents.length,
      });
      return;
    }

    if (method === 'GET' && urlPath === '/api/state') {
      sendJson(res, 200, store.getSnapshot());
      return;
    }

    if (method === 'GET' && urlPath === '/api/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      sseClients.add(res);
      res.write(`data: ${JSON.stringify(store.getSnapshot())}\n\n`);
      req.on('close', () => {
        sseClients.delete(res);
      });
      return;
    }

    if (method === 'POST' && urlPath === '/api/mode') {
      try {
        const body = await readJsonBody(req);
        if (body.mode !== 'live' && body.mode !== 'demo') {
          sendJson(res, 400, { error: 'mode must be "live" or "demo"' });
          return;
        }
        sendJson(res, 200, store.setMode(body.mode));
      } catch (err) {
        sendJson(res, err?.status || 400, { error: err?.message || 'Bad request' });
      }
      return;
    }

    if (method === 'GET' || method === 'HEAD') {
      serveStatic(res, distDir, urlPath);
      return;
    }

    sendJson(res, 405, { error: 'Method not allowed' });
  });

  const close = () =>
    new Promise((resolve) => {
      clearInterval(keepAlive);
      unsubscribe();
      store.stop();
      for (const res of sseClients) {
        try {
          res.end();
        } catch {
          // ignore
        }
      }
      sseClients.clear();
      server.close(() => resolve());
    });

  return { server, store, close };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT || 4318);
  const host = process.env.HOST || '127.0.0.1';
  const { server, close } = createOfficeServer({
    initialMode: process.env.OFFICE_MODE === 'demo' ? 'demo' : 'live',
  });
  server.listen(port, host, () => {
    console.log(`[agent-office] listening on http://${host}:${port}`);
  });
  for (const sig of ['SIGINT', 'SIGTERM']) {
    process.on(sig, () => {
      close().then(() => process.exit(0));
    });
  }
}
