import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Booking, Status } from '../../server/bookings';
import { API, loadAvailability } from '../data/availability';
import { money, venueSlots } from '../data/pricing';
import { property } from '../data/property';
import { long, medium, short, today } from '../lib/dates';
import { BugButton } from '../qa/QA';
import { Icon } from '../components/Icon';
import { useFonts, useTitle } from '../lib/hooks';
import '../variants/listing/listing.css';
import './admin.css';

// The owner's booking desk: every request that comes in through the site,
// to review, contact the guest about, and mark booked (which blocks those
// dates on the site's calendars) or declined. Styled like the Classic Listing.

const KEY = 'stonehouse:admin';
type Filter = 'all' | Status;
type Sort = 'newest' | 'soonest';

const STATUS_LABEL: Record<Status, string> = { new: 'New', contacted: 'Contacted', booked: 'Booked', declined: 'Declined' };
/** "Oct 27, 2026, 5:25 PM" */
const stamp = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });

const firstDate = (b: Booking) => b.date ?? '';
const slotText = (b: Booking) => {
  const s = venueSlots.find((x) => x.id === b.slot);
  if (!s) return '';
  return s.id !== 'fullday' && b.hours ? `${s.label}, ${b.hours} hours (${s.time})` : `${s.label}, ${s.time}`;
};

function ago(iso: string): string {
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h} hr ago`;
  const d = Math.round(h / 24);
  return d < 30 ? `${d} day${d > 1 ? 's' : ''} ago` : medium(iso.slice(0, 10));
}

function readLogin(): string {
  try {
    return localStorage.getItem(KEY) ?? sessionStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

async function api(path: string, login: string, body?: unknown) {
  const res = await fetch(`${API}/admin${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'x-admin-key': login, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

export default function Admin() {
  useFonts('family=Inter:wght@400;500;600;700');
  useTitle(`Bookings · ${property.name}`);
  const [login, setLogin] = useState(readLogin);
  const [list, setList] = useState<Booking[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(
    async (key = login) => {
      if (!key) return;
      try {
        const r = await api('/requests', key);
        if (r.status === 401) {
          setLogin('');
          setError('That email and password didn’t work.');
          return;
        }
        if (!r.ok) throw new Error();
        setList((r.data as { requests: Booking[] }).requests);
        setError(null);
      } catch {
        setError('Couldn’t reach the bookings. Check the connection and refresh.');
      }
    },
    [login],
  );

  useEffect(() => {
    refresh();
  }, [refresh]);

  function signOut() {
    try {
      localStorage.removeItem(KEY);
      sessionStorage.removeItem(KEY);
    } catch {
      /* storage blocked */
    }
    setLogin('');
    setList(null);
  }

  if (!login) return <SignIn error={error} onSignedIn={(k) => (setLogin(k), setError(null))} />;

  return (
    <div className="variant v-listing v-admin">
      <header className="a-top">
        <div className="a-top-in">
          <Link to="/" className="l-logo">
            <Icon name="home" size={24} />
            <span>stonehouse</span>
          </Link>
          <strong className="a-top-title">Bookings</strong>
          <div className="a-top-actions">
            {/* the site check: runs the whole site in this tab and reports */}
            <BugButton className="a-bug" />
            <button type="button" className="a-icon-btn a-refresh" onClick={() => refresh()} aria-label="Refresh">
              <Icon name="refresh" size={18} />
              <span>Refresh</span>
            </button>
            <button type="button" className="a-icon-btn" onClick={signOut}>
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </header>
      {error && (
        <p className="form-error a-error" role="alert">
          {error}
        </p>
      )}
      {list === null ? <p className="a-loading">Loading bookings…</p> : <Desk list={list} login={login} onChanged={(b) => setList(list.map((x) => (x.ref === b.ref ? b : x)))} onDeleted={(ref) => setList(list.filter((x) => x.ref !== ref))} />}
    </div>
  );
}

function SignIn({ error, onSignedIn }: { error: string | null; onSignedIn: (key: string) => void }) {
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [keep, setKeep] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(error);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    // the username is the owner's email: phones capitalise its first letter
    const key = `${user.trim().toLowerCase()}:${pass}`;
    try {
      const r = await api('/requests', key);
      if (r.status === 401) setMsg('That email and password didn’t work.');
      else if (!r.ok) setMsg('Couldn’t reach the bookings. Try again in a moment.');
      else {
        try {
          (keep ? localStorage : sessionStorage).setItem(KEY, key);
        } catch {
          /* storage blocked: signed in for this page only */
        }
        onSignedIn(key);
      }
    } catch {
      setMsg('Couldn’t reach the bookings. Check the connection.');
    }
    setBusy(false);
  }

  return (
    <div className="variant v-listing v-admin a-signin-page">
      <form className="a-signin" onSubmit={submit} noValidate>
        <Link to="/" className="l-logo">
          <Icon name="home" size={26} />
          <span>stonehouse</span>
        </Link>
        <h1>Bookings</h1>
        <p className="l-muted">Sign in to review requests and manage the calendar.</p>
        <label className="field">
          <span>Email</span>
          <input type="email" inputMode="email" value={user} onChange={(e) => setUser(e.target.value)} autoComplete="username" autoCapitalize="off" autoCorrect="off" spellCheck={false} required />
        </label>
        <label className="field">
          <span>Password</span>
          <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="current-password" required />
        </label>
        <label className="a-keep">
          <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} /> Keep me signed in on this device
        </label>
        {msg && (
          <p className="form-error" role="alert">
            {msg}
          </p>
        )}
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </div>
  );
}

