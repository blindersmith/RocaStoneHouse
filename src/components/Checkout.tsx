import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { money, payments, venueFees } from '../data/pricing';
import { problem, quote, type Quote, type Selection } from '../lib/booking';
import { makeRequest, sendRequest, TimeTaken, type Contact } from '../lib/submit';
import { loadAvailability } from '../data/availability';
import { property } from '../data/property';
import { Icon } from './Icon';

// ---- guest counter -------------------------------------------------------

export function Counter({ value, onChange, min = 1, max, label, hint }: { value: number; onChange: (n: number) => void; min?: number; max: number; label: string; hint?: string }) {
  return (
    <div className="counter">
      <div className="counter-label">
        <span>{label}</span>
        {hint && <small>{hint}</small>}
      </div>
      <div className="counter-ctl">
        <button type="button" onClick={() => onChange(Math.max(min, value - (max > 20 ? 5 : 1)))} disabled={value <= min} aria-label={`Fewer ${label.toLowerCase()}`}>
          <Icon name="minus" size={16} />
        </button>
        <output aria-live="polite">{value}</output>
        <button type="button" onClick={() => onChange(Math.min(max, value + (max > 20 ? 5 : 1)))} disabled={value >= max} aria-label={`More ${label.toLowerCase()}`}>
          <Icon name="plus" size={16} />
        </button>
      </div>
    </div>
  );
}

/** Most guests the counters go up to: 50 inside, 100+ with the patios. */
export const maxGuests = 150;

/** Under every guest counter: how many the venue holds. */
export const guestHint = 'Up to 50 inside, 100+ with the seasonal patios';

// ---- price breakdown -----------------------------------------------------

export function PriceBreakdown({ q, className = '' }: { q: Quote | null; className?: string }) {
  if (!q) return null;
  return (
    <div className={'price ' + className}>
      {q.peak && q.peak.length > 0 && (
        <p className="price-peak">
          <i aria-hidden="true" /> Includes peak dates: {q.peak.join(', ')}
        </p>
      )}
      {q.lines.map((l, i) => (
        <PriceLine key={i} label={l.label} amount={l.amount} />
      ))}
      <div className="price-total">
        <span>Total (USD)</span>
        <span>{money(q.total)}</span>
      </div>
      {q.dueNow ? (
        <div className="price-due">
          <span>Due to reserve (50% of the rental)</span>
          <span>{money(q.dueNow)}</span>
        </div>
      ) : null}
      <div className="price-note">
        {q.deposit ? `Plus a ${money(q.deposit)} refundable security deposit. ` : ''}
        {payments.methods.join(', ')} accepted; cards add {Math.round(payments.cardFee * 100)}%.
      </div>
    </div>
  );
}

function PriceLine({ label, amount }: { label: string; amount: number }) {
  return (
    <div className={'price-line' + (amount < 0 ? ' is-credit' : '')}>
      <span>{label}</span>
      <span>{amount < 0 ? '−' + money(-amount) : money(amount)}</span>
    </div>
  );
}

// ---- contact fields ------------------------------------------------------

export const emptyContact: Contact = { name: '', email: '', phone: '', message: '' };

export function contactProblem(c: Contact): string | null {
  if (!c.name.trim()) return 'Add your name';
  if (!/^\S+@\S+\.\S+$/.test(c.email.trim())) return 'Add a valid email';
  return null;
}

export function ContactFields({ value, onChange, messageLabel = 'Message the owner', messageHint }: { value: Contact; onChange: (c: Contact) => void; messageLabel?: string; messageHint?: string }) {
  const set = (k: keyof Contact) => (e: { target: { value: string } }) => onChange({ ...value, [k]: e.target.value });
  return (
    <div className="fields">
      <label className="field">
        <span>Full name</span>
        <input value={value.name} onChange={set('name')} autoComplete="name" required />
      </label>
      <label className="field">
        <span>Email</span>
        <input type="email" inputMode="email" value={value.email} onChange={set('email')} autoComplete="email" required />
      </label>
      <label className="field">
        <span>
          Phone <em>optional</em>
        </span>
        <input type="tel" inputMode="tel" value={value.phone} onChange={set('phone')} autoComplete="tel" />
      </label>
      <label className="field">
        <span>{messageLabel}</span>
        <textarea rows={3} value={value.message} onChange={set('message')} placeholder={messageHint} />
      </label>
    </div>
  );
}

// ---- payment ---------------------------------------------------------------

/** How payment works, from the owner's rate sheets. Nothing is taken online:
 *  the owner confirms the request, then payment is arranged directly. */
export function PaymentInfo({ title = 'How payment works' }: { title?: string }) {
  return (
    <div className="pay">
      <div className="pay-head">
        <span>{title}</span>
      </div>
      <ul className="pay-list">
        <li>Nothing is charged online. The owner confirms your dates, then payment is arranged directly.</li>
        <li>
          Events reserve with {Math.round(venueFees.depositShare * 100)}% of the rental, plus a {money(venueFees.securityDeposit)} refundable security deposit.
        </li>
        <li>
          {payments.methods.slice(0, -1).join(', ')} or {payments.methods[payments.methods.length - 1].toLowerCase()}. Cards add {Math.round(payments.cardFee * 100)}%.
        </li>
      </ul>
    </div>
  );
}

// ---- submit --------------------------------------------------------------

/** The request button every flow ends on. Emails the owner and saves it for
 *  the admin page, then moves to the layout's confirmation page. */
export function useSubmit(layout: string, base: string) {
  const navigate = useNavigate();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(s: Selection, c: Contact) {
    const early = contactProblem(c) ?? problem(s);
    if (early) return setError(early);
    setError(null);
    setSending(true);
    try {
      // the page may have been open a while: check the time is still free now
      await loadAvailability();
      const why = problem(s);
      if (why) return setError(why);
      const r = await sendRequest(makeRequest(layout, s, c));
      navigate(`${base}/confirmed/${r.ref}`, { state: r });
    } catch (e) {
      if (e instanceof TimeTaken) {
        loadAvailability();
        setError('That time was just booked by someone else. Please choose another date or time.');
      } else setError(`We couldn’t send that. Check your connection and try again${property.host.phone ? `, or call ${property.host.phone}` : ''}.`);
    } finally {
      setSending(false);
    }
  }
  return { submit, sending, error, setError };
}

export function SubmitButton({ sending, children, className = '' }: { sending: boolean; children: ReactNode; className?: string }) {
  return (
    <button type="submit" className={'btn-primary ' + className} disabled={sending}>
      {sending ? 'Sending…' : children}
    </button>
  );
}

export function FormError({ error }: { error: string | null }) {
  return error ? (
    <p className="form-error" role="alert">
      {error}
    </p>
  ) : null;
}

export { quote };
