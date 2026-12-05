// Booked dates, deep: every calendar (the site's date sheet on a phone, the
// desktop calendar, the booking page's Edit sheet) offers exactly what is
// free around booked evenings, mornings and full days; clashes are refused;
// the admin can't book over a booking; a page left open can't request a time
// booked meanwhile; cancelling frees it all. Requests are made through the
// bookings API, not the email form, so no email is sent, and each is declined
// and deleted at the end.
// usage: node qa/booked.mjs <base> [--live]   (--live: the real site, only when asked)
import { webkit, chromium, devices } from 'playwright';
try { process.loadEnvFile('.env'); } catch { /* none: local-admin */ }
const [base] = process.argv.slice(2);
if (!process.argv.includes('--live') && !/localhost|127\.0\.0\.1/.test(base)) throw new Error('qa/booked.mjs makes requests: pass --live to run it on the real site');
process.env.STONEHOUSE_ADMIN_USER ??= 'local-admin';
process.env.STONEHOUSE_ADMIN_PASSWORD ??= 'local-admin';
const KEY = `${process.env.STONEHOUSE_ADMIN_USER}:${process.env.STONEHOUSE_ADMIN_PASSWORD}`;
const API = `${base}/api/stonehouse`;
const NAME = 'TEST - calendar check';
const D = { evening: '2027-09-21', morning: '2027-09-22', full: '2027-09-23', both: '2027-09-21', clash: '2027-09-24', stale: '2027-09-28' };

