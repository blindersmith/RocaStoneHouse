import { bookedVenue } from '../data/availability';
import { hourly, minHours, patioSeason, venueDayLabel, venueFees, venueRates, venueSlots, type SlotId, type VenueDay } from '../data/pricing';
import { isVenuePeak, venuePeakReason } from '../data/peak';
import { fromISO, isISO, long, today, type ISO } from './dates';

/** What's booked on this site: the downstairs event venue. The upstairs
 *  rental is booked on Airbnb, so there's nothing else to choose. The field
 *  stays on the booking (and in the URL as type=venue) so requests say what
 *  they are. */
export type Kind = 'venue';

/** One booking in progress. Every layout reads and writes this same shape,
 *  and it round-trips through the URL so a refresh keeps it. */
export interface Selection {
  kind: Kind;
  /** The event day and time block */
  date?: ISO;
  slot?: SlotId;
  /** Morning and evening: hours booked (3-hour minimum, up to the block's length) */
  hours?: number;
  /** Outdoor patio access for the event (seasonal, spring to fall) */
  patio?: boolean;
  /** Expected guests */
  guests: number;
  eventType?: string;
}

export const emptySelection = (): Selection => ({ kind: 'venue', guests: 25 });

/** How many people the event is for. */
export const eventGuests = (s: Selection) => s.guests;

/** What a calendar shows for this booking: the event day. */
export const calValue = (s: Selection) => ({ start: s.date });

/** Applies a calendar pick: a new day clears the time chosen for the old one. */
export const calChange = (s: Selection, r: { start?: ISO }): Selection => ({ ...s, date: r.start, slot: undefined, hours: undefined });

// ---- availability --------------------------------------------------------

export const isPast = (d: ISO) => d < today();

export function freeSlots(d: ISO): SlotId[] {
  if (isPast(d) || d === today()) return [];
  const taken = bookedVenue[d] ?? [];
  if (taken.includes('fullday')) return [];
  const free = venueSlots.map((s) => s.id).filter((id) => id !== 'fullday' && !taken.includes(id));
  return taken.length === 0 ? [...free, 'fullday'] : free;
}

export const slotFree = (d: ISO, s: SlotId) => freeSlots(d).includes(s);

export type DayState = 'past' | 'open' | 'partial' | 'booked';

/** How a calendar should paint d. */
export function dayState(d: ISO): DayState {
  if (isPast(d)) return 'past';
  const free = freeSlots(d);
  if (free.length === 0) return 'booked';
  return free.includes('fullday') ? 'open' : 'partial';
}

// ---- rates -----------------------------------------------------------------

export const slot = (id: SlotId) => venueSlots.find((s) => s.id === id)!;

export function venueDay(d: ISO): VenueDay {
  if (isVenuePeak(d)) return 'peak';
  const wd = fromISO(d).getDay();
  return wd === 5 || wd === 6 ? 'weekend' : 'weekday';
}

/** Mornings and evenings: the hourly rate. Full day: the flat price. */
export const slotRate = (d: ISO, s: SlotId) => venueRates[venueDay(d)][s];

/** Hours booked in a block: at least the minimum, at most the block's length. */
export const slotHours = (s: SlotId, hours?: number) => {
  const max = slot(s).hours;
  return hourly(s) ? Math.min(max, Math.max(minHours, Math.round(hours ?? minHours))) : max;
};

/** What a block costs for the hours booked. */
export const slotPrice = (d: ISO, s: SlotId, hours?: number) => (hourly(s) ? slotRate(d, s) * slotHours(s, hours) : slotRate(d, s));

/** "$50/hr" or "$300" */
export const rateText = (d: ISO, s: SlotId) => '$' + slotRate(d, s) + (hourly(s) ? '/hr' : '');

/** Patio access can be added on this date (spring to fall). */
export const patioOffered = (d?: ISO) => !!d && patioSeason(fromISO(d).getMonth() + 1);

// ---- quoting -------------------------------------------------------------

export interface Line {
  label: string;
  amount: number;
  note?: string;
}