function Desk({ list, login, onChanged, onDeleted }: { list: Booking[]; login: string; onChanged: (b: Booking) => void; onDeleted: (ref: string) => void }) {
  const [filter, setFilter] = useState<Filter>('new');
  const [sort, setSort] = useState<Sort>('newest');
  const [q, setQ] = useState('');
  const [upcomingOnly, setUpcomingOnly] = useState(false);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: list.length, new: 0, contacted: 0, booked: 0, declined: 0 };
    for (const b of list) c[b.status]++;
    return c;
  }, [list]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const t = today();
    return list
      .filter((b) => filter === 'all' || b.status === filter)
      .filter((b) => !upcomingOnly || firstDate(b) >= t)
      .filter((b) => !needle || [b.ref, b.name, b.email, b.phone, b.eventType ?? '', b.message].some((x) => x.toLowerCase().includes(needle)))
      .sort((a, b) => (sort === 'newest' ? b.createdAt.localeCompare(a.createdAt) : firstDate(a).localeCompare(firstDate(b))));
  }, [list, filter, sort, q, upcomingOnly]);

  const tabs: Filter[] = ['new', 'contacted', 'booked', 'declined', 'all'];

  return (
    <main className="a-wrap">
      <div className="a-tiles" role="group" aria-label="Show">
        {tabs.map((f) => (
          <button type="button" key={f} className={`a-tile a-tile--${f}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            <strong>{counts[f]}</strong>
            <span>{f === 'all' ? 'All' : STATUS_LABEL[f]}</span>
          </button>
        ))}
      </div>

      <div className="a-tools">
        <label className="a-search">
          <Icon name="search" size={18} className="a-search-icon" />
          <span className="sr-only">Search</span>
          <input type="search" placeholder="Search guests or request #" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <div className="a-tool-row">
          <label className="a-select">
            <span className="sr-only">Sort</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              <option value="newest">Newest request first</option>
              <option value="soonest">Soonest date first</option>
            </select>
          </label>
          <label className="a-keep a-upcoming">
            <input type="checkbox" checked={upcomingOnly} onChange={(e) => setUpcomingOnly(e.target.checked)} /> Upcoming only
          </label>
        </div>
      </div>

      <p className="a-count">
        {shown.length} {shown.length === 1 ? 'request' : 'requests'}
        {filter !== 'all' && ` · ${STATUS_LABEL[filter as Status].toLowerCase()}`}
      </p>
      {shown.length === 0 ? (
        <div className="a-empty">
          <Icon name="calendar" size={28} />
          <p>{list.length === 0 ? 'No booking requests yet. They appear here as soon as someone books on the site.' : 'Nothing matches these filters.'}</p>
        </div>
      ) : (
        <div className="a-list">
          {shown.map((b) => (
            <Card key={b.ref} b={b} login={login} onChanged={onChanged} onDeleted={onDeleted} />
          ))}
        </div>
      )}
    </main>
  );
}

function Card({ b, login, onChanged, onDeleted }: { b: Booking; login: string; onChanged: (b: Booking) => void; onDeleted: (ref: string) => void }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState(b.note);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirmBook, setConfirmBook] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  /** Deletes a declined request for good (tests, spam). */
  async function remove() {
    setBusy(true);
    setErr(null);
    try {
      const r = await api(`/requests/${b.ref}/delete`, login, {});
      if (r.ok) return onDeleted(b.ref);
      setErr((r.data as { error?: string }).error ?? 'That didn’t delete. Try again.');
    } catch {
      setErr('That didn’t delete. Check the connection.');
    }
    setBusy(false);
    setConfirmDelete(false);
  }

  async function update(change: { status?: Status; note?: string }) {
    setBusy(true);
    setErr(null);
    try {
      const r = await api(`/requests/${b.ref}`, login, change);
      if (!r.ok) setErr((r.data as { error?: string }).error ?? 'That didn’t save. Try again.');
      else {
        onChanged((r.data as { request: Booking }).request);
        // the site's calendars (in this tab) pick up booked dates straight away
        if (change.status) loadAvailability();
      }
    } catch {
      setErr('That didn’t save. Check the connection.');
    }
    setBusy(false);
    setConfirmBook(false);
  }

  const first = b.name.split(' ')[0] || 'there';
  const reply = `mailto:${b.email}?subject=${encodeURIComponent(`Your Stone House request ${b.ref}`)}&body=${encodeURIComponent(`Hi ${first},\n\nThank you for your request (${b.ref}).\n\n`)}`;
  const tel = b.phone.replace(/[^\d+]/g, '');

  return (
    <article className={`a-card a-card--${b.status}`}>
      <div className="a-card-head">
        <span className={`a-pill a-pill--${b.status}`}>{STATUS_LABEL[b.status]}</span>
        <span className="a-ref">{b.ref}</span>
        <span className="a-when">{ago(b.createdAt)}</span>
      </div>

      <div className="a-card-main">
        <div className="a-who">
          <strong>{b.name}</strong>
          <span>{b.email}</span>
          {b.phone && <span>{b.phone}</span>}
        </div>
        <div className="a-what">
          {b.date && (
            <p>
              <Icon name="cake" size={18} />
              <span>
                <strong>{short(b.date)}</strong> · {slotText(b)} · {b.guests} guests
                {b.eventType ? ` · ${b.eventType}` : ''}
                {b.patio ? ' · seasonal patios' : ''}
              </span>
            </p>
          )}
          <p className="a-money">
            <strong>{money(b.total)}</strong> estimated{b.dueNow ? ` · ${money(b.dueNow)} to reserve` : ''}
          </p>
        </div>
      </div>

      <div className="a-contact">
        <a className="a-btn" href={reply}>
          <Icon name="mail" size={16} /> Email
        </a>
        {tel && (
          <a className="a-btn" href={`tel:${tel}`}>
            <Icon name="phone" size={16} /> Call
          </a>
        )}
        {tel && (
          <a className="a-btn" href={`sms:${tel}`}>
            Text
          </a>
        )}
        <button type="button" className="a-btn a-btn--ghost" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? 'Less' : 'Details'}
        </button>
      </div>

      {open && (
        <div className="a-details">
          <dl>
            {b.date && (
              <>
                <dt>Event</dt>
                <dd>
                  {long(b.date)}, {slotText(b)}
                </dd>
              </>
            )}
            <dt>Received</dt>
            <dd>{stamp(b.createdAt)}</dd>
            <dt>Status changed</dt>
            <dd>{stamp(b.statusAt)}</dd>
            <dt>As sent</dt>
            <dd>{b.summary}</dd>
          </dl>
          {b.message && <p className="a-message">“{b.message}”</p>}
          <label className="field">
            <span>Private note</span>
            <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Deposit received, setup time, anything to remember…" />
          </label>
          <button type="button" className="a-btn" disabled={busy || note === b.note} onClick={() => update({ note })}>
            Save note
          </button>
        </div>
      )}

      {err && (
        <p className="form-error" role="alert">
          {err}
        </p>
      )}

      <div className="a-status">
        {confirmDelete ? (
          <div className="a-confirm">
            <span>Delete {b.ref} for good? It can’t be undone.</span>
            <button type="button" className="btn-primary a-delete" disabled={busy} onClick={remove}>
              Yes, delete
            </button>
            <button type="button" className="a-btn a-btn--ghost" onClick={() => setConfirmDelete(false)}>
              Cancel
            </button>
          </div>
        ) : confirmBook ? (
          <div className="a-confirm">
            <span>Mark as booked? These dates will show as booked on the site.</span>
            <button type="button" className="btn-primary" disabled={busy} onClick={() => update({ status: 'booked' })}>
              Yes, booked
            </button>
            <button type="button" className="a-btn a-btn--ghost" onClick={() => setConfirmBook(false)}>
              Cancel
            </button>
          </div>
        ) : (
          <>
            {b.status === 'new' && (
              <button type="button" className="a-btn" disabled={busy} onClick={() => update({ status: 'contacted' })}>
                Mark contacted
              </button>
            )}
            {b.status !== 'booked' && (
              <button type="button" className="btn-primary a-book" disabled={busy} onClick={() => setConfirmBook(true)}>
                Mark booked
              </button>
            )}
            {b.status !== 'declined' && b.status !== 'booked' && (
              <button type="button" className="a-btn a-btn--ghost" disabled={busy} onClick={() => update({ status: 'declined' })}>
                Decline
              </button>
            )}
            {(b.status === 'booked' || b.status === 'declined') && (
              <button type="button" className="a-btn a-btn--ghost" disabled={busy} onClick={() => update({ status: 'contacted' })}>
                {b.status === 'booked' ? 'Undo booked (frees the dates)' : 'Reopen'}
              </button>
            )}
            {b.status === 'declined' && (
              <button type="button" className="a-btn a-btn--ghost a-delete-btn" disabled={busy} onClick={() => setConfirmDelete(true)}>
                Delete
              </button>
            )}
          </>
        )}
      </div>
    </article>
  );
}
