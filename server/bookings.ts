// The Stone House booking API. One copy of this logic serves both the local
// preview (vite-api.ts) and the live site (copied into the portfolio as a
// Netlify function by scripts/to-portfolio.mjs). No dependencies: the store is
// passed in.
//
//   POST /api/stonehouse/requests            public: a visitor's booking request
//   GET  /api/stonehouse/availability        public: booked dates only, no names
//   GET  /api/stonehouse/admin/requests      admin: every request
//   POST /api/stonehouse/admin/requests/:ref admin: set status / note
//
// Admin calls carry "username:password" in an `x-admin-key` header. The
// login lives in the STONEHOUSE_ADMIN_USER and STONEHOUSE_ADMIN_PASSWORD
// environment variables (Netlify settings), never in the site's code, so it
// can be changed without touching the site.

/** The login the admin page must match, from the environment. */
export const adminLogin = (env: Record<string, string | undefined>, fallback = '') => {
  const user = env.STONEHOUSE_ADMIN_USER ?? fallback;
  const pass = env.STONEHOUSE_ADMIN_PASSWORD ?? fallback;
  return user && pass ? `${user}:${pass}` : '';
};

/** The site books the downstairs event venue only (the upstairs is on Airbnb). */
export type Kind = 'venue';
export type SlotId = 'morning' | 'evening' | 'fullday';
export type Status = 'new' | 'contacted' | 'booked' | 'declined';

export interface Booking {
  ref: string;
  createdAt: string;
  status: Status;
  statusAt: string;
  /** The owner's private note, admin only */
  note: string;
  kind: Kind;
  date?: string;
  slot?: SlotId;
  /** Morning and evening: hours booked */
  hours?: number;
  patio?: boolean;
  guests: number;
  eventType?: string;
  name: string;
  email: string;
  phone: string;
  message: string;
  /** What the visitor saw, kept as sent: the site's estimate, not an invoice */
  summary: string;
  total: number;
  dueNow?: number;
}

export interface BookingStore {
  all(): Promise<Booking[]>;
  get(ref: string): Promise<Booking | null>;
  put(b: Booking): Promise<void>;
  /** Removes one for good (a declined test or spam request). */
  remove(ref: string): Promise<void>;
}

export interface ApiResult {
  status: number;
  body: unknown;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const SLOTS: SlotId[] = ['morning', 'evening', 'fullday'];
const STATUSES: Status[] = ['new', 'contacted', 'booked', 'declined'];

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const iso = (v: unknown) => (typeof v === 'string' && ISO.test(v) && !isNaN(Date.parse(v)) ? v : undefined);
const int = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : undefined);

function makeRef(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return 'SH-' + s;
}

/** A visitor's request, checked field by field. Returns why it's unusable, or the booking. */
export function parseRequest(raw: unknown, now = new Date()): Booking | string {
  if (!raw || typeof raw !== 'object') return 'no request';
  const r = raw as Record<string, unknown>;
  if (str(r.company, 100)) return 'spam'; // honeypot field people never see
  // the site books the downstairs venue only; the upstairs is booked on Airbnb
  if (r.kind === 'stay' || r.kind === 'both') return 'the upstairs rental is booked on Airbnb';
  if (r.kind !== 'venue') return 'what is being booked?';
  const kind: Kind = 'venue';
  const b: Booking = {
    ref: '',
    createdAt: now.toISOString(),
    status: 'new',
    statusAt: now.toISOString(),
    note: '',
    kind,
    guests: int(r.guests, 1, 500) ?? 1,
    name: str(r.name, 120),
    email: str(r.email, 200),
    phone: str(r.phone, 40),
    message: str(r.message, 2000),
    summary: str(r.summary, 600),
    total: int(r.total, 0, 1_000_000) ?? 0,
    dueNow: int(r.dueNow, 0, 1_000_000),
    eventType: str(r.eventType, 60) || undefined,
  };
  if (!b.name) return 'name missing';
  if (!/^\S+@\S+\.\S+$/.test(b.email)) return 'email missing';
  b.date = iso(r.date);
  b.slot = SLOTS.includes(r.slot as SlotId) ? (r.slot as SlotId) : undefined;
  b.patio = r.patio === true;
  // mornings run 4 hours and evenings 8, with a 3-hour minimum
  b.hours = b.slot && b.slot !== 'fullday' ? int(r.hours, 3, b.slot === 'morning' ? 4 : 8) : undefined;
  if (!b.date || !b.slot) return 'event day or time missing';
  return b;
}

/** A stored request from the old site, checked field by field and kept as it
 *  was. Returns null for anything that isn't one. */
export function importable(raw: unknown): Booking | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const ref = typeof r.ref === 'string' && /^SH-[A-Z0-9]{6}$/.test(r.ref) ? r.ref : '';
  const stamp = (v: unknown) => (typeof v === 'string' && !isNaN(Date.parse(v)) ? v : '');
  const createdAt = stamp(r.createdAt);
  // 'both' (stay + event) is from when the site also booked the upstairs: its
  // event part is a venue booking. Stay-only requests belong to Airbnb now.
  const venue = r.kind === 'venue' || (r.kind === 'both' && !!iso(r.date));
  if (!ref || !createdAt || !venue) return null;
  const slot = SLOTS.includes(r.slot as SlotId) ? (r.slot as SlotId) : undefined;
  return {
    ref,
    createdAt,
    status: STATUSES.includes(r.status as Status) ? (r.status as Status) : 'new',
    statusAt: stamp(r.statusAt) || createdAt,
    note: str(r.note, 2000),
    kind: 'venue',
    date: iso(r.date),
    slot,
    hours: slot && slot !== 'fullday' ? int(r.hours, 1, 8) : undefined,
    patio: r.patio === true,
    guests: int(r.guests, 1, 500) ?? 1,
    eventType: str(r.eventType, 60) || undefined,
    name: str(r.name, 120),
    email: str(r.email, 200),
    phone: str(r.phone, 40),
    message: str(r.message, 2000),
    summary: str(r.summary, 600),
    total: int(r.total, 0, 1_000_000) ?? 0,
    dueNow: int(r.dueNow, 0, 1_000_000),
  };
}

