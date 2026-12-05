// Checks that an open page moves to a new deploy without losing its place:
// open a sub-page with booking choices, scroll, publish a new build, bring the
// tab back into focus, and confirm the same URL and scroll on the new build.
// usage: node qa/update.mjs <base> <dist dir being served>
import { chromium, devices } from 'playwright';
import { writeFileSync, readFileSync } from 'node:fs';
const [base, dist] = process.argv.slice(2);
const b = await chromium.launch();
const p = await (await b.newContext({ ...devices['iPhone 13'] })).newPage();
const path = '/?type=venue&date=2027-03-10&slot=evening&hours=4&guests=30';
await p.goto(base + path);
await p.locator('.l-titlebar').waitFor();
await p.waitForTimeout(500);
await p.evaluate(() => window.scrollTo(0, 1800));
await p.waitForTimeout(300);
const before = await p.evaluate(() => ({ y: Math.round(scrollY), url: location.pathname + location.search }));
const old = JSON.parse(readFileSync(`${dist}/version.json`, 'utf8')).build;
writeFileSync(`${dist}/version.json`, JSON.stringify({ build: old + '-next' }));
try {
  const nav = p.waitForEvent('framenavigated', { timeout: 8000 });
  await p.evaluate(() => window.dispatchEvent(new Event('focus')));
  await nav;
  await p.waitForLoadState('networkidle');
  await p.waitForTimeout(900);
  const after = await p.evaluate(() => ({ y: Math.round(scrollY), url: location.pathname + location.search }));
  const ok = after.url === before.url && Math.abs(after.y - before.y) < 60;
  console.log(ok ? 'ok ' : 'FAIL', 'before', JSON.stringify(before), 'after', JSON.stringify(after));
  process.exitCode = ok ? 0 : 1;
} finally {
  writeFileSync(`${dist}/version.json`, JSON.stringify({ build: old }) + '\n');
  await b.close();
}