export interface Quote {
  lines: Line[];
  total: number;
  /** Refundable security deposit, held separately from the total */
  deposit: number;
  /** What's due to reserve the date */
  dueNow: number;
  /** Peak dates the booking touches, with why */
  peak: string[];
}

const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;

export function quote(s: Selection): Quote | null {
  if (!s.date || !s.slot) return null;
  const { date, slot: sl, hours } = s;
  const block = slot(sl);
  const rate = slotPrice(date, sl, hours);
  const day = venueDay(date);
  const why = venuePeakReason(date);
  const withPatio = !!s.patio && patioOffered(date);
  const dayText = day === 'peak' ? 'peak date' : venueDayLabel[day];
  const what = hourly(sl) ? `${block.label}, ${plural(slotHours(sl, hours), 'hour')} × $${slotRate(date, sl)} (${dayText})` : `${block.label}, ${block.time} (${dayText})`;
  const lines: Line[] = [{ label: what, amount: rate }];
  if (withPatio) lines.push({ label: 'Seasonal patio access', amount: venueFees.patio });
  lines.push({ label: 'Cleaning fee', amount: venueFees.cleaning });
  const rental = rate + (withPatio ? venueFees.patio : 0);
  return { lines, total: lines.reduce((t, l) => t + l.amount, 0), deposit: venueFees.securityDeposit, dueNow: Math.round(rental * venueFees.depositShare), peak: why ? [why] : [] };
}

// ---- validity and wording ------------------------------------------------

/** Why the selection can't be booked yet, or null when it can. */
export function problem(s: Selection): string | null {
  if (!s.date) return 'Choose a date';
  if (!s.slot) return 'Choose a time';
  if (!slotFree(s.date, s.slot)) return 'That time is no longer available';
  if (s.guests < 1) return 'Add your guest count';
  return null;
}

/** "Evening, 3 hours (4:00 PM – midnight)" or "Full day, 8:00 AM – midnight" */
export function slotText(s: SlotId, hours?: number): string {
  const b = slot(s);
  return hourly(s) ? `${b.label}, ${plural(slotHours(s, hours), 'hour')} (${b.time})` : `${b.label}, ${b.time}`;
}

export function describe(s: Selection): string {
  const when = s.date ? long(s.date) : 'day to be chosen';
  const time = s.slot ? `, ${slotText(s.slot, s.hours).toLowerCase()}` : '';
  const patio = s.patio && patioOffered(s.date) ? ', with the seasonal patios' : '';
  return `Event venue, ${when}${time}${patio}, ${plural(s.guests, 'guest')}`;
}

// ---- URL round trip ------------------------------------------------------

const SLOTS: SlotId[] = ['morning', 'evening', 'fullday'];

/** Reads a booking from the URL. Old links to a stay (type=stay or both)
 *  open the event booking, keeping any event day they carried. */
export function fromParams(p: URLSearchParams): Selection {
  const s = emptySelection();
  const g = parseInt(p.get('eguests') ?? p.get('guests') ?? '', 10);
  if (g > 0 && g < 1000) s.guests = g;
  if (isISO(p.get('date'))) s.date = p.get('date')!;
  const sl = p.get('slot') as SlotId;
  if (SLOTS.includes(sl)) s.slot = sl;
  const h = parseInt(p.get('hours') ?? '', 10);
  if (s.slot && hourly(s.slot) && h > 0) s.hours = slotHours(s.slot, h);
  if (p.get('patio') === '1') s.patio = true;
  if (p.get('event')) s.eventType = p.get('event')!.slice(0, 60);
  return s;
}

export function toParams(s: Selection): URLSearchParams {
  const p = new URLSearchParams();
  p.set('type', s.kind);
  if (s.date) p.set('date', s.date);
  if (s.slot) p.set('slot', s.slot);
  if (s.slot && hourly(s.slot) && s.hours) p.set('hours', String(slotHours(s.slot, s.hours)));
  if (s.patio) p.set('patio', '1');
  if (s.eventType) p.set('event', s.eventType);
  p.set('guests', String(s.guests));
  return p;
}
