// Dates are plain 'YYYY-MM-DD' strings in local time. They survive the URL
// and storage, and avoid the UTC-midnight off-by-one that `new Date(iso)` has.

export type ISO = string;

export const pad = (n: number) => (n < 10 ? '0' + n : '' + n);

export function toISO(d: Date): ISO {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromISO(s: ISO): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function isISO(s: string | null | undefined): s is ISO {
  return !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(fromISO(s).getTime());
}

export function addDays(s: ISO, n: number): ISO {
  const d = fromISO(s);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

export function diffDays(a: ISO, b: ISO): number {
  return Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86400000);
}

export const today = (): ISO => toISO(new Date());

export function monthStart(s: ISO): ISO {
  return s.slice(0, 8) + '01';
}

export function addMonths(s: ISO, n: number): ISO {
  const d = fromISO(monthStart(s));
  d.setMonth(d.getMonth() + n);
  return toISO(d);
}

export function daysInMonth(s: ISO): number {
  const d = fromISO(monthStart(s));
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MON = MONTHS.map((m) => m.slice(0, 3));
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const monthLabel = (s: ISO) => `${MONTHS[fromISO(s).getMonth()]} ${fromISO(s).getFullYear()}`;
export const dow = (s: ISO) => DOW[fromISO(s).getDay()];
export const dayName = (s: ISO) => DAY[fromISO(s).getDay()];
export const dayNum = (s: ISO) => fromISO(s).getDate();
export const monShort = (s: ISO) => MON[fromISO(s).getMonth()];

/** "Nov 6" */
export const short = (s: ISO) => `${MON[fromISO(s).getMonth()]} ${fromISO(s).getDate()}`;
/** "Fri, Nov 6" */
export const medium = (s: ISO) => `${DOW[fromISO(s).getDay()]}, ${short(s)}`;
/** "Friday, November 6, 2026" */
export const long = (s: ISO) => `${DAY[fromISO(s).getDay()]}, ${MONTHS[fromISO(s).getMonth()]} ${fromISO(s).getDate()}, ${fromISO(s).getFullYear()}`;

/** "Nov 6 – 9" or "Nov 29 – Dec 2" */
export function range(a: ISO, b: ISO): string {
  return monShort(a) === monShort(b) ? `${short(a)} – ${dayNum(b)}` : `${short(a)} – ${short(b)}`;
}
