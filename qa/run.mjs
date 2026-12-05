// The whole check: build, serve the build, then
//   1. deep.mjs  every click, link and booking flow on the site, phone + desktop
//   2. shot.mjs  every page at 320, 393, 768 and 1280: no sideways scroll, no
//                form control under 16px, no console errors; full-page screenshots
//   3. sub.mjs   screenshots of every sheet, menu and sub-page
//   4. bug.mjs   presses the in-page bug button on a phone and a desktop and
//                reads its report
//   5. update.mjs an open page picks up a new deploy without losing its place
//   6. admin.mjs  a booking reaches the admin page, is marked booked, and the
//                 site's calendar then shows those dates taken
//   7. calendars.mjs every calendar (site, date sheet, Edit sheet)
//                 shows booked stays and event slots, and frees them on cancel
//   8. mobile.mjs the whole journey at 320, 375, 393 and 430px, one screen at a time
//   9. booked.mjs booked evenings, mornings and full days on every calendar;
//                 clashes refused; a page left open can't take a booked time
//  10. flows.mjs  every admin action forwards and backwards (phone in the
//                 Facebook browser, desktop); the owner's email sent once per
//                 request, never for an admin action
// Screenshots land in qa/out/ for a person (or agent) to look at.
// usage: npm run qa            (or: npm run qa -- --no-build)
import { spawn, execSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// the admin login, from .env when there is one (kept out of git)
try {
  process.loadEnvFile('.env');
} catch {
  /* none: the suites fall back to local-admin */
}

const port = await new Promise((res) => {
  const s = createServer().listen(0, () => {
    const p = s.address().port;
    s.close(() => res(p));
  });
});
const base = `http://localhost:${port}`;
const run = (cmd) => execSync(cmd, { stdio: 'inherit' });

if (!process.argv.includes('--no-build')) run('npm run build');
rmSync('qa/out', { recursive: true, force: true });
for (const d of ['qa/out/pages', 'qa/out/sub']) mkdirSync(d, { recursive: true });

// bookings the checks make go to a throwaway file, never .local/bookings.json
const data = join(tmpdir(), `stonehouse-qa-${port}.json`);
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(port), '--strictPort'], { stdio: 'ignore', env: { ...process.env, STONEHOUSE_DATA: data } });
let failed = false;
try {
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(base + '/')).ok) break;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  const pages = ['/', '/book?type=venue&date=2027-03-10&slot=evening&hours=4&guests=30', '/admin'].join(',');
  for (const [name, cmd] of [
    ['deep', `node qa/deep.mjs ${base}`],
    ['pages', `node qa/shot.mjs ${base} qa/out/pages "${pages}" 320,393,768,1280`],
    ['sub-pages', `node qa/sub.mjs ${base} qa/out/sub`],
    ['bug button (the in-browser check, phone + desktop)', `node qa/bug.mjs ${base} qa/out`],
    ['update in place', `node qa/update.mjs ${base} dist`],
    ['booking → admin → calendar (phone + desktop)', `node qa/admin.mjs ${base} qa/out`],
    ['every calendar shows confirmed events', `node qa/calendars.mjs ${base}`],
    ['phone sizes 320–430: the whole journey', `node qa/mobile.mjs ${base} qa/out/mobile`],
    ['booked dates close every calendar, and open again', `node qa/booked.mjs ${base}`],
    ['every admin action both ways, and the owner email', `node qa/flows.mjs ${base}`],
  ]) {
    console.log(`\n── ${name} ──`);
    try {
      run(cmd);
      console.log(`SUITE PASSED: ${name}`);
    } catch {
      failed = true;
      console.log(`SUITE FAILED: ${name}`);
    }
  }
} finally {
  server.kill();
  rmSync(data, { force: true });
}
console.log(failed ? '\nQA FAILED: see above' : '\nQA passed. Now look at the screenshots in qa/out/ (see REVIEW.md).');
process.exit(failed ? 1 : 0);
