import { useState } from 'react';
import { addDays, addMonths, daysInMonth, fromISO, long, monthLabel, monthStart, today, type ISO } from '../lib/dates';
import { dayState, freeSlots, isPast, slotRate } from '../lib/booking';
import { isVenuePeak, venuePeakReason } from '../data/peak';
import { Icon } from './Icon';

export interface Range {
  start?: ISO;
  end?: ISO;
}

interface Props {
  value: Range;
  onChange: (r: Range) => void;
  /** 'paged' flips months with arrows, 'stack' scrolls a run of months (Airbnb's phone picker) */
  layout?: 'paged' | 'stack';
  /** Paged: months side by side once there's room (two collapses to one on phones) */
  months?: 1 | 2;
  /** Stack: how many months to list */
  ahead?: number;
  showPrices?: boolean;
  legend?: boolean;
  className?: string;
}

const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** The event calendar: one day at a time. A day with some time blocks taken
 *  shows a dot; a day with none left is struck through. */
export function Calendar({ value, onChange, layout = 'paged', months = 1, ahead = 12, showPrices, legend = true, className = '' }: Props) {
  const first = monthStart(today());
  const [view, setView] = useState<ISO>(() => monthStart(value.start ?? today()));

  function enabled(d: ISO): boolean {
    const s = dayState(d);
    return s === 'open' || s === 'partial';
  }

  function month(m: ISO) {
    const lead = fromISO(m).getDay();
    const n = daysInMonth(m);
    const cells: (ISO | null)[] = Array(lead).fill(null);
    for (let i = 0; i < n; i++) cells.push(addDays(m, i));
    return (
      <div className="cal-month" key={m}>
        <div className="cal-title">{monthLabel(m)}</div>
        <div className="cal-dow" aria-hidden="true">
          {DOW.map((d, i) => (
            <span key={i}>{d}</span>
          ))}
        </div>
        <div className="cal-grid" role="grid" aria-label={monthLabel(m)}>
          {cells.map((d, i) => (d ? day(d) : <span key={'b' + i} className="cal-blank" />))}
        </div>
      </div>
    );
  }

  function day(d: ISO) {
    const ok = enabled(d);
    const past = isPast(d);
    const booked = !past && !ok;
    const partial = !past && ok && dayState(d) === 'partial';
    // marked only where it can still be booked, so it never sits on a strike-through
    const peak = ok && !past && isVenuePeak(d);
    const isStart = d === value.start;
    const cls = ['cal-day', past && 'is-past', booked && 'is-booked', partial && 'is-partial', isStart && 'is-start', d === today() && 'is-today', peak && 'is-peak', showPrices && 'has-price']
      .filter(Boolean)
      .join(' ');
    // the lowest hourly rate among that day's open time blocks
    const price = showPrices && ok && !past ? '$' + Math.min(...freeSlots(d).map((s) => slotRate(d, s))) : null;
    const status = past ? 'past' : booked ? 'unavailable' : partial ? 'some times available' : 'available';
    return (
      <button key={d} type="button" className={cls} disabled={!ok} onClick={() => onChange({ start: d })} aria-pressed={isStart} aria-label={`${long(d)}, ${status}${peak ? `, peak date (${venuePeakReason(d)})` : ''}${isStart ? ', selected' : ''}`}>
        <span className="cal-n">{fromISO(d).getDate()}</span>
        {price && <span className="cal-p">{price}</span>}
        {partial && <span className="cal-dot" aria-hidden="true" />}
      </button>
    );
  }

  const shown = layout === 'stack' ? Array.from({ length: ahead }, (_, i) => addMonths(first, i)) : Array.from({ length: months }, (_, i) => addMonths(view, i));
  const canPrev = view > first;
  const canNext = view < addMonths(first, ahead - months);

  return (
    <div className={`cal cal--${layout} ${months === 2 ? 'cal--two' : ''} ${className}`}>
      {layout === 'paged' && (
        <div className="cal-nav">
          <button type="button" className="cal-arrow" onClick={() => setView(addMonths(view, -1))} disabled={!canPrev} aria-label="Previous month">
            <Icon name="chevL" size={20} />
          </button>
          <button type="button" className="cal-arrow" onClick={() => setView(addMonths(view, 1))} disabled={!canNext} aria-label="Next month">
            <Icon name="chevR" size={20} />
          </button>
        </div>
      )}
      <div className="cal-months">{shown.map(month)}</div>
      {legend && (
        <div className="cal-legend">
          <span>
            <i className="lg lg-open" /> Available
          </span>
          <span>
            <i className="lg lg-partial" /> Some times open
          </span>
          <span>
            <i className="lg lg-booked" /> Booked
          </span>
          <span>
            {showPrices ? <b className="lg-peak-price">$</b> : <i className="lg lg-peak" />} Peak date
          </span>
        </div>
      )}
    </div>
  );
}
