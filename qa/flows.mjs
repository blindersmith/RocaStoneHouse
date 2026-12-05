// Every admin action, forwards and backwards, and the owner's email: sent once
// for each request, never for anything the admin does.
//
//   admin (iPhone in the Facebook browser, and a desktop), on test requests:
//     sign in (wrong password, any-case email, keep me signed in or not),
//     what a card shows, the private note, new → contacted → booked, Cancel
//     on the confirm, a clash refused, Undo booked, Decline, Reopen, booked
//     straight from declined, Delete (Cancel, then for good), a card left open
//     in another tab, a dropped connection, Refresh, the tile counts, sign out
//   the owner's email:
//     a request sends exactly one, after the record is saved, with only the
//     fields the Netlify form declares; a time booked meanwhile sends none;
//     the bookings store down still sends it; both down says so and sends none
//
// Locally the site is opened as if it were live (stonehouse.test, served from
// the local build), because a local page never sends the email at all: so the
// email is caught here and never leaves the machine.
// With --live, against the real site: exactly one real request goes through
// the booking page, so jfunk@tg-1.com gets one email, from "TEST - admin
// flow". Every other email is caught. Everything made is deleted at the end.
// usage: node qa/flows.mjs <base> [--live]
import { readFileSync } from 'node:fs';
import { chromium, webkit, devices } from 'playwright';
try { process.loadEnvFile('.env'); } catch { /* none: local-admin */ }

const [base] = process.argv.slice(2);
const live = process.argv.includes('--live');
const local = /localhost|127\.0\.0\.1/.test(base);
if (!live && !local) throw new Error('qa/flows.mjs makes requests: pass --live to run it on the real site (it sends one real email)');
const USER = process.env.STONEHOUSE_ADMIN_USER ?? 'local-admin';
const PASS = process.env.STONEHOUSE_ADMIN_PASSWORD ?? 'local-admin';
const KEY = `${USER}:${PASS}`;
const API = `${base}/api/stonehouse`;
const SITE = local ? 'http://stonehouse.test' : base; // what the browser thinks it is on
const NAME = 'TEST - admin flow';

let bad = 0;
const ok = (cond, what, why = '') => {
  if (!cond) bad++;
  console.log(`${cond ? '✅' : '❌'} ${what}${!cond && why ? '  ' + why : ''}`);
};
async function step(what, fn) {
  try {
    const r = await fn();
    ok(true, what + (r ? `  (${r})` : ''));
  } catch (e) {
    ok(false, what, String(e?.message || e).split('\n')[0]);
  }
}
const must = (cond, why) => {
  if (!cond) throw new Error(why);
};

