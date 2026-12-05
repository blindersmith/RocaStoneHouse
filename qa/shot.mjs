// usage: node shot.mjs <baseUrl> <outDir> <path[,path...]> [widths=320,393,1280] [full=1]


import { chromium, devices } from 'playwright';

const [base, out, pathsArg, widthsArg = '320,393,1280', full = '1'] = process.argv.slice(2);
const paths = pathsArg.split(',');
const widths = widthsArg.split(',').map(Number);
const browser = await chromium.launch();
let bad = 0;
for (const w of widths) {
  const mobile = w < 800;
  const ctx = await browser.newContext({
    viewport: { width: w, height: mobile ? 800 : 900 },
    deviceScaleFactor: 1,
    isMobile: mobile,
    hasTouch: mobile,
    userAgent: mobile ? devices['iPhone 13'].userAgent + ' [FBAN/FBIOS;FBAV/450.0]' : undefined,
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  for (const p of paths) {
    await page.goto(base + p, { waitUntil: 'networkidle' });
    await page.waitForTimeout(300);
    // walk down the page so lazy images load before the full-page capture
    await page.evaluate(async () => {
      for (let y = 0; y < document.documentElement.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(500);
    const r = await page.evaluate(() => {
      const de = document.documentElement;
      const small = [...document.querySelectorAll('input,textarea,select')].filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16).map((el) => el.outerHTML.slice(0, 60));
      const wide = [...document.querySelectorAll('body *')].filter((el) => el.getBoundingClientRect().right > de.clientWidth + 1 && getComputedStyle(el).position !== 'fixed').slice(0, 5).map((el) => el.className || el.tagName);
      return { sw: de.scrollWidth, cw: de.clientWidth, small, wide };
    });
    const name = `${out}/${p.replace(/[\/?=&]+/g, '_') || 'home'}-${w}.png`;
    await page.screenshot({ path: name, fullPage: full === '1' });
    const ok = r.sw === r.cw && !r.small.length;
    if (!ok || errors.length) bad++;
    console.log(ok ? 'ok ' : 'BAD', w, p, r.sw, r.cw, r.small.length ? 'small:' + r.small : '', r.sw !== r.cw ? 'wide:' + r.wide : '', errors.length ? 'errors:' + errors.join(' | ') : '');
    errors.length = 0;
  }
  await ctx.close();
}
await browser.close();
process.exit(bad ? 1 : 0);
