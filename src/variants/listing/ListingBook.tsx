import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { property } from '../../data/property';

import { Photo } from '../../components/Photo';
import { Icon } from '../../components/Icon';
import { ContactFields, Counter, FormError, PaymentInfo, PriceBreakdown, SubmitButton, emptyContact, maxGuests, useSubmit, guestHint } from '../../components/Checkout';
import { EventTypeSelect } from '../../components/Pickers';
import { problem, quote, toParams, slotText } from '../../lib/booking';
import { medium } from '../../lib/dates';
import { useSelection, useTop } from '../../lib/hooks';
import { BASE, DatesSheet, TopBar } from './Listing';

export function ListingBook() {
  useTop();
  const navigate = useNavigate();
  const [sel, setSel] = useSelection();
  const [contact, setContact] = useState(emptyContact);
  const [datesOpen, setDatesOpen] = useState(false);
  const { submit, sending, error } = useSubmit('Classic Listing', BASE);
  const q = quote(sel);
  const missing = problem(sel);
  const eventWhen = sel.date ? `${medium(sel.date)}${sel.slot ? ' · ' + slotText(sel.slot, sel.hours) : ''}` : 'Add a date';

  return (
    <>
      <TopBar />
      <main className="lb-wrap">
        <div className="lb-head">
          <button type="button" className="lb-back" onClick={() => navigate(`${BASE}?${toParams(sel)}`)} aria-label="Back to listing">
            <Icon name="back" size={20} />
          </button>
          <h1>Request to book</h1>
        </div>

        <form
          className="lb-cols"
          onSubmit={(e) => {
            e.preventDefault();
            submit(sel, contact);
          }}
        >
          <div className="lb-main">
            {/* phones see the summary first, desktop sees it on the right */}
            <div className="lb-summary lb-summary--top">
              <Summary />
            </div>

            <section className="lb-sec">
              <h2>Your event</h2>
              <div className="lb-row">
                <div>
                  <strong>Date and time</strong>
                  <p>{eventWhen}</p>
                </div>
                <button type="button" className="l-link" onClick={() => setDatesOpen(true)}>
                  Edit
                </button>
              </div>
              <div className="lb-guests">
                <Counter label="Party size" value={sel.guests} max={maxGuests} onChange={(guests) => setSel({ ...sel, guests })} hint={guestHint} />
              </div>
              <EventTypeSelect value={sel.eventType} onChange={(eventType) => setSel({ ...sel, eventType })} />
              {missing && <p className="lb-missing">{missing} to see your total.</p>}
            </section>

            <section className="lb-sec">
              <PaymentInfo />
            </section>

            <section className="lb-sec">
              <h2>Required for your event</h2>
              <ContactFields
                value={contact}
                onChange={setContact}
                messageLabel="Message the owner"
                messageHint="Tell us about the event: setup time, tables, anything you need."
              />
            </section>

            <section className="lb-sec">
              <h2>Ground rules</h2>
              <p>We ask every guest to remember a few simple things about what makes a great guest.</p>
              <ul className="l-plain">
                <li>Follow the house rules</li>
                <li>Treat the place like your own. It has been here since {property.built}.</li>
                <li>Be considerate of our neighbors; there are no set quiet hours</li>
              </ul>
            </section>

            <section className="lb-sec lb-submit">
              <p className="l-muted lb-fine">
                Your request goes to the owner, who confirms your dates. Nothing is charged online. By selecting the button you agree to the house rules.
              </p>
              <FormError error={error} />
              <SubmitButton sending={sending} className="lb-go">
                Request to book
              </SubmitButton>
            </section>
          </div>

          <aside className="lb-aside">
            <div className="lb-summary">
              <Summary />
            </div>
          </aside>
        </form>
      </main>

      <DatesSheet open={datesOpen} onClose={() => setDatesOpen(false)} sel={sel} setSel={setSel} onDone={() => setDatesOpen(false)} />
    </>
  );

  function Summary() {
    return (
      <>
        <div className="lb-mini">
          <Photo name="venue" sizes="120px" className="lb-mini-img" />
          <div>
            <small>Event venue</small>
            <strong>{property.title}</strong>
            <small className="l-muted">
              Built {property.built} · {property.place}
            </small>
          </div>
        </div>
        <h3>Price details</h3>
        {q ? <PriceBreakdown q={q} /> : <p className="l-muted">Add a date and time to see the price.</p>}
        <p className="lb-back-link">
          <Link to={`${BASE}?${toParams(sel)}`}>Back to the listing</Link>
        </p>
      </>
    );
  }
}
