// The owner's event venue rate sheet (Dec 2026). Every layout quotes from this
// file and from peak.ts. The upstairs rental is priced and booked on Airbnb.

export const money = (n: number) => '$' + Math.round(n).toLocaleString('en-US');

// ---- the downstairs event venue ------------------------------------------------
// Priced by the hour with a 3-hour minimum (owner's venue sheet, Dec 2026).
// Mornings and evenings are hourly; a full day is one flat price.

export type SlotId = 'morning' | 'evening' | 'fullday';

export const venueSlots: { id: SlotId; label: string; time: string; hours: number }[] = [
  { id: 'morning', label: 'Morning', time: '8:00 AM – 12:00 PM', hours: 4 },
  { id: 'evening', label: 'Evening', time: '4:00 PM – midnight', hours: 8 },
  { id: 'fullday', label: 'Full day', time: '8:00 AM – midnight', hours: 16 },
];

/** Hourly blocks need at least this many hours. */
export const minHours = 3;

export type VenueDay = 'weekday' | 'weekend' | 'peak';

/** Mornings and evenings: per hour. Full day: flat. */
export const venueRates: Record<VenueDay, Record<SlotId, number>> = {
  weekday: { morning: 50, evening: 60, fullday: 300 }, // Sunday through Thursday
  weekend: { morning: 75, evening: 75, fullday: 300 }, // Friday and Saturday
  peak: { morning: 100, evening: 125, fullday: 500 }, // venue peak dates
};

/** Full day is a flat price; the other blocks are charged by the hour. */
export const hourly = (s: SlotId) => s !== 'fullday';

/** Three days downstairs, two nights upstairs, both patios. Booked with the owner. */
export const weddingPackage = { days: 3, nights: 2, price: 2000 };

export const venueDayLabel: Record<VenueDay, string> = {
  weekday: 'Sun–Thu',
  weekend: 'Fri–Sat',
  peak: 'Holidays & peak dates',
};

export const venueFees = {
  cleaning: 50,
  /** Refundable */
  securityDeposit: 100,
  /** Share of the rental due to reserve the date */
  depositShare: 0.5,
  /** Outdoor patio access, spring through fall */
  patio: 100,
  tablesAndChairsFor: 40,
};

/** Patio access is offered in spring, summer and fall (March to November). */
export const patioSeason = (month: number) => month >= 3 && month <= 11;

// ---- both ----------------------------------------------------------------------

export const payments = {
  methods: ['Cash', 'Check', 'Venmo', 'Cash App', 'Chime', 'Credit card'],
  cardFee: 0.03,
};

/** The lowest hourly rate, for "from $50/hr" */
export const fromPrices = {
  venue: Math.min(...Object.values(venueRates).map((r) => r.morning)),
};