// ── the bookings API, from here (never emails) ─────────────────────────────
const asked = async (date, slot, who) => {
  const r = await fetch(`${API}/requests`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ kind: 'venue', name: `${NAME} ${who}`, email: 'test@example.com', phone: '402-555-0100', date, slot, hours: slot === 'fullday' ? undefined : 3, guests: 12, eventType: 'Birthday party', total: 150, message: 'Admin flow check, deleted straight away.' }),
  });
  const body = await r.json();
  must(r.status === 201 && body.ref, `request not made: ${r.status} ${JSON.stringify(body)}`);
  return body.ref;
};
const admin = (path, body) =>
  fetch(`${API}/admin${path}`, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', 'x-admin-key': KEY }, body: body ? JSON.stringify(body) : undefined });
const all = async () => (await (await admin('/requests')).json()).requests;
const serverStatus = async (ref) => (await all()).find((x) => x.ref === ref)?.status ?? 'gone';
const taken = async (date) => (await (await fetch(`${API}/availability`)).json()).venue[date] ?? [];
async function cleanUp() {
  for (const x of (await all()).filter((x) => x.name.startsWith(NAME))) {
    if (x.status !== 'declined') await admin(`/requests/${x.ref}`, { status: 'declined' });
    await admin(`/requests/${x.ref}/delete`, {});
  }
}

// ── the browser: every request the page makes passes through here ─────────
// mode switches are per context: what the next request should meet
function watch(ctx) {
  const log = { emails: [], api: [], seq: 0, mode: { realEmail: false, apiDown: false, emailDown: false, hideBooked: false } };
  const site = new URL(SITE);
  // a photo still loading when its page closes has nowhere to go: ignore it
  ctx.route(
    () => true,
    (route) => pass(route).catch((e) => {
      if (!/closed/i.test(String(e?.message))) throw e;
    }),
  );
  return log;

  async function pass(route) {
    {
      const req = route.request();
      const u = new URL(req.url());
      if (u.host !== site.host) return route.continue();
      const m = log.mode;
      if (req.method() === 'POST' && u.pathname === '/') {
        const fields = Object.fromEntries(new URLSearchParams(req.postData() ?? ''));
        const e = { at: log.seq++, fields, status: 0 };
        log.emails.push(e);
        if (m.emailDown) return route.fulfill({ status: 500, body: 'down' });
        if (live && m.realEmail) {
          const r = await route.fetch();
          e.status = r.status();
          e.real = true;
          return route.fulfill({ response: r });
        }
        e.status = 200;
        return route.fulfill({ status: 200, contentType: 'text/html', body: 'caught' });
      }
      if (u.pathname.startsWith('/api/stonehouse/')) {
        log.api.push({ at: log.seq++, method: req.method(), path: u.pathname });
        if (m.apiDown && u.pathname === '/api/stonehouse/requests') return route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"unavailable"}' });
        if (m.hideBooked && u.pathname === '/api/stonehouse/availability') return route.fulfill({ status: 200, contentType: 'application/json', body: '{"venue":{}}' });
      }
      if (!local) return route.continue();
      const headers = { ...req.headers() };
      delete headers.host;
      const r = await route.fetch({ url: base + u.pathname + u.search, headers });
      return route.fulfill({ response: r });
    }
  }
}

const tap = async (loc) => {
  await loc.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await loc.click();
};
const shows = (loc, timeout = 10000) => loc.waitFor({ timeout }).then(() => true, () => false);

