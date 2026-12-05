// Deep click-through of the site, phone and desktop.
// usage: node qa/deep.mjs <base e.g. http://localhost:4318>


import { chromium, devices } from 'playwright';

const base = process.argv[2];
const results = [];
// each result prints the moment it's known, so a run can be watched live
const ok = (name) => {
  results.push(['ok', name]);
  console.log(`✅ ${name}`);
};
const bad = (name, e) => {
  const why = String(e?.message || e).split('\n')[0];
  results.push(['FAIL', name, why]);
  console.log(`❌ ${name}  ${why}`);
};
async function step(name, fn) {
  try {
    await fn();
    ok(name);
  } catch (e) {
    bad(name, e);
  }
}

async function noOverflow(p) {
  const r = await p.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  if (r[0] !== r[1]) throw new Error(`sideways scroll ${r[0]} > ${r[1]}`);
}

/** Taps like a person: the target is centered on screen first, so pinned
 *  bars at the top or bottom never cover it. */
async function tap(loc) {
  await loc.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await loc.click();
}

async function pickVenue(scope) {
  await scope.locator('.cal-day').first().waitFor();
  await tap(scope.locator('.cal-day:not(:disabled)').first());
}
let patioPicked = false;
async function pickSlot(scope) {
  const s = scope.locator('.slot:not(:disabled), .s-slot-grid button:not(:disabled)').first();
  await tap(s);
  // mornings and evenings are by the hour: add one past the 3-hour minimum
  const more = scope.getByRole('button', { name: 'More hours' });
  if (await more.count()) await tap(more.first());
  // add the patio when it's offered (spring to fall), so its charge is exercised
  patioPicked = false;
  const patio = scope.locator('.patio input');
  if ((await patio.count()) && (await patio.first().isVisible())) {
    await patio.first().check();
    patioPicked = true;
  }
}
async function contact(scope) {
  await scope.getByLabel('Full name').fill('Test Guest');
  await scope.getByLabel('Email').fill('test@example.com');
}
async function confirmed(p) {
  await p.waitForURL(/\/confirmed\/SH-/, { timeout: 8000 });
  if (!/Request sent/.test(await p.locator('.confirmed h1').innerText())) throw new Error('no "Request sent" heading');
  const card = await p.locator('.send-card').innerText();
  if (!/\$\d/.test(card)) throw new Error('no total on confirmation: ' + card);
  if (patioPicked && !/Seasonal patios\s*Yes/i.test(card)) throw new Error('patio added but missing from confirmation: ' + card);
  patioPicked = false;
  await p.locator('.confirmed > .btn-secondary').click();
  await p.waitForURL((u) => u.pathname === '/');
}

/** Fills in a date and a time block inside a scope. */
async function pickFor(scope) {
  await pickVenue(scope);
  return pickSlot(scope);
}

