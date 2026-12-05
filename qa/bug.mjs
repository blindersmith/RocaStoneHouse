// Presses the in-page bug button and waits for its report: checks the
// in-browser site check itself, on a phone and on a desktop. The button lives
// only on the admin page, so this signs in first, and the check must bring the
// owner back there, still signed in.
// usage: node qa/bug.mjs <base> [outDir]
import { chromium, webkit, devices } from 'playwright';
try { process.loadEnvFile('.env'); } catch { /* none: local-admin */ }
const [base, out = 'qa/out'] = process.argv.slice(2);
const USER = process.env.STONEHOUSE_ADMIN_USER ?? 'local-admin';
const PASS = process.env.STONEHOUSE_ADMIN_PASSWORD ?? 'local-admin';
// BROWSER=webkit runs it in the engine iPhone browsers use
const b = await (process.env.BROWSER === 'webkit' ? webkit : chromium).launch();
let bad = 0;
for (const [dev, opts] of [['phone', { ...devices['iPhone 13'] }], ['desktop', { viewport: { width: 1280, height: 860 } }]]) {
  const p = await (await b.newContext(opts)).newPage();
  // nowhere else has it
  for (const path of ['/', '/book']) {
    await p.goto(base + path);
    await p.waitForTimeout(400);
    if (await p.locator('.qa-bug').count()) {
      console.log(`${dev}: ❌ the bug button shows on ${path}; it belongs only on the admin page`);
      bad++;
    }
  }
  const start = '/admin';
  await p.goto(base + start);
  await p.getByLabel('Username').fill(USER);
  await p.getByLabel('Password').fill(PASS);
  await p.getByRole('button', { name: 'Sign in' }).click();
  await p.locator('.a-tiles').waitFor();
  await p.locator('.a-top .qa-bug').click();
  await p.locator('.qa-panel').waitFor();
  await p.waitForTimeout(4000);
  await p.screenshot({ path: `${out}/bug-${dev}-running.png` });
  await p.waitForFunction(() => document.querySelector('.qa-report') || 0, null, { timeout: 600000, polling: 1000 }).catch(() => {});
  await p.waitForTimeout(400);
  const after = await p.evaluate(() => ({ url: location.pathname.replace(/\/$/, ''), signedIn: !!document.querySelector('.a-tiles') }));
  await p.screenshot({ path: `${out}/bug-${dev}-report.png` });
  const head = await p.locator('.qa-sheet-head').innerText().catch(() => 'NO REPORT');
  const fails = await p.locator('.qa-fails .qa-row').allInnerTexts().catch(() => []);
  const back = after.url === '/stonehouse' + start && after.signedIn;
  console.log(`${dev}: ${head.replace(/\n/g, ' | ')}`);
  console.log(`${dev}: returned to ${after.url}${after.signedIn ? ', still signed in' : ', signed out'} ${back ? '✅' : '❌ expected the admin page, signed in'}`);
  for (const f of fails) console.log('   ❌ ' + f.replace(/\n/g, ' — '));
  if (!back || fails.length || head === 'NO REPORT') bad++;
}
await b.close();
process.exitCode = bad ? 1 : 0;
