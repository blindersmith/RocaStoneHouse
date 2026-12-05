// The live bookings API, on this site's own Netlify project. Bookings are
// kept in Netlify Blobs, one record each. netlify.toml sends /api/stonehouse/*
// here, above the catch-all that serves the app for every other address.
import { getStore } from '@netlify/blobs';
import { adminLogin, handle, type Booking, type BookingStore } from '../../server/bookings';

function blobStore(): BookingStore {
  const store = getStore({ name: 'stonehouse-bookings', consistency: 'strong' });
  const key = (ref: string) => `req/${ref}.json`;
  return {
    async all() {
      const { blobs } = await store.list({ prefix: 'req/' });
      const all = await Promise.all(blobs.map((b) => store.get(b.key, { type: 'json' }) as Promise<Booking | null>));
      return all.filter((b): b is Booking => !!b);
    },
    get: async (ref) => ((await store.get(key(ref), { type: 'json' })) as Booking | null) ?? null,
    put: async (b) => {
      await store.setJSON(key(b.ref), b);
    },
    remove: async (ref) => {
      await store.delete(key(ref));
    },
  };
}

/** The API path, whichever way the request arrived: as /api/stonehouse/...
 *  (the address the site calls) or as the function's own address after the
 *  rewrite. */
export function apiPath(pathname: string): string {
  const own = '/.netlify/functions/stonehouse';
  return pathname.startsWith(own) ? '/api/stonehouse' + pathname.slice(own.length) : pathname;
}

export default async (request: Request) => {
  try {
    const path = apiPath(new URL(request.url).pathname);
    let body: unknown;
    if (request.method === 'POST') {
      const text = await request.text();
      // a booking request is small; only the admin's one-time import is big
      if (text.length > (path.endsWith('/admin/import') ? 2_000_000 : 16_000)) return json(413, { error: 'too large' });
      try {
        body = text ? JSON.parse(text) : undefined;
      } catch {
        return json(400, { error: 'not json' });
      }
    }
    const result = await handle(request.method, path, body, request.headers.get('x-admin-key') ?? '', blobStore(), adminLogin(process.env));
    // which dates are taken is public (the calendar shows it), so other sites
    // may read it: the portfolio's site check asks it whether the site works
    const open = request.method === 'GET' && path === '/api/stonehouse/availability';
    return json(result.status, result.body, open ? { 'access-control-allow-origin': '*' } : {});
  } catch (error) {
    console.error('stonehouse function failed', error);
    return json(503, { error: 'unavailable' });
  }
};

const json = (status: number, body: unknown, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...extra } });
