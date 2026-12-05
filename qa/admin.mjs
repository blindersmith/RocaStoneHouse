// The whole booking journey, end to end, against a local server:
//   1. a guest books the event venue for a full day on the site (the Classic Listing, at /)
//   2. the site sends it (Netlify emails the owner once live; not locally)
//      and shows "Request sent" with every detail of the booking
//   3. the owner signs in to /admin, finds the request, marks it booked
//   4. the site's calendar now shows that day as booked
// Phone and desktop. Never point this at the live site: it creates bookings.
// usage: node qa/admin.mjs <base> [outDir]
import { chromium, devices } from 'playwright';
try { process.loadEnvFile('.env'); } catch { /* none: local-admin */ }

const [base, out = 'qa/out'] = process.argv.slice(2);
if (!/localhost|127\.0\.0\.1/.test(base)) throw new Error('qa/admin.mjs creates bookings: local servers only');
const USER = process.env.STONEHOUSE_ADMIN_USER ?? 'local-admin';
const PASS = process.env.STONEHOUSE_ADMIN_PASSWORD ?? 'local-admin';

let bad = 0;
const ok = (cond, what, why = '') => {
  if (!cond) bad++;
  console.log(`${cond ? '✅' : '❌'} ${what}${!cond && why ? '  ' + why : ''}`);
};
const tap = async (loc) => {
  await loc.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await loc.click();
};

