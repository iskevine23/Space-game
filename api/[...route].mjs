/**
 * Vercel serverless entry point for every /api/* route.
 *
 * Delegates to the same handlers the Express server uses, so a mission flown
 * against a local server and one flown on the public deployment behave
 * identically. Team play uses the HTTP transport here because serverless
 * functions cannot hold a WebSocket open.
 */
import { route } from '../server/api.mjs';

export default async function handler(req, res) {
  const url = new URL(req.url || '/', 'http://mission-control.local');
  const query = Object.fromEntries(url.searchParams.entries());

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = null;
    }
  }

  try {
    const { status, body: payload } = await route(req.method || 'GET', url.pathname, query, body ?? {});
    res.setHeader('Cache-Control', 'no-store');
    res.status(status).json(payload);
  } catch (err) {
    console.error('[api]', err);
    res.status(500).json({ error: 'Mission control hit an unexpected error. Please try again.' });
  }
}