let failed = 0;
const made = [];
const ok = (good, name, detail = '') => {
  if (!good) failed++;
  console.log(`${good ? '✅' : '❌'} ${name}${detail ? `  ${detail}` : ''}`);
};
async function step(name, fn) {
  try {
    ok(true, name, (await fn()) || '');
  } catch (e) {
    ok(false, name, String(e?.message || e).split('\n')[0]);
  }
}
const request = async (date, slot, extra = {}) => {
  const r = await fetch(`${API}/requests`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ kind: 'venue', name: NAME, email: 'test@example.com', date, slot, hours: slot === 'fullday' ? undefined : 3, guests: 10, total: 150, message: 'Calendar check, declined straight away.', ...extra }),
  });
  const body = await r.json();
  if (r.status === 201) made.push(body.ref);
  return { status: r.status, ref: body.ref, error: body.error };
};
const setStatus = async (ref, status) => {
  const r = await fetch(`${API}/admin/requests/${ref}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-key': KEY }, body: JSON.stringify({ status }) });
  return { status: r.status, error: (await r.json()).error };
};
const avail = async () => (await (await fetch(`${API}/availability`, { cache: 'no-store' })).json()).venue;
const label = (d) => new Date(d + 'T12:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

// what a calendar offers for a date: is the day pickable, and which times
async function offered(scope, page, date) {
  const day = scope.locator(`.cal-day[aria-label^="${label(date)}"]`);
  await day.scrollIntoViewIfNeeded();
  const dayOpen = !(await day.isDisabled());
  const status = (await day.getAttribute('aria-label')).split(',').slice(3).join(',').trim();
  if (!dayOpen) return { dayOpen, status, morning: false, evening: false, fullday: false };
  await day.click();
  await page.waitForTimeout(150);
  const slot = async (name) => {
    const b = scope.locator('.slot, .s-slot-grid button', { hasText: name }).first();
    return (await b.count()) ? !(await b.isDisabled()) : false;
  };
  return { dayOpen, status, morning: await slot('Morning'), evening: await slot('Evening'), fullday: await slot('Full day') };
}
const expect = (got, want) => {
  const bad = Object.entries(want).filter(([k, v]) => got[k] !== v).map(([k, v]) => `${k} ${got[k] ? 'open' : 'closed'} (want ${v ? 'open' : 'closed'})`);
  if (bad.length) throw new Error(bad.join(', ') + ` [${got.status}]`);
  return Object.entries(got).filter(([k]) => k !== 'status').map(([k, v]) => `${k} ${v ? '✓' : '✗'}`).join(' ');
};
const WANT = {
  [D.evening]: { dayOpen: true, morning: true, evening: false, fullday: false },
  [D.morning]: { dayOpen: true, morning: false, evening: true, fullday: false },
  [D.full]: { dayOpen: false },
};

// ---- book three days, one of each kind --------------------------------------
const A = await request(D.evening, 'evening');
const B = await request(D.morning, 'morning');
const C = await request(D.full, 'fullday');
await step('three requests made (evening, morning, full day)', async () => {
  if ([A, B, C].some((x) => x.status !== 201)) throw new Error([A, B, C].map((x) => x.status + ' ' + (x.error || '')).join(' / '));
  return [A, B, C].map((x) => x.ref).join(', ');
});
await step('requests alone close nothing (only booked ones do)', async () => {
  const v = await avail();
  if (v[D.evening] || v[D.morning] || v[D.full]) throw new Error(JSON.stringify(v));
});
await step('mark all three booked', async () => {
  const r = [await setStatus(A.ref, 'booked'), await setStatus(B.ref, 'booked'), await setStatus(C.ref, 'booked')];
  if (r.some((x) => x.status !== 200)) throw new Error(r.map((x) => x.status).join('/'));
});
await step('public calendar data: evening, morning, full day taken', async () => {
  const v = await avail();
  const got = `${v[D.evening]} | ${v[D.morning]} | ${v[D.full]}`;
  if (got !== 'evening | morning | fullday') throw new Error(got);
  return got;
});

// ---- every calendar, phone and desktop ---------------------------------------
for (const [name, engine, opts] of [
  ['iPhone (Safari engine)', webkit, devices['iPhone 13']],
  ['desktop (Chrome)', chromium, { viewport: { width: 1280, height: 860 } }],
]) {
  const b = await engine.launch();
  const p = await b.newPage(opts);
  const phone = name.startsWith('iPhone');
  // phones: the date sheet from the bottom bar; desktop: the page's calendar
  const open = async () => {
    await p.goto(`${base}/`);
    if (phone) {
      await p.locator('.l-bar .btn-primary').click();
      await p.locator('.sheet').waitFor();
      return p.locator('.sheet');
    }
    const cal = p.locator('#dates');
    await cal.scrollIntoViewIfNeeded();
    // page the two-month calendar to September 2027
    for (let i = 0; i < 14 && !(await cal.locator(`.cal-day[aria-label^="${label(D.full)}"]`).count()); i++) await cal.getByRole('button', { name: 'Next month' }).click();
    return cal;
  };
  for (const [date, want] of Object.entries(WANT))
    await step(`${name} ${phone ? 'date sheet' : 'calendar'}: ${date}`, async () => expect(await offered(await open(), p, date), want));
  // the booking page's own Edit sheet, for the full day
  await step(`${name} booking page Edit sheet: ${D.full} closed`, async () => {
    await p.goto(`${base}/book?type=venue&date=2027-09-30&slot=evening&hours=3&guests=10`);
    await p.getByRole('button', { name: /^Edit/ }).first().click();
    const sheet = p.locator('.sheet');
    await sheet.waitFor();
    return expect(await offered(sheet, p, D.full), { dayOpen: false });
  });
  // a booked time asked for by address: the booking page refuses it
  await step(`${name} booking page refuses a booked time from a link`, async () => {
    await p.goto(`${base}/book?type=venue&date=${D.evening}&slot=evening&hours=3&guests=10`);
    await p.getByLabel('Full name').waitFor();
    await p.getByLabel('Type of event').selectOption({ index: 1 });
    await p.getByLabel('Full name').fill(NAME);
    await p.getByLabel('Email').fill('test@example.com');
    await p.getByRole('button', { name: 'Request to book' }).click();
    await p.getByText(/no longer available|just booked/i).first().waitFor({ timeout: 8000 });
    if (/confirmed/.test(p.url())) throw new Error('it went through');
    return 'shows: ' + (await p.locator('.form-error').first().innerText());
  });
  await b.close();
}

// ---- clashes ----------------------------------------------------------------
await step('a guest request for the booked evening is refused', async () => {
  const r = await request(D.evening, 'evening');
  if (r.status !== 409) throw new Error(`got ${r.status}`);
  return r.error;
});
await step('a full-day request on a part-booked day is refused', async () => {
  const r = await request(D.evening, 'fullday');
  if (r.status !== 409) throw new Error(`got ${r.status}`);
});
await step('any request on a fully booked day is refused', async () => {
  const r = await request(D.full, 'morning');
  if (r.status !== 409) throw new Error(`got ${r.status}`);
});
await step('the free morning beside a booked evening can be booked; then the whole day closes', async () => {
  const r = await request(D.both, 'morning');
  if (r.status !== 201) throw new Error(`request ${r.status} ${r.error}`);
  const s = await setStatus(r.ref, 'booked');
  if (s.status !== 200) throw new Error(`booking ${s.status} ${s.error}`);
  const v = (await avail())[D.both] ?? [];
  if (!v.includes('morning') || !v.includes('evening')) throw new Error(JSON.stringify(v));
  const b = await chromium.launch();
  const p = await b.newPage(devices['Pixel 7']);
  await p.goto(`${base}/`);
  await p.locator('.l-bar .btn-primary').click();
  await p.locator('.sheet').waitFor();
  const got = await offered(p.locator('.sheet'), p, D.both);
  await b.close();
  const free = got.dayOpen && (got.morning || got.evening || got.fullday);
  if (free) throw new Error('something still pickable: ' + JSON.stringify(got));
  await setStatus(r.ref, 'declined');
  return `${JSON.stringify(v)}, nothing left to pick`;
});
await step('admin can’t book two requests that overlap', async () => {
  const x = await request(D.clash, 'evening');
  const y = await request(D.clash, 'fullday');
  if (x.status !== 201 || y.status !== 201) throw new Error('could not make the two requests');
  const first = await setStatus(x.ref, 'booked');
  const second = await setStatus(y.ref, 'booked');
  await setStatus(x.ref, 'declined');
  await setStatus(y.ref, 'declined');
  if (first.status !== 200) throw new Error('first ' + first.status);
  if (second.status !== 409) throw new Error('second got ' + second.status);
  return second.error;
});
await step('admin page shows that refusal to the owner', async () => {
  const x = await request(D.clash, 'evening');
  const y = await request(D.clash, 'morning');
  const z = await request(D.clash, 'fullday');
  await setStatus(x.ref, 'booked');
  const b = await webkit.launch();
  const p = await b.newPage(devices['iPhone 13']);
  await p.goto(`${base}/admin`);
  await p.getByLabel('Email', { exact: true }).fill(process.env.STONEHOUSE_ADMIN_USER);
  await p.getByLabel('Password').fill(process.env.STONEHOUSE_ADMIN_PASSWORD);
  await p.getByRole('button', { name: 'Sign in' }).click();
  await p.getByRole('button', { name: 'Sign out' }).waitFor();
  await p.getByPlaceholder('Search guests or request #').fill(z.ref);
  const card = p.locator('.a-card', { hasText: z.ref });
  await card.getByRole('button', { name: 'Mark booked' }).click();
  await card.getByRole('button', { name: 'Yes, booked' }).click();
  const msg = await card.locator('.form-error').innerText({ timeout: 8000 });
  await b.close();
  for (const r of [x, y, z]) await setStatus(r.ref, 'declined');
  if (!/overlap/i.test(msg)) throw new Error('shows: ' + msg);
  return msg;
});

// ---- a page left open while the time gets booked -----------------------------
await step('a page left open can’t request a time booked meanwhile (and nothing is sent)', async () => {
  const b = await webkit.launch();
  const p = await b.newPage(devices['iPhone 13']);
  await p.goto(`${base}/book?type=venue&date=${D.stale}&slot=evening&hours=3&guests=10`);
  await p.getByLabel('Full name').waitFor();
  await p.getByLabel('Type of event').selectOption({ index: 1 });
  await p.getByLabel('Full name').fill(NAME + ' (stale page)');
  await p.getByLabel('Email').fill('test@example.com');
  // meanwhile someone else's request for that evening is booked
  const other = await request(D.stale, 'evening');
  await setStatus(other.ref, 'booked');
  const sent = [];
  p.on('request', (r) => r.method() === 'POST' && sent.push(new URL(r.url()).pathname));
  await p.getByRole('button', { name: 'Request to book' }).click();
  const msg = await p.locator('.form-error').first().innerText({ timeout: 8000 });
  const url = p.url();
  await b.close();
  await setStatus(other.ref, 'declined');
  if (/confirmed/.test(url)) throw new Error('it went through');
  if (sent.length) throw new Error('it still posted: ' + sent.join(', '));
  return `"${msg}", nothing posted`;
});

// ---- cancel everything --------------------------------------------------------
await step('undo booked / decline frees every date', async () => {
  for (const ref of made) await setStatus(ref, 'declined');
  const v = await avail();
  const still = Object.values(D).filter((d) => v[d]);
  if (still.length) throw new Error('still taken: ' + still.join(', '));
  return `${made.length} test requests declined`;
});

// ---- deleting ------------------------------------------------------------------
const remove = async (ref) => {
  const r = await fetch(`${API}/admin/requests/${ref}/delete`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-key': KEY }, body: '{}' });
  return { status: r.status, error: (await r.json()).error };
};
const list = async () => (await (await fetch(`${API}/admin/requests`, { headers: { 'x-admin-key': KEY }, cache: 'no-store' })).json()).requests;
await step('a request that isn’t declined can’t be deleted', async () => {
  const r = await request(D.clash, 'morning');
  const del = await remove(r.ref);
  await setStatus(r.ref, 'declined');
  if (del.status !== 409) throw new Error(`got ${del.status}`);
  return del.error;
});
await step('wrong login can’t delete', async () => {
  const r = await fetch(`${API}/admin/requests/${made[0]}/delete`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-key': 'nobody:nothing' }, body: '{}' });
  if (r.status !== 401) throw new Error(`got ${r.status}`);
});
await step('Delete on the phone admin page: confirm, the card goes, the request is gone', async () => {
  const ref = made[0];
  const b = await webkit.launch();
  const p = await b.newPage(devices['iPhone 13']);
  await p.goto(`${base}/admin`);
  await p.getByLabel('Email', { exact: true }).fill(process.env.STONEHOUSE_ADMIN_USER);
  await p.getByLabel('Password').fill(process.env.STONEHOUSE_ADMIN_PASSWORD);
  await p.getByRole('button', { name: 'Sign in' }).click();
  await p.getByRole('button', { name: 'Sign out' }).waitFor();
  await p.locator('.a-tiles button', { hasText: 'All' }).click();
  await p.getByPlaceholder('Search guests or request #').fill(ref);
  const card = p.locator('.a-card', { hasText: ref });
  await card.getByRole('button', { name: 'Delete' }).click();
  await card.getByText('It can’t be undone').waitFor();
  await card.getByRole('button', { name: 'Yes, delete' }).click();
  await card.waitFor({ state: 'detached', timeout: 8000 });
  await b.close();
  if ((await list()).some((x) => x.ref === ref)) throw new Error('still stored');
  return ref;
});
await step('delete every test request', async () => {
  const mine = (await list()).filter((x) => x.name.startsWith(NAME));
  for (const x of mine) {
    if (x.status !== 'declined') await setStatus(x.ref, 'declined');
    const d = await remove(x.ref);
    if (d.status !== 200) throw new Error(`${x.ref}: ${d.status}`);
  }
  const left = (await list()).filter((x) => x.name.startsWith(NAME));
  if (left.length) throw new Error(`${left.length} left`);
  return `${mine.length} deleted, none left`;
});
console.log(`\nTEST REFS ${made.join(' ')}`);
console.log(failed ? `\n${failed} check(s) failed` : '\nBooked dates close on every calendar and open again when cancelled.');
process.exitCode = failed ? 1 : 0;
