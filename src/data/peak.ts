// The event venue's peak dates, from the owner's venue sheet (Dec 2026, "so
// far, may be adjusted"). The venue charges its peak rates on these.
import { fromISO, type ISO } from '../lib/dates';

const VENUE_FIXED: Record<string, string> = {
  '12-30': 'December 30th',
  '01-01': 'New Year’s Day',
  '02-13': 'February 13th',
  '02-14': 'Valentine’s Day',
  '11-23': 'November 23rd',
  '11-24': 'November 24th',
  '12-23': 'December 23rd',
  '12-24': 'Christmas Eve',
  '12-25': 'Christmas Day',
};

/** Every Friday and Saturday in these months (April through October). */
const VENUE_WEEKEND_MONTHS = [4, 5, 6, 7, 8, 9, 10];

/** Why a date is a venue peak date, or undefined if it isn't one. */
export function venuePeakReason(d: ISO): string | undefined {
  const fixed = VENUE_FIXED[d.slice(5)];
  if (fixed) return fixed;
  const dt = fromISO(d);
  const wd = dt.getDay();
  if ((wd === 5 || wd === 6) && VENUE_WEEKEND_MONTHS.includes(dt.getMonth() + 1)) return `${wd === 5 ? 'Friday' : 'Saturday'}, April–October`;
  return undefined;
}

export const isVenuePeak = (d: ISO) => venuePeakReason(d) !== undefined;

export const venuePeakSummary = {
  dates: 'December 23rd, 24th, 25th and 30th, January 1st, February 13th and 14th, and November 23rd and 24th',
  weekends: 'every Friday and Saturday, April through October',
};
