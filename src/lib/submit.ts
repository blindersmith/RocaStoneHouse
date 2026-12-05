import { describe, quote, slotHours, type Selection } from './booking';
import { hourly } from '../data/pricing';
import { API } from '../data/availability';
import { qa } from '../qa/state';
import { emailFields } from './email';

export interface Contact {
  name: string;
  email: string;
  phone: string;
  message: string;
}

export interface Request {
  ref: string;
  layout: string;
  selection: Selection;
  contact: Contact;
  total: number;
  summary: string;
  sentAt: string;
  /** The request reached the owner's admin page */
  saved: boolean;
  /** The request went out as an email to the owner */
  emailed: boolean;
}

function localRef(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return 'SH-' + s;
}

const KEY = 'stonehouse:requests';

function save(r: Request) {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) || '[]') as Request[];
    localStorage.setItem(KEY, JSON.stringify([r, ...all.filter((x) => x.ref !== r.ref)].slice(0, 20)));
  } catch {
    // Private mode or blocked storage: the review page still renders from state
  }
}

export function loadRequest(ref: string): Request | undefined {
  try {
    return (JSON.parse(localStorage.getItem(KEY) || '[]') as Request[]).find((r) => r.ref === ref);
  } catch {
    return undefined;
  }
}

export function makeRequest(layout: string, selection: Selection, contact: Contact): Request {
  const q = quote(selection);
  return {
    ref: localRef(),
    layout,
    selection,
    contact,
    total: q?.total ?? 0,
    summary: describe(selection),
    sentAt: new Date().toISOString(),
    saved: false,
    emailed: false,
  };
}

// Netlify Forms takes the post on any page of the site; there is none locally.
const formEndpoint = import.meta.env.BASE_URL;
const isLocal = () => import.meta.env.DEV || /^(localhost|127\.|\[::1\])/.test(location.hostname);

/** The time asked for was booked by someone else while the page was open. */
export class TimeTaken extends Error {}

/** Sends a booking request two ways: an email to the owner (through
 *  Netlify Forms) and a record on the owner's admin page, both under the same
 *  request number. It has gone through if either one did. Nothing is charged:
 *  payment is arranged directly once the owner confirms. */
export async function sendRequest(draft: Request): Promise<Request> {
  const r = { ...draft };
  // During the in-browser site check nothing is sent or stored: a dry run.
  if (qa.active) return r;
  const s = r.selection;
  const q = quote(s);
  const record = fetch(`${API}/requests`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      ref: r.ref,
      kind: s.kind,
      date: s.date,
      slot: s.slot,
      hours: s.slot && hourly(s.slot) ? slotHours(s.slot, s.hours) : undefined,
      patio: !!s.patio,
      guests: s.guests,
      eventType: s.eventType,
      name: r.contact.name,
      email: r.contact.email,
      phone: r.contact.phone,
      message: r.contact.message,
      summary: r.summary,
      total: r.total,
      dueNow: q?.dueNow,
    }),
  }).then((res) => (res.status === 409 ? 'taken' : res.ok ? 'saved' : 'failed'), () => 'failed' as const);
  // the record goes first: if that time was booked meanwhile, nothing is sent
  // and the owner gets no email for it. If the bookings can't be reached at
  // all, the email still goes, so the request isn't lost.
  const outcome = await record;
  if (outcome === 'taken') throw new TimeTaken();
  r.saved = outcome === 'saved';
  r.emailed = isLocal()
    ? false
    : await fetch(formEndpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        // empty fields (no event on a stay) stay out of the email
        body: new URLSearchParams({ 'form-name': 'booking-request', ...Object.fromEntries(Object.entries(emailFields(r)).filter(([, v]) => v)) }).toString(),
      }).then((res) => res.ok, () => false);
  if (!r.saved && !r.emailed) throw new Error('not sent');
  save(r);
  return r;
}
