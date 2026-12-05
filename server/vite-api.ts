// Serves /api/stonehouse from `vite` and `vite preview`, so the local site
// books, lists and marks bookings like the live one, against a file instead
// of Netlify Blobs. The admin login is STONEHOUSE_ADMIN_USER and
// STONEHOUSE_ADMIN_PASSWORD, from the environment or from .env (kept out of
// git), or local-admin / local-admin when neither sets them.
import path from 'node:path';
import type { Connect, Plugin, PreviewServer, ViteDevServer } from 'vite';
import { adminLogin, handle } from './bookings';
import { createFileStore } from './file-store';

const readBody = (req: Connect.IncomingMessage) =>
  new Promise<unknown>((resolve) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : undefined);
      } catch {
        resolve(undefined);
      }
    });
    req.on('error', () => resolve(undefined));
  });

/** Reads .env into process.env, if there is one. Values already in the
 *  environment win. */
export function loadDotEnv() {
  try {
    process.loadEnvFile('.env');
  } catch {
    /* no .env: the environment or the local default */
  }
}

export function stonehouseApi(): Plugin {
  const attach = (server: ViteDevServer | PreviewServer) => {
    loadDotEnv();
    // STONEHOUSE_DATA lets a QA run use its own throwaway file
    const store = createFileStore(process.env.STONEHOUSE_DATA ?? path.resolve('.local/bookings.json'));
    const key = adminLogin(process.env, 'local-admin');
    server.middlewares.use('/api/stonehouse', async (req, res) => {
      const body = req.method === 'POST' ? await readBody(req) : undefined;
      const header = req.headers['x-admin-key'];
      const r = await handle(req.method ?? 'GET', '/api/stonehouse' + (req.url ?? '/').split('?')[0], body, typeof header === 'string' ? header : '', store, key);
      res.statusCode = r.status;
      res.setHeader('content-type', 'application/json');
      res.setHeader('cache-control', 'no-store');
      res.end(JSON.stringify(r.body));
    });
  };
  return { name: 'stonehouse-api', configureServer: attach, configurePreviewServer: attach };
}
