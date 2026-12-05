// Every calendar on the site shows confirmed event bookings in the right place.
// Books three event requests through the API (no email goes out: that's the
// page's job, not the API's), marks them booked in the admin API, then reads
// every calendar, phone and desktop: the site's own (inline, the phone date
// sheet, the booking page's Edit sheet).
// Then declines them all and checks the dates are open again.
//   Sat Sep 18, 2027, evening    (other times stay open)
//   Sat Sep 25, 2027, full day   (the whole day closes)
//   Sat Oct 2, 2027, morning     (other times stay open)
// (September/October: the admin suite books its own days earlier in the year)
// The site books the venue only (the upstairs is on Airbnb), so the API must
// refuse a stay.
// usage: node qa/calendars.mjs <base> [--live]   (--live: the real site, only when asked)
import { chromium, devices } from 'playwright';
try { process.loadEnvFile('.env'); } catch { /* none: local-admin */ }

const [base] = process.argv.slice(2);
const live = process.argv.includes('--live');
if (!live && !/localhost|127\.0\.0\.1/.test(base)) throw new Error('qa/calendars.mjs books dates: pass --live to run it on the real site');
const api = new URL(base).origin + '/api/stonehouse';
const KEY = `${process.env.STONEHOUSE_ADMIN_USER ?? 'local-admin'}:${process.env.STONEHOUSE_ADMIN_PASSWORD ?? 'local-admin'}`;

let bad = 0;
const ok = (cond, what, why = '') => {
  if (!cond) bad++;
  console.log(`${cond ? '✅' : '❌'} ${what}${!cond && why ? '  ' + why : ''}`);
};
const tap = async (loc) => {
  await loc.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await loc.click();
};

// ---- the bookings ----------------------------------------------------------
const who = { name: 'Calendar check (test)', email: 'test@example.com', phone: '402-555-0100', message: 'Automated calendar check. Please ignore.' };
const requests = [
  { kind: 'venue', date: '2027-09-18', slot: 'evening', hours: 4, guests: 30, eventType: 'Birthday party' },
  { kind: 'venue', date: '2027-09-25', slot: 'fullday', guests: 60, eventType: 'Wedding reception' },
  { kind: 'venue', date: '2027-10-02', slot: 'morning', hours: 3, guests: 40, eventType: 'Family reunion' },
];
async function admin(ref, status) {
  const r = await fetch(`${api}/admin/requests/${ref}`, { method: 'POST', headers: { 'x-admin-key': KEY, 'content-type': 'application/json' }, body: JSON.stringify({ status }) });
  return r.status;
}

// What every calendar must say once those are booked.
const VENUE = {
  'Friday, September 10, 2027': ['available'],
  'Saturday, September 18, 2027': ['some times available', { Morning: true, Evening: false, 'Full day': false }],
  'Saturday, September 25, 2027': ['unavailable'],
  'Saturday, October 2, 2027': ['some times available', { Morning: false, Evening: true, 'Full day': false }],
};

// ---- every place a calendar appears ----------------------------------------
const kindBtn = (scope, kind) => scope.locator(`.seg button[data-kind="${kind}"]:visible`).first();
/** Picks what's booked when there's a choice; the site books events only, so usually there's none. */
const choose = async (scope, kind) => {
  if (await scope.locator('.seg button[data-kind]:visible').count()) await tap(kindBtn(scope, kind));
};
const places = {
  'site, on the page': async (p, kind) => (await p.goto(`${base}/?type=${kind}`), p.locator('#dates')),
  'site, phone date sheet': async (p, kind, mobile) => {
    if (!mobile) return null;
    await p.goto(`${base}/?type=${kind}`);
    await tap(p.locator('.l-bar .btn-primary'));
    return p.locator('.sheet');
  },
  'site, booking page Edit': async (p, kind) => {
    await p.goto(`${base}/book?type=${kind}`);
    await tap(p.locator('.lb-row .l-link').first());
    return p.locator('.sheet');
  },
};

/** The visible day button for a date. A paged calendar steps months with its
 *  arrows; a stacked one (the phone-style date sheet) lists its months, so
 *  the day is already there to scroll to, or out of its range. */
async function day(scope, label) {
  const btn = scope.locator(`.cal-day[aria-label^="${label},"]:visible`).first();
  const next = scope.locator('.cal-arrow[aria-label="Next month"]:visible').first();
  for (let i = 0; i < 14 && !(await btn.count()) && (await next.count()) && (await next.isEnabled()); i++) await tap(next);
  return btn;
}
const status = async (btn) => (await btn.getAttribute('aria-label')).split(', ').slice(3).join(', ').replace(/, peak date.*$/, '');

