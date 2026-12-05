// usage: node seg.mjs <base> <out> <path> <width> <segHeight>


import { chromium, devices } from 'playwright';
const [base, out, path, w, segH] = process.argv.slice(2);
const mobile = +w < 800;
const b = await chromium.launch();
const ctx = await b.newContext(mobile ? { ...devices['iPhone 13'], viewport: { width: +w, height: 800 } } : { viewport: { width: +w, height: 900 } });
const p = await ctx.newPage();
await p.goto(base + path, { waitUntil: 'networkidle' });
await p.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 400) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 140)); } window.scrollTo(0, 0); });
await p.waitForTimeout(1800);
const H = await p.evaluate(() => document.documentElement.scrollHeight);
const name = path.replace(/[\/?=&]+/g, '_') || 'home';
let i = 0;
for (let y = 0; y < H; y += +segH) {
  await p.screenshot({ path: `${out}/${name}-${w}-${i++}.png`, fullPage: true, clip: { x: 0, y, width: +w, height: Math.min(+segH, H - y) } });
}
console.log(name, w, 'segments:', i, 'height:', H);
await b.close();
