import type { Config, Context } from '@netlify/functions';
import { handleScenarioAi } from '../../server/apiHandlers';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export default async function handler(req: Request, _context: Context): Promise<Response> {
  if (req.method !== 'POST') {
    return jsonResponse(405, { error: 'Method not allowed.' });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonResponse(400, { error: 'Invalid JSON request body.' });
  }

  const result = await handleScenarioAi(body);
  return jsonResponse(result.status, result.body);
}

export const config: Config = {
  path: '/api/scenario-ai',
};