const b = await chromium.launch();
for (const [dev, opts] of [
  ['phone', { ...devices['iPhone 13'] }],
  ['desktop', { viewport: { width: 1280, height: 900 } }],
]) {
  const p = await (await b.newContext(opts)).newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));

  // 1. book the venue for a full day (far enough out to be open)
  await p.goto(`${base}/`);
  const dates = p.locator('#dates');
  ok((await dates.locator('.seg button[data-kind]').count()) === 0, `${dev}: nothing to choose but the event venue (no stay toggle)`);
  // move a few months ahead, so each run books a fresh day
  for (let i = 0; i < (dev === 'phone' ? 3 : 5); i++) await tap(dates.locator('.cal-arrow[aria-label="Next month"]'));
  const open = () => dates.locator('.cal-day:not(:disabled):not(.is-partial)');
  await tap(open().nth(2));
  const dayLabel = await dates.locator('.cal-day.is-start').getAttribute('aria-label');
  await tap(dates.locator('.slot', { hasText: 'Evening' }));
  ok((await dates.getByText('3-hour minimum').count()) > 0, `${dev}: the evening asks for hours, 3-hour minimum`);
  await tap(dates.getByRole('button', { name: 'More hours' }));
  ok((await dates.locator('.counter output').first().innerText()) === '4', `${dev}: hours go up from the 3-hour minimum`);
  await tap(dates.locator('.slot', { hasText: 'Full day' }));
  const dayStart = dayLabel.split(',').slice(0, 3).join(',');
  await tap(dev === 'phone' ? p.locator('.l-bar .btn-primary') : p.locator('.l-reserve'));
  await p.waitForURL(/\/stonehouse\/book/);
  ok((await p.getByText('Party size', { exact: true }).count()) === 1 && (await p.getByText('Guests staying').count()) === 0, `${dev}: booking page asks the party size, nothing about staying`);
  await tap(p.getByRole('button', { name: 'Fewer party size' }));
  await tap(p.getByRole('button', { name: 'More party size' }));
  await tap(p.getByRole('button', { name: 'More party size' }));
  await p.getByLabel('Type of event').selectOption({ index: 1 });
  const name = `QA ${dev} ${Date.now().toString(36)}`;
  await p.getByLabel('Full name').fill(name);
  await p.getByLabel('Email').fill('qa@example.com');
  await p.getByLabel(/^Phone/).fill('402-555-0100');
  await p.getByRole('button', { name: 'Request to book' }).click();

  // 2. sent: the confirmation shows what went to the owner
  await p.waitForURL(/\/stonehouse\/confirmed\/SH-/);
  const ref = (await p.locator('.confirmed-ref strong').innerText()).trim();
  ok(/Request sent/.test(await p.locator('h1').innerText()), `${dev}: Request sent (${ref})`);
  ok((await p.locator('a[href^="mailto:"].send-go, .send-preview-toggle').count()) === 0, `${dev}: no email app step`);
  const card = await p.locator('.send-card').innerText();
  ok(!/Stay upstairs/i.test(card) && /Event downstairs[\s\S]*Full day[\s\S]*Guests\s*30[\s\S]*Your details[\s\S]*Estimated price/i.test(card), `${dev}: confirmation shows the event (full day, party of 30), details and price`, card.slice(0, 300));
  await p.screenshot({ path: `${out}/review-${dev}.png`, fullPage: true });

  // 3. the owner: the menu at the top right → Admin, sign in, find it, mark it booked
  await p.goto(`${base}/`);
  await p.locator('.l-menu-btn').click();
  await p.getByRole('menuitem', { name: 'Admin' }).click();
  await p.waitForURL(/\/stonehouse\/admin$/);
  ok(true, `${dev}: menu → Admin opens the admin page`);
  await p.getByLabel('Username').fill(USER);
  await p.getByLabel('Password').fill('wrong');
  await p.getByRole('button', { name: 'Sign in' }).click();
  ok(await p.locator('.form-error').waitFor({ timeout: 5000 }).then(() => true, () => false), `${dev}: a wrong password is refused`);
  await p.getByLabel('Password').fill(PASS);
  await p.getByRole('button', { name: 'Sign in' }).click();
  await p.locator('.a-tiles').waitFor();
  await p.locator('.a-search input').fill(ref);
  const cardEl = p.locator('.a-card', { hasText: ref });
  ok((await cardEl.count()) === 1, `${dev}: admin finds the request by its number`);
  ok((await cardEl.innerText()).includes(name), `${dev}: admin shows the guest`);
  ok(/30 guests/.test(await cardEl.innerText()), `${dev}: admin shows the party size`);
  await p.screenshot({ path: `${out}/admin-${dev}.png`, fullPage: true });
  // a status change saves to the server first: wait for the card to show it,
  // never count the instant the filter is tapped
  const shows = (loc) => loc.waitFor({ timeout: 8000 }).then(() => true, () => false);
  await tap(cardEl.getByRole('button', { name: 'Mark contacted' }));
  await p.locator('.a-tile--contacted').click();
  ok(await shows(p.locator('.a-card', { hasText: ref }).locator('.a-pill--contacted')), `${dev}: marked contacted, shows under Contacted`);
  await tap(p.locator('.a-card', { hasText: ref }).getByRole('button', { name: 'Mark booked' }));
  await tap(p.locator('.a-card', { hasText: ref }).getByRole('button', { name: 'Yes, booked' }));
  await p.locator('.a-tile--booked').click();
  ok(await shows(p.locator('.a-card', { hasText: ref }).locator('.a-pill--booked')), `${dev}: marked booked, shows under Booked`);
  // the same dates again can't be booked twice
  await p.reload();
  await p.locator('.a-tiles').waitFor();
  ok((await p.locator('.a-tile--booked strong').innerText()) !== '0', `${dev}: stays signed in after a reload`);

  // 4. the site's calendar shows that day as booked (an old stay link opens the event calendar)
  await p.goto(`${base}/?type=stay`);
  const d = p.locator('#dates');
  for (let i = 0; i < (dev === 'phone' ? 3 : 5); i++) await tap(d.locator('.cal-arrow[aria-label="Next month"]'));
  const cell = d.locator(`.cal-day[aria-label^="${dayStart}"]`);
  await cell.first().waitFor();
  ok((await cell.first().isDisabled()), `${dev}: the booked day is now unavailable on the calendar`, dayStart);
  ok(errors.length === 0, `${dev}: no script errors`, errors.join(' | '));
}
await b.close();
console.log(bad ? `\n${bad} check(s) failed` : '\nBooking, review, admin and calendar all work end to end.');
process.exitCode = bad ? 1 : 0;
