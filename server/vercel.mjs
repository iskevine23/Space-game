/**
 * Adapter from the runtime-agnostic router to a Vercel Node function.
 *
 * Each file under api/ is a thin wrapper around this, so every deployment
 * runs the exact handlers the Express server uses.
 */
import { route } from './api.mjs';

export function vercelHandler(req, res) {
  return (async () => {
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
  })();
}