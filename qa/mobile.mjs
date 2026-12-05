// The site's whole journey at phone sizes, one screen at a time, for a person
// to look at: the listing, the menu, the date sheet, the booking page, Request
// sent, and the admin. Also fails on sideways scroll, controls under 16px and
// tap targets under 40px. Makes one local booking.
// usage: node qa/mobile.mjs <local base> [outDir] [widths e.g. 320,393]
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';
try { process.loadEnvFile('.env'); } catch { /* none: local-admin */ }

const [base, out = 'qa/out/mobile', widthsArg = '320,375,393,430'] = process.argv.slice(2);
if (!/localhost|127\.0\.0\.1/.test(base)) throw new Error('qa/mobile.mjs makes a booking: local servers only');
mkdirSync(out, { recursive: true });
const widths = widthsArg.split(',').map(Number);
let bad = 0;
const ok = (cond, what, why = '') => {
  if (!cond) bad++;
  console.log(`${cond ? '✅' : '❌'} ${what}${!cond && why ? '  ' + why : ''}`);
};

/** Problems a phone shows: sideways scroll, small form text, small tap targets. */
const audit = () =>
  (() => {
    const issues = [];
    const de = document.documentElement;
    if (de.scrollWidth > de.clientWidth) issues.push(`scrolls sideways (${de.scrollWidth} > ${de.clientWidth})`);
    for (const el of document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([hidden]), select, textarea'))
      if (el.offsetParent && parseFloat(getComputedStyle(el).fontSize) < 16) issues.push(`${el.tagName.toLowerCase()} ${el.name || el.type} at ${getComputedStyle(el).fontSize}`);
    for (const el of document.querySelectorAll('button, a[href], select, [role=menuitem]')) {
      const r = el.getBoundingClientRect();
      if (!r.width || !el.offsetParent || el.closest('[hidden], .cal-grid, .l-carousel-track, .lb-thumbs')) continue;
      if (getComputedStyle(el).display === 'inline' && el.closest('p, li, dd, small')) continue; // links in a sentence
      if (r.height < 40 && r.width < 40 && !el.matches('.cal-day')) issues.push(`small tap target "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 24)}" ${Math.round(r.width)}×${Math.round(r.height)}`);
    }
    return [...new Set(issues)].slice(0, 6);
  })();

/** Screens down a page, as a phone shows them, plus the audit. */
async function screens(p, name, w, max = 6) {
  const issues = await p.evaluate(audit);
  ok(!issues.length, `${w}px ${name}`, issues.join('; '));
  const h = await p.evaluate(() => document.documentElement.scrollHeight);
  const vh = p.viewportSize().height;
  for (let i = 0, y = 0; i < max && y < h; i++, y += vh - 80) {
    await p.evaluate((y) => window.scrollTo(0, y), y);
    await p.waitForTimeout(150);
    await p.screenshot({ path: `${out}/${w}-${name}-${i + 1}.png` });
  }
  await p.evaluate(() => window.scrollTo(0, 0));
}

const b = await chromium.launch();
for (const w of widths) {
  const ctx = await b.newContext({ ...devices['iPhone 13'], viewport: { width: w, height: w < 360 ? 640 : 780 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));

  await p.goto(`${base}/`);
  await p.waitForTimeout(500);
  await screens(p, 'listing', w, 12);

  await p.locator('.l-menu-btn').click();
  await p.screenshot({ path: `${out}/${w}-menu.png` });
  await p.keyboard.press('Escape');

  // an event in the date sheet: a day, the evening, one hour past the minimum
  await p.goto(`${base}/`);
  await p.locator('.l-bar .btn-primary').click();
  const sheet = p.locator('.sheet');
  await sheet.waitFor();
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${out}/${w}-sheet-1.png` });
  const days = sheet.locator('.cal-day:not(:disabled):visible');
  await days.nth(20).click();
  await p.waitForTimeout(200);
  await sheet.locator('.slot:not(:disabled)', { hasText: 'Evening' }).first().click();
  await sheet.getByRole('button', { name: 'More hours' }).click();
  await p.waitForTimeout(200);
  await p.screenshot({ path: `${out}/${w}-sheet-2.png` });
  ok(!(await p.evaluate(audit)).some((x) => x.includes('sideways')), `${w}px date sheet: no sideways scroll`);
  await sheet.locator('.btn-primary').last().click();

  await p.waitForURL(/\/book/);
  await p.waitForTimeout(400);
  await screens(p, 'book', w, 8);
  await p.getByLabel('Type of event').selectOption({ index: 1 });
  await p.getByLabel('Full name').fill('Jane Doe');
  await p.getByLabel('Email').fill('jane@example.com');
  await p.getByLabel(/^Phone/).fill('402-555-0100');
  await p.getByLabel(/Message/).fill('Can we come in at 7 to set up?');
  await p.getByRole('button', { name: 'Request to book' }).click();
  await p.waitForURL(/\/confirmed\//);
  await p.waitForTimeout(500);
  await screens(p, 'sent', w, 6);

  await p.goto(`${base}/admin`);
  await p.getByLabel('Email', { exact: true }).fill(process.env.STONEHOUSE_ADMIN_USER ?? 'local-admin');
  await p.getByLabel('Password').fill(process.env.STONEHOUSE_ADMIN_PASSWORD ?? 'local-admin');
  await p.getByRole('button', { name: 'Sign in' }).click();
  await p.locator('.a-card').first().waitFor();
  await p.locator('.a-card').first().getByRole('button', { name: 'Details' }).click();
  await screens(p, 'admin', w, 5);
  await p.evaluate(() => sessionStorage.clear());
  ok(!errors.length, `${w}px no script errors`, errors.join(' | '));
  await ctx.close();
}
await b.close();
console.log(bad ? `\n${bad} problem(s)` : `\nMobile looks clean at ${widths.join(', ')}px. Screens are in ${out}.`);
process.exitCode = bad ? 1 : 0;
