// Copies the built site into the portfolio repo, which serves it at
// bradlindersmith.com/stonehouse from its public/ folder. Run after a build:
//   npm run portfolio -- "C:/Users/Bradley/live.portfolio/brad.port2"
//
// The previous build's hashed files in assets/ are kept for two weeks: a page
// left open across a deploy still asks for them when it lazy-loads another
// layout, and update.ts moves it to the new build at its next safe moment.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const portfolio = process.argv[2];
if (!portfolio || !existsSync(join(portfolio, 'public'))) {
  console.error('usage: npm run portfolio -- <path to brad.port2>');
  process.exit(1);
}
const dest = join(portfolio, 'public', 'stonehouse');
const KEEP_MS = 14 * 24 * 60 * 60 * 1000;

if (existsSync(dest)) {
  for (const name of readdirSync(dest)) if (name !== 'assets') rmSync(join(dest, name), { recursive: true, force: true });
  const fresh = new Set(readdirSync('dist/stonehouse/assets'));
  const assets = join(dest, 'assets');
  if (existsSync(assets))
    for (const f of readdirSync(assets)) {
      const p = join(assets, f);
      if (!fresh.has(f) && Date.now() - statSync(p).mtimeMs > KEEP_MS) rmSync(p);
    }
}
cpSync('dist/stonehouse', dest, { recursive: true });
console.log('copied dist/stonehouse ->', dest);

// The booking API: bookings.ts goes into the portfolio's server/ folder and
// the function wrapper into netlify/functions, with its import pointed there.
mkdirSync(join(portfolio, 'server', 'stonehouse'), { recursive: true });
cpSync('server/bookings.ts', join(portfolio, 'server', 'stonehouse', 'bookings.ts'));
writeFileSync(
  join(portfolio, 'netlify', 'functions', 'stonehouse.ts'),
  readFileSync('server/netlify-function.ts', 'utf8').replace("from './bookings'", "from '../../server/stonehouse/bookings'"),
);
console.log('copied the booking API -> netlify/functions/stonehouse.ts');