// ── one device: the whole admin, on its own dates ─────────────────────────
async function adminFlows(dev, browser, opts, day) {
  const ctx = await browser.newContext(opts);
  const log = watch(ctx);
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const card = (ref) => p.locator('.a-card', { hasText: ref });
  const btn = (ref, name) => card(ref).getByRole('button', { name, exact: true });
  const buttons = async (ref) => (await card(ref).locator('.a-status button').allInnerTexts()).map((s) => s.trim()).sort().join(' | ');
  const pill = async (ref, s) => must(await shows(card(ref).locator(`.a-pill--${s}`)), `card never showed ${s}`);
  const find = async (ref) => {
    await p.locator('.a-tile--all').click();
    await p.locator('.a-search input').fill(ref);
    must(await shows(card(ref)), `${ref} not on the desk`);
  };
  const signIn = async (page, email, keep) => {
    await page.goto(`${SITE}/admin`);
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('Password').fill(PASS);
    const box = page.getByLabel('Keep me signed in on this device');
    if ((await box.isChecked()) !== keep) await box.click();
    await page.getByRole('button', { name: 'Sign in' }).click();
    must(await shows(page.locator('.a-tiles')), 'the desk never opened');
  };

  const A = await asked(day, 'evening', `${dev} A`);
  const B = await asked(day, 'evening', `${dev} B`);
  console.log(`\n${dev}: ${A} and ${B}, both ${day} evening`);

  await step(`${dev}: a wrong password is refused`, async () => {
    await p.goto(`${SITE}/admin`);
    await p.getByLabel('Email', { exact: true }).fill(USER);
    await p.getByLabel('Password').fill(PASS + 'x');
    await p.getByRole('button', { name: 'Sign in' }).click();
    must(await shows(p.locator('.form-error', { hasText: 'didn’t work' })), 'no message');
    must((await p.locator('.a-tiles').count()) === 0, 'got in anyway');
  });
  await step(`${dev}: the email signs in however it's typed (capitals, spaces); not kept, a new tab asks again`, async () => {
    await signIn(p, `  ${USER.toUpperCase()} `, false);
    const p2 = await ctx.newPage();
    await p2.goto(`${SITE}/admin`);
    must(await shows(p2.getByRole('button', { name: 'Sign in' })), 'a new tab was signed in');
    await p2.close();
  });
  await step(`${dev}: sign out, then signed in and kept: a reload and a new tab stay signed in`, async () => {
    await p.getByRole('button', { name: /Sign out/ }).click();
    must(await shows(p.getByRole('button', { name: 'Sign in' })), 'still signed in');
    await signIn(p, USER, true);
    await p.reload();
    must(await shows(p.locator('.a-tiles')), 'a reload signed out');
    const p2 = await ctx.newPage();
    await p2.goto(`${SITE}/admin`);
    must(await shows(p2.locator('.a-tiles')), 'a new tab asked again');
    await p2.close();
  });

  await step(`${dev}: the card shows who, when, what and the price; Email, Call and Text are set up`, async () => {
    await find(A);
    const t = await card(A).innerText();
    for (const want of [`${NAME} ${dev} A`, 'test@example.com', '402-555-0100', '12 guests', 'Birthday party', '$150', 'New']) must(t.includes(want), `missing "${want}"`);
    const mail = decodeURIComponent(await card(A).locator('a[href^="mailto:"]').getAttribute('href'));
    must(mail.startsWith('mailto:test@example.com') && mail.includes(`request ${A}`), `Email: ${mail}`);
    must((await card(A).locator('a[href="tel:4025550100"]').count()) === 1, 'no Call');
    must((await card(A).locator('a[href="sms:4025550100"]').count()) === 1, 'no Text');
    await btn(A, 'Details').click();
    const d = await card(A).locator('.a-details').innerText();
    must(/Received/.test(d) && /Status changed/.test(d) && /As sent/.test(d) && d.includes('Admin flow check'), 'details incomplete');
  });
  await step(`${dev}: a private note saves and is still there after a reload`, async () => {
    const note = `deposit in ${dev}`;
    await card(A).locator('textarea').fill(note);
    await btn(A, 'Save note').click();
    must(await shows(card(A).getByRole('button', { name: 'Save note', exact: true, disabled: true })), 'never saved');
    must((await all()).find((x) => x.ref === A).note === note, 'not on the server');
    await p.reload();
    await find(A);
    await btn(A, 'Details').click();
    must((await card(A).locator('textarea').inputValue()) === note, 'gone after reload');
  });

  // forwards
  await step(`${dev}: New offers Mark contacted, Mark booked, Decline`, async () => {
    must((await buttons(A)) === 'Decline | Mark booked | Mark contacted', await buttons(A));
  });
  await step(`${dev}: Mark contacted → Contacted (on the server too)`, async () => {
    await tap(btn(A, 'Mark contacted'));
    await pill(A, 'contacted');
    must((await serverStatus(A)) === 'contacted', await serverStatus(A));
    must((await buttons(A)) === 'Decline | Mark booked', await buttons(A));
  });
  await step(`${dev}: Mark booked asks first; Cancel changes nothing`, async () => {
    await tap(btn(A, 'Mark booked'));
    must(await shows(card(A).getByText('Mark as booked? These dates will show as booked on the site.')), 'no confirm');
    await tap(btn(A, 'Cancel'));
    must((await buttons(A)) === 'Decline | Mark booked', await buttons(A));
    must((await serverStatus(A)) === 'contacted' && (await taken(day)).length === 0, 'it booked anyway');
  });
  await step(`${dev}: Yes, booked → Booked, the site's calendar closes that evening`, async () => {
    await tap(btn(A, 'Mark booked'));
    await tap(btn(A, 'Yes, booked'));
    await pill(A, 'booked');
    must((await serverStatus(A)) === 'booked', await serverStatus(A));
    must((await taken(day)).includes('evening'), `calendar: ${await taken(day)}`);
  });
  await step(`${dev}: a booked request can only be undone (no Decline, no Delete)`, async () => {
    must((await buttons(A)) === 'Undo booked (frees the dates)', await buttons(A));
  });
  await step(`${dev}: a second request for that evening can't be booked over it`, async () => {
    await find(B);
    await tap(btn(B, 'Mark booked'));
    await tap(btn(B, 'Yes, booked'));
    must(await shows(card(B).locator('.form-error', { hasText: `overlap ${A}` })), 'no overlap message');
    must((await serverStatus(B)) === 'new', await serverStatus(B));
  });

  // backwards
  await step(`${dev}: Undo booked → Contacted, the evening opens again`, async () => {
    await find(A);
    await tap(btn(A, 'Undo booked (frees the dates)'));
    await pill(A, 'contacted');
    must((await serverStatus(A)) === 'contacted', await serverStatus(A));
    must((await taken(day)).length === 0, `calendar: ${await taken(day)}`);
  });
  await step(`${dev}: now the other request can be booked, and undone`, async () => {
    await find(B);
    await tap(btn(B, 'Mark booked'));
    await tap(btn(B, 'Yes, booked'));
    await pill(B, 'booked');
    must((await taken(day)).includes('evening'), 'calendar open');
    await tap(btn(B, 'Undo booked (frees the dates)'));
    await pill(B, 'contacted');
    must((await taken(day)).length === 0, 'calendar still closed');
  });
  await step(`${dev}: Decline → Declined, offers Mark booked, Reopen, Delete`, async () => {
    await find(A);
    await tap(btn(A, 'Decline'));
    await pill(A, 'declined');
    must((await serverStatus(A)) === 'declined', await serverStatus(A));
    must((await buttons(A)) === 'Delete | Mark booked | Reopen', await buttons(A));
    must((await taken(day)).length === 0, 'calendar closed');
  });
  await step(`${dev}: Reopen → Contacted, then Decline again`, async () => {
    await tap(btn(A, 'Reopen'));
    await pill(A, 'contacted');
    must((await serverStatus(A)) === 'contacted', await serverStatus(A));
    await tap(btn(A, 'Decline'));
    await pill(A, 'declined');
  });
  await step(`${dev}: booked straight from Declined, then undone and declined`, async () => {
    await tap(btn(A, 'Mark booked'));
    await tap(btn(A, 'Yes, booked'));
    await pill(A, 'booked');
    must((await taken(day)).includes('evening'), 'calendar open');
    await tap(btn(A, 'Undo booked (frees the dates)'));
    await pill(A, 'contacted');
    await tap(btn(A, 'Decline'));
    await pill(A, 'declined');
    must((await taken(day)).length === 0, 'calendar closed');
  });
  await step(`${dev}: the note survived every status change`, async () => {
    must((await all()).find((x) => x.ref === A).note === `deposit in ${dev}`, 'note lost');
  });
  await step(`${dev}: the tiles count what the server holds`, async () => {
    await p.getByRole('button', { name: 'Refresh' }).click();
    const list = await all();
    for (const s of ['new', 'contacted', 'booked', 'declined']) {
      const want = String(list.filter((x) => x.status === s).length);
      must(await shows(p.locator(`.a-tile--${s} strong`, { hasText: new RegExp(`^${want}$`) })), `${s}: tile ${await p.locator(`.a-tile--${s} strong`).innerText()}, server ${want}`);
    }
    must(await shows(p.locator('.a-tile--all strong', { hasText: new RegExp(`^${list.length}$`) })), 'All');
  });

  // delete, and a tab left open on it
  const p2 = await ctx.newPage();
  p2.on('pageerror', (e) => errors.push(e.message));
  await p2.goto(`${SITE}/admin`);
  await p2.locator('.a-tile--all').click();
  await p2.locator('.a-search input').fill(A);
  await step(`${dev}: Delete asks first; Cancel keeps it`, async () => {
    await find(A);
    await tap(btn(A, 'Delete'));
    must(await shows(card(A).getByText(`Delete ${A} for good? It can’t be undone.`)), 'no confirm');
    await tap(btn(A, 'Cancel'));
    must((await serverStatus(A)) === 'declined', await serverStatus(A));
  });
  await step(`${dev}: Yes, delete → gone from the desk and the server, and after a reload`, async () => {
    await tap(btn(A, 'Delete'));
    await tap(btn(A, 'Yes, delete'));
    must(await card(A).waitFor({ state: 'detached', timeout: 10000 }).then(() => true, () => false), 'still on the desk');
    must((await serverStatus(A)) === 'gone', await serverStatus(A));
    await p.reload();
    await p.locator('.a-tile--all').click();
    await p.locator('.a-search input').fill(A);
    must(await shows(p.getByText('Nothing matches these filters.')), 'back after reload');
  });
  await step(`${dev}: a tab still showing the deleted request says so, and changes nothing`, async () => {
    const c = p2.locator('.a-card', { hasText: A });
    await c.getByRole('button', { name: 'Reopen', exact: true }).click();
    must(await shows(c.locator('.form-error', { hasText: 'no such request' })), 'no message');
    must((await serverStatus(A)) === 'gone', 'it came back');
  });
  await p2.close();
  await step(`${dev}: only a declined request can be deleted (the server refuses otherwise)`, async () => {
    const r = await admin(`/requests/${B}/delete`, {});
    must(r.status === 409, `HTTP ${r.status}`);
    must((await serverStatus(B)) === 'contacted', await serverStatus(B));
    await find(B);
    await tap(btn(B, 'Decline'));
    await pill(B, 'declined');
    await tap(btn(B, 'Delete'));
    await tap(btn(B, 'Yes, delete'));
    must(await card(B).waitFor({ state: 'detached', timeout: 10000 }).then(() => true, () => false), 'still there');
    must((await serverStatus(B)) === 'gone', await serverStatus(B));
  });

  // a request arriving while the desk is open, and a dropped connection
  const C = await asked(day, 'morning', `${dev} C`);
  await step(`${dev}: Refresh shows a request that arrived while the desk was open`, async () => {
    await p.locator('.a-search input').fill(C);
    must((await card(C).count()) === 0, 'there before Refresh');
    await p.getByRole('button', { name: 'Refresh' }).click();
    must(await shows(card(C)), 'Refresh missed it');
  });
  await step(`${dev}: a dropped connection says so and changes nothing; tapping again works`, async () => {
    await p.route('**/api/stonehouse/admin/requests/*', (r) => r.abort());
    await tap(btn(C, 'Mark contacted'));
    must(await shows(card(C).locator('.form-error', { hasText: 'Check the connection' })), 'no message');
    must((await serverStatus(C)) === 'new', await serverStatus(C));
    await p.unroute('**/api/stonehouse/admin/requests/*');
    await tap(btn(C, 'Mark contacted'));
    await pill(C, 'contacted');
    must((await card(C).locator('.form-error').count()) === 0, 'the old message stayed');
    await tap(btn(C, 'Decline'));
    await pill(C, 'declined');
    await tap(btn(C, 'Delete'));
    await tap(btn(C, 'Yes, delete'));
    must(await card(C).waitFor({ state: 'detached', timeout: 10000 }).then(() => true, () => false), 'still there');
  });
  await step(`${dev}: the desk fits the screen, sideways too`, async () => {
    const [sw, cw] = await p.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    must(sw === cw, `${sw} wide in ${cw}`);
  });
  await step(`${dev}: sign out stays signed out after a reload`, async () => {
    await p.getByRole('button', { name: /Sign out/ }).click();
    await p.reload();
    must(await shows(p.getByRole('button', { name: 'Sign in' })), 'signed in again');
  });
  ok(log.emails.length === 0, `${dev}: no email went out for anything the admin did`, `${log.emails.length} sent`);
  ok(errors.length === 0, `${dev}: no script errors`, errors.join(' | '));
  await ctx.close();
}