/** Reads one calendar, returns what differs from what's expected. */
async function read(p, place, kind, mobile, want) {
  const scope = await places[place](p, kind, mobile);
  if (!scope) return null;
  await p.waitForTimeout(400); // booked dates arrive a moment after the page paints
  const wrong = [];
  for (const [label, w] of Object.entries(want)) {
    const [expect, slots] = Array.isArray(w) ? w : [w];
    const btn = await day(scope, label);
    if (!(await btn.count())) {
      wrong.push(`${label}: not found`);
      continue;
    }
    const got = await status(btn);
    if (!got.startsWith(expect)) wrong.push(`${label}: "${got}", want "${expect}"`);
    if (slots && !(await btn.isDisabled())) {
      await tap(btn);
      for (const [name, open] of Object.entries(slots)) {
        const s = scope.locator('.slot:visible, .s-slot-grid button:visible', { hasText: name }).first();
        if (!(await s.count())) wrong.push(`${label} ${name}: no slot button`);
        else if ((await s.isDisabled()) === open) wrong.push(`${label} ${name}: ${open ? 'closed, should be open' : 'open, should be taken'}`);
      }
    }
  }
  return wrong;
}

async function sweep(title, wantVenue) {
  console.log(`\n── ${title} ──`);
  const b = await chromium.launch();
  for (const [dev, opts] of [['phone', { ...devices['iPhone 13'] }], ['desktop', { viewport: { width: 1280, height: 900 } }]]) {
    const p = await (await b.newContext(opts)).newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    for (const place of Object.keys(places))
      for (const [kind, want] of [['venue', wantVenue]]) {
        let wrong;
        try {
          wrong = await read(p, place, kind, dev === 'phone', want);
        } catch (e) {
          wrong = [String(e.message).split('\n')[0]];
        }
        if (wrong) ok(!wrong.length, `${dev} · ${place} · event calendar`, wrong.join('; '));
      }
    ok(!errors.length, `${dev} · no script errors`, errors.join(' | '));
  }
  await b.close();
}

// ---- run --------------------------------------------------------------------
const before = await (await fetch(`${api}/availability`, { cache: 'no-store' })).json();
if (/2027-(09|10)/.test(JSON.stringify(before))) throw new Error('September/October 2027 already has bookings here; pick other dates: ' + JSON.stringify(before));

console.log('── booking ──');
const refs = [];
for (const r of requests) {
  const res = await fetch(`${api}/requests`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...r, ...who, summary: 'calendar check' }) });
  const { ref } = await res.json();
  refs.push(ref);
  ok(res.status === 201 && (await admin(ref, 'booked')) === 200, `event (${r.slot}) ${ref} requested and marked booked`);
}
for (const kind of ['stay', 'both']) {
  const res = await fetch(`${api}/requests`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind, checkin: '2027-09-10', checkout: '2027-09-12', date: '2027-09-10', slot: 'evening', guests: 2, ...who, summary: 'calendar check' }) });
  ok(res.status === 400, `server refuses a ${kind === 'both' ? 'stay + event' : 'stay'} request (the upstairs is on Airbnb)`, String(res.status));
}
const a = await (await fetch(`${api}/availability`, { cache: 'no-store' })).json();
// only this check's dates: other suites in the same run book earlier ones
const ours = (d) => /^2027-(09|10)/.test(d);
ok(!('stays' in a), 'server: availability lists event slots only, no stays', JSON.stringify(Object.keys(a)));
ok(JSON.stringify(a.venue['2027-09-18']) === '["evening"]' && JSON.stringify(a.venue['2027-09-25']) === '["fullday"]' && JSON.stringify(a.venue['2027-10-02']) === '["morning"]' && Object.keys(a.venue).filter(ours).length === 3, 'server: 3 event slots booked', JSON.stringify(a.venue));

try {
  await sweep('every calendar, with the bookings confirmed', VENUE);
} finally {
  console.log('\n── cancelling ──');
  for (const ref of refs) ok((await admin(ref, 'declined')) === 200, `${ref} declined`);
}
const after = await (await fetch(`${api}/availability`, { cache: 'no-store' })).json();
ok(!/2027-(09|10)/.test(JSON.stringify(after)), 'server: September/October 2027 free again', JSON.stringify(after));
await sweep('every calendar, after cancelling', Object.fromEntries(Object.keys(VENUE).map((d) => [d, ['available']])));

console.log(bad ? `\n${bad} check(s) failed` : '\nEvery calendar shows confirmed events in the right place, and frees them when cancelled.');
process.exitCode = bad ? 1 : 0;