async function bookEvent(p, mobile) {
    await p.goto(`${base}/`);
    const dates = p.locator('#dates');
    await pickFor(dates);
    if (mobile) await tap(p.locator('.l-bar .btn-primary'));
    else await tap(p.locator('.l-reserve'));
    await p.waitForURL(/\/book/);
    await p.getByLabel('Type of event').selectOption({ index: 1 });
    await contact(p);
    await p.getByRole('button', { name: 'Request to book' }).click();
    await confirmed(p);
}
// copy of src/qa/checks.ts seeThrough (keep in step), run inside the page
const seeThroughSrc = "function seeThrough(win) {\n  const doc = win.document;\n  const issues = new Set();\n  const start = win.scrollY;\n  const solid = (el) => {\n    const cs = win.getComputedStyle(el);\n    const m = cs.backgroundColor.match(/[\\d.]+/g);\n    const alpha = m ? (m.length > 3 ? Number(m[3]) : 1) : 0;\n    return alpha >= 0.85 || cs.backgroundImage !== 'none' || el.tagName === 'IMG' || el.tagName === 'IFRAME';\n  };\n  const hasContent = (el) => el.tagName === 'IMG' || [...el.childNodes].some((n) => n.nodeType === 3 && (n.textContent || '').trim() !== '');\n  const name = (el) => el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\\s+/).join('.') : '');\n  const pinned = [...doc.querySelectorAll('body *')].filter((el) => {\n    const cs = win.getComputedStyle(el);\n    return (cs.position === 'sticky' || cs.position === 'fixed') && el.getClientRects().length > 0 && cs.visibility !== 'hidden' && !el.closest('.qa-panel, .qa-report, .qa-ring');\n  });\n  const H = doc.documentElement.scrollHeight;\n  // small steps: a thin line of text can slip between bigger ones\n  for (let y = 0; y < H; y += 60) {\n    win.scrollTo(0, y);\n    for (const el of pinned) {\n      const r = el.getBoundingClientRect();\n      if (r.width < 8 || r.height < 8 || r.bottom <= 0 || r.top >= win.innerHeight) continue;\n      const pts = [];\n      for (const fx of [0.1, 0.3, 0.5, 0.7, 0.9]) for (const fy of [0.1, 0.3, 0.5, 0.7, 0.9]) pts.push([fx, fy]);\n      for (const [fx, fy] of pts) {\n        const x = r.left + r.width * fx;\n        const py = r.top + r.height * fy;\n        if (x < 0 || py < 0 || x >= win.innerWidth || py >= win.innerHeight) continue;\n        const stack = doc.elementsFromPoint(x, py);\n        const i = stack.indexOf(el);\n        if (i < 0) continue; // something else is on top here\n        if (stack.slice(0, i + 1).some(solid)) continue; // covered at this point\n        const under = stack.slice(i + 1).find((u) => !u.contains(el) && hasContent(u));\n        if (under) issues.add(`${name(el)} lets \u201c${(under.textContent || under.tagName).trim().slice(0, 30)}\u201d show through`);\n      }\n    }\n  }\n  win.scrollTo(0, start);\n  return [...issues];\n}\n";
const SEE_THROUGH = `(() => { ${seeThroughSrc} return seeThrough(window); })()`;
const browser = await chromium.launch();
for (const mobile of [true, false]) {
  const dev = mobile ? 'phone' : 'desktop';
  const ctx = await browser.newContext(mobile ? { ...devices['iPhone 13'] } : { viewport: { width: 1280, height: 860 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/maps|google/i.test(m.text()) && errors.push(m.text()));

  {
    await step(`${dev} site: loads, no sideways scroll`, async () => {
      await p.goto(`${base}/`);
      await p.waitForSelector('.variant');
      await noOverflow(p);
    });
    await step(`${dev} site: shows the current rate card, peak dates and payments`, async () => {
      const r = await p.evaluate(() => {
        const t = document.querySelector('.variant')?.textContent ?? '';
        const need = ['Event rates', '$50', '$60', '$75', '$100', '$125', '$300', '$500', '$2,000', '/hr', '3-hour minimum', 'Wedding Weekend Package', 'Peak dates', 'February 13th', 'April through October', 'Venmo', '100+', 'Up to 50', 'seasonal', 'Airbnb', 'Stonehouse in Roca NE', 'Jeff & Anne', '(402) 417-3377', 'jfunk@tg-1.com'];
        const gone = ['Nightly rates', 'Where you’ll sleep', 'Planning both?', 'King bed', '$140'];
        return { missing: need.filter((n) => !t.includes(n)), left: gone.filter((n) => t.includes(n)), tables: document.querySelectorAll('.variant .c-rates table').length };
      });
      if (r.missing.length || r.left.length || r.tables !== 1) throw new Error(`missing ${r.missing.join(', ')}; still shows ${r.left.join(', ')}; ${r.tables} rate tables`);
    });
    await step(`${dev} site: shows only the owner's photos, and every one loads`, async () => {
      const r = await p.evaluate(async () => {
        const keys = ['owners', 'front', 'exterior', 'venue', 'venue-bar', 'venue-counter', 'patio', 'patio-night', 'side-patio', 'great-room'];
        const urls = new Set();
        const stray = [];
        for (const img of document.querySelectorAll('.variant img')) {
          const all = [img.getAttribute('src') || '', ...(img.getAttribute('srcset') || '').split(',').map((x) => x.trim().split(' ')[0])].filter(Boolean);
          for (const u of all) {
            const m = u.match(/\/photos\/([a-z-]+?)-(?:480|960|1600|og)\.(?:webp|jpg)$/);
            if (!m || !keys.includes(m[1])) stray.push(u.split('/').pop());
            else urls.add(u);
          }
        }
        const bad = [];
        await Promise.all([...urls].map(async (u) => { const r = await fetch(u); if (!r.ok) bad.push(u); }));
        return { stray, bad, n: urls.size };
      });
      if (r.stray.length) throw new Error('photos that are not the owner\'s: ' + r.stray.slice(0, 4).join(', '));
      if (r.bad.length) throw new Error('photos that do not load: ' + r.bad.slice(0, 4).join(', '));
    });
    await step(`${dev} site: nothing shows through pinned or floating parts`, async () => {
      const issues = await p.evaluate(SEE_THROUGH);
      if (issues.length) throw new Error(issues.slice(0, 3).join('; '));
    });
    if (!mobile)
      await step(`${dev} site: wedding package sits under the reserve card and follows the page`, async () => {
        const measure = (y) =>
          p.evaluate(
            (y) =>
              new Promise((done) => {
                window.scrollTo(0, y);
                requestAnimationFrame(() =>
                  requestAnimationFrame(() => {
                    const card = document.querySelector('.l-aside .l-card').getBoundingClientRect();
                    const wed = document.querySelector('.l-aside .l-wedding-side');
                    const w = wed.getBoundingClientRect();
                    const stack = document.querySelector('.l-aside-in').getBoundingClientRect();
                    done({ y: window.scrollY, gap: w.top - card.bottom, top: w.top, bottom: w.bottom, height: w.height, stackBottom: stack.bottom, vh: window.innerHeight });
                  }),
                );
              }),
            y,
          );
        for (const y of [0, 1500, 3000]) {
          const m = await measure(y);
          if (m.gap < 0 || m.gap > 40) throw new Error(`at ${m.y}px it is ${Math.round(m.gap)}px from the reserve card`);
          // at the very top the photos come first, so the card and package
          // start below them; once scrolled they're pinned on screen
          if (y > 0 && (m.top < 0 || m.bottom > m.vh)) throw new Error(`at ${m.y}px it is off screen (${Math.round(m.top)}–${Math.round(m.bottom)} of ${m.vh})`);
          if (m.height > 190) throw new Error(`it isn't compact (${Math.round(m.height)}px tall)`);
        }
        // it opens the full package over the page, which scrolls on its own
        await p.locator('.l-wedding-side').click();
        const sheet = p.locator('.l-wedding-sheet .sheet-panel');
        await sheet.waitFor();
        const r = await sheet.evaluate((el) => {
          const box = el.getBoundingClientRect();
          const body = el.querySelector('.sheet-body');
          const before = body.scrollTop;
          body.scrollTop = 99999;
          const moved = body.scrollTop > before;
          const last = body.querySelector('.c-wedding-ask').getBoundingClientRect();
          return { top: box.top, bottom: box.bottom, vh: innerHeight, moved, lastVisible: last.bottom <= box.bottom + 1 && last.top >= box.top, text: el.textContent };
        });
        if (!/rehearsal dinner/i.test(r.text)) throw new Error('the package opened without its details');
        if (r.top < 0 || r.bottom > r.vh) throw new Error(`the package runs off the screen (${Math.round(r.top)}–${Math.round(r.bottom)} of ${r.vh})`);
        if (!r.lastVisible) throw new Error(`the end of the package can't be scrolled to (scrolled: ${r.moved})`);
        await p.keyboard.press('Escape');
        await sheet.waitFor({ state: 'detached' });
      });
    await step(`${dev} site: every in-page link has a target`, async () => {
      const missing = await p.evaluate(() =>
        [...document.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute('href')).filter((h) => h.length > 1 && !document.getElementById(h.slice(1))),
      );
      if (missing.length) throw new Error('missing: ' + missing.join(','));
    });
    await step(`${dev} site: internal links resolve`, async () => {
      const hrefs = await p.evaluate(() => [...new Set([...document.querySelectorAll('a[href^="/"]')].map((a) => a.getAttribute('href')))]);
      for (const h of hrefs) {
        const r = await p.request.get(new URL(h, base).toString());
        if (r.status() >= 400) throw new Error(h + ' ' + r.status());
      }
    });
    await step(`${dev} site: photo viewer opens and closes`, async () => {
      await p.goto(`${base}/`);
      const btn = p.locator('button.photo--btn:visible').first();
      if (await btn.count()) {
        await btn.scrollIntoViewIfNeeded();
        await btn.click();
        await p.locator('.lightbox').waitFor();
        if (!mobile) await p.locator('.lb-next').click();
        await p.keyboard.press('Escape');
        await p.locator('.lightbox').waitFor({ state: 'detached' });
      }
    });
    await step(`${dev} site: event booking to confirmation`, async () => {
        await bookEvent(p, mobile);
        await noOverflow(p);
      });
    // the retired design layouts' old addresses land on the site
    await step(`${dev} site: old layout addresses go to the site`, async () => {
      for (const old of ['/otherstone', '/otherstone/royal', '/royal', '/listing', '/stonehouse', '/stonehouse/']) {
        await p.goto(`${base}${old}`);
        await p.waitForURL((u) => u.pathname === '/');
        await p.waitForSelector('.v-listing');
      }
    });
  }
  if (errors.length) bad(`${dev} console errors`, errors.slice(0, 5).join(' | '));
  else ok(`${dev} no console errors`);
  await ctx.close();
}
await browser.close();
if (results.some((r) => r[0] !== 'ok')) console.log('\nFailures:');
for (const r of results) if (r[0] !== 'ok') console.log('  ' + r.join('  '));
console.log(`${results.filter((r) => r[0] === 'ok').length} passed, ${results.filter((r) => r[0] !== 'ok').length} failed`);
process.exitCode = results.some((r) => r[0] !== 'ok') ? 1 : 0;
