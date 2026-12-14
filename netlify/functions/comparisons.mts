import type { Config, Context } from '@netlify/functions';
import { handleGetComparison, handleSaveComparison } from '../../server/apiHandlers';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export default async function handler(req: Request, _context: Context): Promise<Response> {
  const url = new URL(req.url);

  if (req.method === 'GET') {
    const queryId = url.searchParams.get('id');
    const pathMatch = url.pathname.match(/\/api\/comparisons\/([^/]+)$/);
    const id = queryId || (pathMatch ? decodeURIComponent(pathMatch[1]) : null);
    const result = await handleGetComparison(id);
    return jsonResponse(result.status, result.body);
  }

  if (req.method === 'POST') {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return jsonResponse(400, { error: 'Invalid JSON request body.' });
    }
    const result = await handleSaveComparison(body);
    return jsonResponse(result.status, result.body);
  }

  return jsonResponse(405, { error: 'Method not allowed.' });
}

export const config: Config = {
  path: ['/api/comparisons', '/api/comparisons/:id'],
};
