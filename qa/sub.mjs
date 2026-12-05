// Screenshots of every sheet, sub-page and overlay on the site, phone and
// desktop, for a person (or agent) to look at.
// usage: node qa/sub.mjs <base> <outDir>
import { chromium, devices } from 'playwright';
const [base, out] = process.argv.slice(2);
const b = await chromium.launch();
for (const [dev, opts] of [['p', { ...devices['iPhone 13'] }], ['d', { viewport: { width: 1280, height: 860 } }]]) {
  const ctx = await b.newContext(opts);
  const p = await ctx.newPage();
  const shot = (n) => p.screenshot({ path: `${out}/${dev}-${n}.png` });
  const q = 'type=venue&date=2027-03-10&slot=evening&hours=4&guests=30';
  // the booking page, and its Edit sheet
  await p.goto(`${base}/book?${q}`); await p.waitForTimeout(800); await shot('book');
  await p.locator('.lb-row .l-link').first().click(); await p.locator('.sheet').waitFor(); await p.waitForTimeout(500); await shot('book-edit-sheet');
  await p.keyboard.press('Escape');
  // the phone's date sheet, from the pinned bar
  await p.goto(`${base}/`); await p.waitForTimeout(500);
  if (dev === 'p') { await p.locator('.l-bar .btn-primary').click(); await p.waitForTimeout(500); await shot('dates-sheet'); await p.keyboard.press('Escape'); }
  // the header menu
  await p.goto(`${base}/`); await p.locator('.l-menu-btn').click(); await p.waitForTimeout(300); await shot('menu');
  await p.keyboard.press('Escape');
  // a confirmation page
  await p.goto(`${base}/book?${q}`);
  await p.getByLabel('Type of event').selectOption({ index: 1 });
  await p.getByLabel('Full name').fill('Test Guest'); await p.getByLabel('Email').fill('t@example.com');
  await p.getByRole('button', { name: 'Request to book' }).click(); await p.waitForURL(/confirmed/); await p.waitForTimeout(500); await shot('confirmed');
  // the photo viewer
  await p.goto(`${base}/`); await p.locator('button.photo--btn:visible').first().click(); await p.waitForTimeout(700); await shot('lightbox');
  await ctx.close();
}
await b.close(); console.log('done');
