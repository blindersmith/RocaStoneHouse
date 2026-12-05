// One image per page at phone width: the page cut into screen-height columns
// side by side, so a whole phone page can be reviewed at a glance.
// usage: node qa/phone-sheet.mjs <base> <outDir> <path> [width=393] [colHeight=1700]
import { chromium, devices } from 'playwright';
import sharp from 'sharp';
const [base, out, path, w = '393', colH = '1700'] = process.argv.slice(2);
const b = await chromium.launch();
const p = await (await b.newContext({ ...devices['iPhone 13'], viewport: { width: +w, height: 800 } })).newPage();
await p.goto(base + path, { waitUntil: 'networkidle' });
await p.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 400) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); } window.scrollTo(0, 0); });
await p.waitForTimeout(1500);
const full = await p.screenshot({ fullPage: true, scale: 'css' });
await b.close();
const meta = await sharp(full).metadata();
const cols = Math.ceil(meta.height / +colH);
const parts = [];
for (let i = 0; i < cols; i++) {
  const top = i * +colH;
  parts.push({ input: await sharp(full).extract({ left: 0, top, width: meta.width, height: Math.min(+colH, meta.height - top) }).toBuffer(), left: i * (meta.width + 12), top: 0 });
}
const name = path.replace(/[\/?=&]+/g, '_') || 'home';
await sharp({ create: { width: cols * (meta.width + 12), height: +colH, channels: 3, background: '#666' } }).composite(parts).png().toFile(`${out}/phone${name}.png`);
console.log(path, `${meta.height}px tall, ${cols} columns`);
