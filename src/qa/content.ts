// Checks that the site says what the owner's rate sheets say, and shows only
// the owner's photos. Used by the in-browser site check (runner.ts).
import { quote, type Selection } from '../lib/booking';
import { isVenuePeak, venuePeakReason } from '../data/peak';
import { photos } from '../data/property';

interface Case {
  what: string;
  sel: Selection;
  total: number;
  dueNow?: number;
}

/** Hand-worked from the rate sheets. Dates are fixed so the answers don't drift. */
const CASES: Case[] = [
  { what: 'Event, Tue morning, 3-hour minimum: 3 × $50 + $50, $75 to reserve', sel: { kind: 'venue', date: '2027-01-19', slot: 'morning', guests: 30 }, total: 200, dueNow: 75 },
  { what: 'Event, Mon morning, 6 hours asked: the block is 4, so 4 × $50 + $50', sel: { kind: 'venue', date: '2027-01-18', slot: 'morning', hours: 6, guests: 30 }, total: 250, dueNow: 100 },
  { what: 'Event, Wed in April, evening 3 hours: 3 × $60 + $50', sel: { kind: 'venue', date: '2027-04-14', slot: 'evening', hours: 3, guests: 30 }, total: 230, dueNow: 90 },
  { what: 'Event, Sat evening in January, 3 hours: 3 × $75 + $50, $113 to reserve', sel: { kind: 'venue', date: '2027-01-23', slot: 'evening', hours: 3, guests: 30 }, total: 275, dueNow: 113 },
  { what: 'Event, Sat full day in January: $300 + $50', sel: { kind: 'venue', date: '2027-01-23', slot: 'fullday', guests: 30 }, total: 350, dueNow: 150 },
  { what: 'Event, Valentine’s Day evening (peak), 4 hours: 4 × $125 + $50', sel: { kind: 'venue', date: '2027-02-14', slot: 'evening', hours: 4, guests: 30 }, total: 550, dueNow: 250 },
  { what: 'Event, Sat in October full day (peak): $500 + $50', sel: { kind: 'venue', date: '2026-10-31', slot: 'fullday', guests: 30 }, total: 550, dueNow: 250 },
  { what: 'Event, Fri in June morning (peak), 3 hours: 3 × $100 + $50', sel: { kind: 'venue', date: '2027-06-04', slot: 'morning', hours: 3, guests: 30 }, total: 350, dueNow: 150 },
  { what: 'Event, Fri in June, full day + patio (peak): $500 + $100 + $50', sel: { kind: 'venue', date: '2027-06-04', slot: 'fullday', patio: true, guests: 60 }, total: 650, dueNow: 300 },
  { what: 'Event in January, 5 hours: patio not offered, so not charged: 5 × $60 + $50', sel: { kind: 'venue', date: '2027-01-21', slot: 'evening', hours: 5, patio: true, guests: 30 }, total: 350, dueNow: 150 },
];

/** The booking engine prices every case exactly as the rate sheet does. */
export function checkPricing(): string {
  const wrong: string[] = [];
  for (const c of CASES) {
    const q = quote(c.sel);
    if (!q) wrong.push(`${c.what}: no quote`);
    else if (q.total !== c.total) wrong.push(`${c.what}: got $${q.total}`);
    else if (c.dueNow !== undefined && q.dueNow !== c.dueNow) wrong.push(`${c.what}: due now $${q.dueNow}`);
  }
  if (wrong.length) throw new Error(wrong.slice(0, 3).join('; '));
  return `${CASES.length} quotes match the rate sheets`;
}

/** Peak dates land where the venue sheet says. */
export function checkPeakDates(): string {
  const peak = ['2026-12-23', '2026-12-24', '2026-12-25', '2026-12-30', '2027-01-01', '2027-02-13', '2027-02-14', '2027-04-02', '2027-04-03', '2027-07-30', '2027-10-30', '2027-11-23', '2027-11-24'];
  const plain = ['2026-12-31', '2027-01-20', '2027-03-26', '2027-03-27', '2027-04-04', '2027-04-07', '2027-11-05', '2027-11-25'];
  const bad = [...peak.filter((d) => !isVenuePeak(d)).map((d) => `${d} isn’t peak`), ...plain.filter(isVenuePeak).map((d) => `${d} is peak (${venuePeakReason(d)})`)];
  if (bad.length) throw new Error(bad.slice(0, 3).join('; '));
  return `${peak.length} peak dates and ${plain.length} regular dates correct`;
}

/** The layout shows the event rate table with the sheet's numbers, the
 *  peak-date and payment details, the Airbnb card and the capacity. */
export function checkRateCard(root: ParentNode = document): string {
  const text = (root as Element).textContent ?? '';
  const need = ['Event rates', '$50', '$60', '$125', '$300', '$500', '$2,000', '/hr', '3-hour minimum', 'Peak dates', 'February 13th', 'Venmo', 'Airbnb', 'Up to 50', '100+', 'seasonal', '(402) 417-3377', 'jfunk@tg-1.com'];
  const missing = need.filter((n) => !text.includes(n));
  if (missing.length) throw new Error('missing: ' + missing.join(', '));
  if (/40\+ inside|seats 40\+|75\+/i.test(text)) throw new Error('still says 40+ / 75+ (now 50 inside, 100+ with the patios)');
  if (/Nightly rates|Where you’ll sleep/.test(text)) throw new Error('still shows upstairs rates or beds');
  const tables = root.querySelectorAll('.c-rates table').length;
  if (tables !== 1) throw new Error(`${tables} rate table(s) shown, expected 1 (events)`);
  return 'event rates, peak dates, Airbnb card and capacity shown';
}

const KEYS = new Set(Object.keys(photos));

/** Every photo on the page is one of the owner's, and every one loads. */
export async function checkPhotos(root: ParentNode = document): Promise<string> {
  const urls = new Set<string>();
  const stray: string[] = [];
  for (const img of root.querySelectorAll<HTMLImageElement>('img')) {
    const all = [img.getAttribute('src') ?? '', ...(img.getAttribute('srcset') ?? '').split(',').map((s) => s.trim().split(' ')[0])].filter(Boolean);
    for (const u of all) {
      if (u.startsWith('data:')) continue;
      const m = u.match(/\/photos\/([a-z-]+?)-(?:480|960|1600|og)\.(?:webp|jpg)$/);
      if (!m) stray.push(u.split('/').pop()!);
      else if (!KEYS.has(m[1])) stray.push(m[1]);
      else urls.add(u);
    }
  }
  if (stray.length) throw new Error('photos that aren’t the owner’s: ' + [...new Set(stray)].slice(0, 4).join(', '));
  const bad: string[] = [];
  await Promise.all(
    [...urls].map(async (u) => {
      const r = await fetch(u, { cache: 'no-store' });
      if (!r.ok) bad.push(`${u.split('/').pop()} ${r.status}`);
    }),
  );
  if (bad.length) throw new Error('photos that don’t load: ' + bad.slice(0, 4).join(', '));
  return `${new Set([...urls].map((u) => u.replace(/-\d+\.webp$/, ''))).size} photos, ${urls.size} files, all load`;
}