/** The venue slots a booking holds on its event day. */
const slots = (b: Booking): SlotId[] => (!b.slot ? [] : b.slot === 'fullday' ? ['morning', 'evening', 'fullday'] : [b.slot]);

/** Another booked booking this one would collide with, if any. */
export function clash(b: Booking, booked: Booking[]): Booking | undefined {
  return booked.find((o) => {
    if (o.ref === b.ref) return false;
    if (b.date && o.date && b.date === o.date) {
      const a = slots(b);
      const c = slots(o);
      if (a.includes('fullday') || c.includes('fullday') || a.some((s) => c.includes(s))) return true;
    }
    return false;
  });
}

/** What the public calendars need: dates and blocks only. */
export function availability(all: Booking[]) {
  const booked = all.filter((b) => b.status === 'booked');
  const venue: Record<string, SlotId[]> = {};
  for (const b of booked)
    if (b.date) {
      const set = new Set([...(venue[b.date] ?? []), ...(b.slot === 'fullday' ? (['fullday'] as SlotId[]) : slots(b))]);
      venue[b.date] = [...set];
    }
  return { venue };
}

/** Constant-time comparison, so the key can't be guessed a character at a time. */
function sameKey(a: string, b: string): boolean {
  if (!a || !b) return false;
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function handle(method: string, path: string, body: unknown, adminKeyHeader: string, store: BookingStore, adminKey: string): Promise<ApiResult> {
  const p = path.replace(/^\/api\/stonehouse/, '').replace(/\/+$/, '') || '/';

  if (p === '/availability' && method === 'GET') return { status: 200, body: availability(await store.all()) };

  if (p === '/requests' && method === 'POST') {
    const b = parseRequest(body);
    if (typeof b === 'string') return { status: b === 'spam' ? 200 : 400, body: b === 'spam' ? { ref: makeRef() } : { error: b } };
    // a time that's already booked can't be requested (a page open since
    // before it was booked would still offer it)
    if (clash(b, (await store.all()).filter((o) => o.status === 'booked'))) return { status: 409, body: { error: 'That time is already booked.' } };
    // Keep the number the visitor's email already carries, unless it's taken
    const asked = (body as { ref?: unknown }).ref;
    b.ref = typeof asked === 'string' && /^SH-[A-Z2-9]{6}$/.test(asked) && !(await store.get(asked)) ? asked : makeRef();
    for (let i = 0; i < 5 && (await store.get(b.ref)); i++) b.ref = makeRef();
    await store.put(b);
    return { status: 201, body: { ref: b.ref } };
  }

  if (p.startsWith('/admin/')) {
    if (!sameKey(adminKeyHeader, adminKey)) {
      await pause(600); // slows down guessing
      return { status: 401, body: { error: 'wrong key' } };
    }
    // Moving sites: requests copied in as they were (number, dates, status,
    // note). One already here is left alone, so running it twice is harmless.
    if (p === '/admin/import' && method === 'POST') {
      const list = (body as { requests?: unknown })?.requests;
      if (!Array.isArray(list) || list.length > 5000) return { status: 400, body: { error: 'requests missing' } };
      let added = 0;
      let skipped = 0;
      for (const raw of list) {
        const b = importable(raw);
        if (!b || (await store.get(b.ref))) {
          skipped++;
          continue;
        }
        await store.put(b);
        added++;
      }
      return { status: 200, body: { added, skipped } };
    }
    if (p === '/admin/requests' && method === 'GET') {
      const all = await store.all();
      all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return { status: 200, body: { requests: all } };
    }
    // delete for good: only a declined request, so a booking can't be lost by
    // a slip (decline it first, which also frees its dates)
    const del = p.match(/^\/admin\/requests\/(SH-[A-Z0-9]{6})\/delete$/);
    if (del && method === 'POST') {
      const b = await store.get(del[1]);
      if (!b) return { status: 404, body: { error: 'no such request' } };
      if (b.status !== 'declined') return { status: 409, body: { error: 'Decline it first: only declined requests can be deleted.' } };
      await store.remove(b.ref);
      return { status: 200, body: { deleted: b.ref } };
    }
    const m = p.match(/^\/admin\/requests\/(SH-[A-Z0-9]{6})$/);
    if (m && method === 'POST') {
      const b = await store.get(m[1]);
      if (!b) return { status: 404, body: { error: 'no such request' } };
      const r = (body ?? {}) as Record<string, unknown>;
      const status = STATUSES.includes(r.status as Status) ? (r.status as Status) : b.status;
      if (status === 'booked' && b.status !== 'booked') {
        const other = clash(b, (await store.all()).filter((o) => o.status === 'booked'));
        if (other) return { status: 409, body: { error: `These dates overlap ${other.ref} (${other.name}), which is already booked.` } };
      }
      if (status !== b.status) {
        b.status = status;
        b.statusAt = new Date().toISOString();
      }
      if (typeof r.note === 'string') b.note = r.note.slice(0, 2000);
      await store.put(b);
      return { status: 200, body: { request: b } };
    }
  }
  return { status: 404, body: { error: 'not found' } };
}
