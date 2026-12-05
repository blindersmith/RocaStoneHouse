// The booking request as the email the owner gets: every detail of the
// booking, laid out to read cleanly in any mail app.
import { money, venueFees } from '../data/pricing';
import { quote, slotText, type Selection } from './booking';
import { long } from './dates';
import type { Request } from './submit';

/** "Sat, Jun 5, 2027" */
export const whenShort = (s: Selection): string => (s.date ? long(s.date) : '');

/** The booking as labelled sections, shared by the email and the review card. */
export function bookingSections(s: Selection): { title: string; rows: [string, string][] }[] {
  if (!s.date || !s.slot) return [];
  const rows: [string, string][] = [
    ['Day', long(s.date)],
    ['Time', slotText(s.slot, s.hours)],
    ['Guests', String(s.guests)],
  ];
  if (s.eventType) rows.push(['Occasion', s.eventType]);
  rows.push(['Seasonal patios', s.patio ? `Yes (+${money(venueFees.patio)})` : 'No']);
  return [{ title: 'Event downstairs', rows }];
}

/** The request as the fields of the email the owner gets (Netlify Forms
 *  emails every submission, field by field, in this order). `subject` sets
 *  the email's subject line and `email` its Reply-To, so the owner can just
 *  reply. Field names match the hidden form in index.html. */
export function emailFields(r: Request): Record<string, string> {
  const s = r.selection;
  const q = quote(s);
  const fmt = (n: number) => (n < 0 ? '−' + money(-n) : money(n));
  // one fact or one charge per line, like a receipt
  const sec = (title: string) => bookingSections(s).find((x) => x.title === title)?.rows.map(([k, v]) => `${k}: ${v}`).join('\n') ?? '';
  const lines = (ls: { label: string; amount: number }[]) => ls.map((l) => `${l.label}: ${fmt(l.amount)}`);
  let price = '';
  let total = '';
  if (q) {
    price = lines(q.lines).join('\n');
    total = [
      `TOTAL: ${money(q.total)}`,
      `Due to reserve (50% of the rental): ${money(q.dueNow)}`,
      `Refundable security deposit, on top: ${money(q.deposit)}`,
    ]
      .filter(Boolean)
      .join('\n');
  }
  return {
    subject: `Event booking request ${r.ref}: ${whenShort(s)}`,
    request: r.ref,
    booking: 'Event venue',
    event: sec('Event downstairs'),
    price,
    total,
    name: r.contact.name,
    email: r.contact.email,
    phone: r.contact.phone,
    message: r.contact.message.trim(),
  };
}
