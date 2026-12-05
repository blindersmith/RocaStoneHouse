import { hourly, minHours, venueFees, venueSlots, money, type SlotId } from '../data/pricing';
import { venuePeakReason } from '../data/peak';
import { freeSlots, patioOffered, rateText, slot as block, slotHours, type Selection } from '../lib/booking';
import { Counter } from './Checkout';
import { property } from '../data/property';
import type { ISO } from '../lib/dates';

/** The event half of a booking, under the calendar: the time blocks for the
 *  picked day, the hours, and the seasonal patio add-on. */
export function EventPart({ sel, setSel }: { sel: Selection; setSel: (s: Selection) => void }) {
  if (!sel.date) return null;
  return <SlotPicker date={sel.date} value={sel.slot} onChange={(slot) => setSel({ ...sel, slot })} hours={sel.hours} onHours={(hours) => setSel({ ...sel, hours })} patio={sel.patio} onPatio={(patio) => setSel({ ...sel, patio })} />;
}

/** The three time blocks for a date, priced for that date (weekday, weekend
 *  or peak): mornings and evenings by the hour, a full day flat. With onHours,
 *  a picked hourly block asks how many hours. With onPatio, also offers patio
 *  access when it's in season. */
export function SlotPicker({
  date,
  value,
  onChange,
  hours,
  onHours,
  patio,
  onPatio,
}: {
  date?: ISO;
  value?: SlotId;
  onChange: (s: SlotId) => void;
  hours?: number;
  onHours?: (h: number) => void;
  patio?: boolean;
  onPatio?: (on: boolean) => void;
}) {
  const free = date ? freeSlots(date) : [];
  const why = date ? venuePeakReason(date) : undefined;
  return (
    <div className="slot-pick">
      {why && (
        <p className="slot-peak">
          <i aria-hidden="true" /> {why}: peak-date rates
        </p>
      )}
      <div className="slots" role="group" aria-label="Time">
        {venueSlots.map((s) => {
          const ok = free.includes(s.id);
          return (
            <button type="button" key={s.id} className="slot" disabled={!ok} aria-pressed={value === s.id} onClick={() => onChange(s.id)}>
              <span>
                <strong>{s.label}</strong>
                <small>{s.time}</small>
              </span>
              <span>{!date ? '' : ok ? rateText(date, s.id) : 'Booked'}</span>
            </button>
          );
        })}
      </div>
      {onHours && <HoursPicker value={value} hours={hours} onChange={onHours} />}
      {onPatio && <PatioToggle date={date} value={!!patio} onChange={onPatio} />}
    </div>
  );
}

/** How many hours of a morning or evening block (3-hour minimum, up to the
 *  whole block). Nothing for a full day, which is one flat price. */
export function HoursPicker({ value, hours, onChange }: { value?: SlotId; hours?: number; onChange: (h: number) => void }) {
  if (!value || !hourly(value)) return null;
  const b = block(value);
  return <Counter label="Hours" value={slotHours(value, hours)} min={minHours} max={b.hours} onChange={onChange} hint={`${minHours}-hour minimum · ${b.time}`} />;
}

/** Seasonal outdoor patio access, a spring-to-fall add-on for events. */
export function PatioToggle({ date, value, onChange }: { date?: ISO; value: boolean; onChange: (on: boolean) => void }) {
  if (!date) return null;
  if (!patioOffered(date))
    return <p className="patio-off">The seasonal outdoor patios are open spring through fall.</p>;
  return (
    <label className="patio">
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <strong>Add the seasonal outdoor patios</strong>
        <small>Two fenced-in patios with gas fireplaces, 100+ guests in all · spring through fall</small>
      </span>
      <em>+{money(venueFees.patio)}</em>
    </label>
  );
}

export const eventTypes = [...property.venue.idealFor.slice(0, 4).map((s) => s.replace(/ies$/, 'y').replace(/s$/, '')), 'Other celebration'];

export function EventTypeSelect({ value, onChange }: { value?: string; onChange: (v: string) => void }) {
  return (
    <label className="field">
      <span>Type of event</span>
      <select value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
        <option value="" disabled>
          Choose one
        </option>
        {eventTypes.map((t) => (
          <option key={t}>{t}</option>
        ))}
      </select>
    </label>
  );
}
