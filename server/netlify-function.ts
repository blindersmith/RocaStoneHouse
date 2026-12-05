// The live booking API: copied to the portfolio as
// netlify/functions/stonehouse.ts by scripts/to-portfolio.mjs (with its
// import paths rewritten), so the Stone House runs on the portfolio's
// Netlify project. Bookings are kept in Netlify Blobs, one record each.
import { getStore } from '@netlify/blobs';
import { adminLogin, handle, type Booking, type BookingStore } from './bookings';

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
  };
}

export default async (request: Request) => {
  try {
    let body: unknown;
    if (request.method === 'POST') {
      const text = await request.text();
      if (text.length > 16_000) return json(413, { error: 'too large' });
      try {
        body = text ? JSON.parse(text) : undefined;
      } catch {
        return json(400, { error: 'not json' });
      }
    }
    const result = await handle(request.method, new URL(request.url).pathname, body, request.headers.get('x-admin-key') ?? '', blobStore(), adminLogin(process.env));
    return json(result.status, result.body);
  } catch (error) {
    console.error('stonehouse function failed', error);
    return json(503, { error: 'unavailable' });
  }
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export const config = { path: '/api/stonehouse/*' };
