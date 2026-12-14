import { deviceRequest } from './server/device';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { handleGetComparison, handleSaveComparison, handleScenarioAi } from './server/apiHandlers';

function readBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

function dominoLocalApiPlugin(): Plugin {
  return {
    name: 'domino-local-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const reqUrl = req.url || '';
        if (!reqUrl.startsWith('/api/')) {
          next();
          return;
        }

        const parsedUrl = new URL(reqUrl, 'http://localhost');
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
              sendJson(res, result.status, result.body);
              return;
            }
            if (req.method === 'POST') {
              const body = await readBody(req);
              const result = await handleSaveComparison(body, 'local-only');
              sendJson(res, result.status, result.body);
              return;
            }
            sendJson(res, 405, { error: 'Method not allowed' });
            return;
          }

          if (parsedUrl.pathname === '/api/scenario-ai') {
            if (req.method === 'POST') {
              const body = await readBody(req);
              const result = await handleScenarioAi(body, 'local-only');
              sendJson(res, result.status, result.body);
              return;
            }
            sendJson(res, 405, { error: 'Method not allowed' });
            return;
          }

          next();
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Internal error';
          sendJson(res, 400, { error: message });
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), dominoLocalApiPlugin()],
  server: {
    port: 5175,
    strictPort: true,
  },
});