// ── the owner's email ──────────────────────────────────────────────────────
// the fields Netlify registers at deploy time, from the source: the page it
// serves has the form rewritten down to form-name
const declared = async () => {
  const html = readFileSync('index.html', 'utf8');
  const form = html.match(/<form name="booking-request"[\s\S]*?<\/form>/)?.[0] ?? '';
  return new Set([...form.matchAll(/name="([^"]+)"/g)].map((m) => m[1]));
};
async function request(p, date, who) {
  await p.goto(`${SITE}/book?type=venue&date=${date}&slot=evening&hours=4&guests=30`);
  await p.getByLabel('Full name').waitFor();
  await p.getByLabel('Type of event').selectOption({ index: 1 });
  await p.getByLabel('Full name').fill(`${NAME} ${who}`);
  await p.getByLabel('Email').fill('test@example.com');
  await p.getByLabel(/^Phone/).fill('402-555-0100');
}
const send = async (p) => {
  await p.getByRole('button', { name: 'Request to book' }).click();
  const done = await Promise.race([
    p.waitForURL(/\/confirmed\/SH-/, { timeout: 15000 }).then(() => 'sent'),
    p.locator('.form-error').waitFor({ timeout: 15000 }).then(() => 'refused'),
  ]).catch(() => 'nothing');
  return done;
};

async function emails(browser, opts, phoneOpts, day) {
  const form = await declared();
  console.log(`\nthe owner's email (the booking-request form declares: ${[...form].join(', ')})`);

  // the one real request: a phone in the Facebook browser, as most guests come
  const ctx = await (phoneOpts.browser).newContext(phoneOpts.opts);
  const log = watch(ctx);
  const p = await ctx.newPage();
  let ref = '';
  await step(`a request sends the owner exactly one email${live ? ' (a real one, to the inbox)' : ''}`, async () => {
    log.mode.realEmail = true;
    await request(p, day.real, '(the real email check)');
    must((await send(p)) === 'sent', 'no Request sent');
    ref = (await p.locator('.confirmed-ref strong').innerText()).trim();
    must(log.emails.length === 1, `${log.emails.length} emails`);
    must(log.emails[0].status === 200, `the form answered ${log.emails[0].status}`);
    return ref;
  });
  const e = log.emails[0]?.fields ?? {};
  await step('the email went after the record was saved', async () => {
    const saved = log.api.find((a) => a.method === 'POST' && a.path === '/api/stonehouse/requests');
    must(saved && saved.at < log.emails[0].at, 'record after email');
  });
  await step("the email carries the request: subject, number, event, price, who; every field is one the form declares", async () => {
    must(e['form-name'] === 'booking-request', e['form-name']);
    must(e.subject?.startsWith(`Event booking request ${ref}`), e.subject);
    must(e.request === ref, e.request);
    must(e.name === `${NAME} (the real email check)` && e.email === 'test@example.com' && e.phone === '402-555-0100', 'who');
    must(/TOTAL: \$/.test(e.total ?? ''), 'no total');
    must((e.event ?? '').length > 0 && (e.price ?? '').length > 0, 'no event or price');
    const extra = Object.keys(e).filter((k) => k !== 'form-name' && !form.has(k));
    must(extra.length === 0, `Netlify would drop: ${extra.join(', ')}`);
  });
  await step('the admin shows that request exactly as the email does', async () => {
    const r = (await all()).find((x) => x.ref === ref);
    must(r, 'not saved');
    must(r.status === 'new' && r.date === day.real && r.slot === 'evening' && r.guests === 30, JSON.stringify(r));
    must(e.total.includes(`TOTAL: $${r.total.toLocaleString('en-US')}`), `email ${e.total} vs admin ${r.total}`);
    must(r.email === e.email && r.phone === e.phone && r.name === e.name, 'contact differs');
  });
  await step("that request through the admin: contacted, booked (the evening closes), undone, declined, deleted", async () => {
    for (const s of ['contacted', 'booked']) must((await admin(`/requests/${ref}`, { status: s })).ok, s);
    must((await taken(day.real)).includes('evening'), 'not closed');
    for (const s of ['contacted', 'declined']) must((await admin(`/requests/${ref}`, { status: s })).ok, s);
    must((await taken(day.real)).length === 0, 'not opened');
    must((await admin(`/requests/${ref}/delete`, {})).ok, 'delete');
    must((await serverStatus(ref)) === 'gone', 'still there');
  });
  await ctx.close();

  // the rest are caught, never sent
  const c2 = await browser.newContext(opts);
  const l2 = watch(c2);
  const q = await c2.newPage();
  const n = () => l2.emails.length;
  await step('a time booked while the page was open: refused, no email, nothing saved', async () => {
    await request(q, day.stale, 'stale page');
    const other = await asked(day.stale, 'fullday', 'stale page (booked)');
    await admin(`/requests/${other}`, { status: 'booked' });
    const before = (await all()).length;
    must((await send(q)) === 'refused', 'it went through');
    must(n() === 0, `${n()} emails`);
    must((await all()).length === before, 'a record was made');
  });
  await step('the same, with the page sure it was free: the server refuses it, no email', async () => {
    l2.mode.hideBooked = true;
    await request(q, day.stale, 'stale page');
    const before = (await all()).length;
    must((await send(q)) === 'refused', 'it went through');
    must(await shows(q.locator('.form-error', { hasText: 'just booked by someone else' })), await q.locator('.form-error').innerText());
    must(n() === 0, `${n()} emails`);
    must((await all()).length === before, 'a record was made');
    l2.mode.hideBooked = false;
  });
  await step('the bookings store down: the email still goes, so the request is not lost', async () => {
    l2.mode.apiDown = true;
    await request(q, day.down, 'store down');
    must((await send(q)) === 'sent', 'no Request sent');
    must(n() === 1, `${n()} emails`);
    l2.mode.apiDown = false;
  });
  await step('the store and the email both down: says so, no Request sent', async () => {
    l2.mode.apiDown = true;
    l2.mode.emailDown = true;
    await request(q, day.down, 'both down');
    must((await send(q)) === 'refused', 'it claimed sent');
    must(!/confirmed/.test(q.url()), q.url());
    l2.mode.apiDown = false;
    l2.mode.emailDown = false;
  });
  await c2.close();
}

const fbIOS = ' [FBAN/FBIOS;FBAV/450.0.0.38.109;FBBV/1;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/17.4;FBSS/3;FBCR/;FBID/phone;FBLC/en_US;FBOP/5]';
const phone = { ...devices['iPhone 13'], userAgent: devices['iPhone 13'].userAgent + fbIOS, serviceWorkers: 'block' };
const desk = { viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' };
const wk = await webkit.launch();
const cr = await chromium.launch();
try {
  await cleanUp();
  // October 2027: inside the calendars' year ahead, nothing real booked
  await adminFlows('iPhone (Facebook)', wk, phone, '2027-10-05');
  await adminFlows('desktop', cr, desk, '2027-10-12');
  await emails(cr, desk, { browser: wk, opts: phone }, { real: '2027-10-19', stale: '2027-10-20', down: '2027-10-21' });
} finally {
  await step('every test request deleted', async () => {
    await cleanUp();
    const left = (await all()).filter((x) => x.name.startsWith(NAME));
    must(left.length === 0, `${left.length} left`);
  });
  await wk.close();
  await cr.close();
}
console.log(bad ? `\n${bad} check(s) failed` : '\nEvery admin action works both ways, and the email goes exactly when it should.');
process.exitCode = bad ? 1 : 0;
