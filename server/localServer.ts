import { deviceRequest } from './device';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleGetComparison, handleSaveComparison, handleScenarioAi } from './apiHandlers';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const PORT = Number(process.env.PORT || 4175);

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function readBody(req: http.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      if (!text) return resolve({});
      try {
        resolve(JSON.parse(text));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url || '/', `http://localhost:${PORT}`);

  try {
    if (parsedUrl.pathname === '/api/device') {
      const d = await deviceRequest(
        req.method,
        req.method === 'POST' ? await readBody(req) : null,
        req.headers.origin,
        req.headers.host
      );
      return sendJson(res, d.status, d.body);
    }
    if (parsedUrl.pathname === '/api/advise')
      return sendJson(res, 200, { mode: 'local', message: 'Offline simulation analysis' });
    if (parsedUrl.pathname.startsWith('/api/comparisons')) {
      if (req.method === 'GET') {
        const queryId = parsedUrl.searchParams.get('id');
        const segMatch = parsedUrl.pathname.match(/^\/api\/comparisons\/([^/]+)$/);
        const id = queryId || (segMatch ? decodeURIComponent(segMatch[1]) : null);
        const result = await handleGetComparison(id, 'local-only');
        return sendJson(res, result.status, result.body);
      }
      if (req.method === 'POST') {
        const body = await readBody(req);
        const result = await handleSaveComparison(body, 'local-only');
        return sendJson(res, result.status, result.body);
      }
      return sendJson(res, 405, { error: 'Method not allowed' });
    }

    if (parsedUrl.pathname === '/api/scenario-ai') {
      if (req.method === 'POST') {
        const body = await readBody(req);
        const result = await handleScenarioAi(body, 'local-only');
        return sendJson(res, result.status, result.body);
      }
      return sendJson(res, 405, { error: 'Method not allowed' });
    }

    const safePath = path.normalize(parsedUrl.pathname).replace(/^(\.\.[/\\])+/, '');
    let filePath = path.join(DIST_DIR, safePath === '/' ? 'index.html' : safePath);

    try {
      const stat = await fs.stat(filePath);
      if (stat.isDirectory()) filePath = path.join(filePath, 'index.html');
    } catch {
      filePath = path.join(DIST_DIR, 'index.html');
    }

    const content = await fs.readFile(filePath);
    const ext = path.extname(filePath);
    res.statusCode = 200;
    res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
    res.end(content);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Server error';
    sendJson(res, 500, { error: message });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`DOMINO local server running at http://127.0.0.1:${PORT}`);
});
