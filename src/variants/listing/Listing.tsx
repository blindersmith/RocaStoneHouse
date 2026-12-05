import { useEffect, useRef, useState } from 'react';
import { Link, Route, Routes, useNavigate } from 'react-router-dom';
import { property, galleryOrder, sections } from '../../data/property';
import { About, Amenities, BookingOptions, Facts, History, HostContact, IdealFor, Location, PriceFrom, StayText, ThingsToKnow, TimeBlocks, VenueText, WeddingCard, WeddingDetails } from '../../components/Content';
import { fromPrices, money, hourly } from '../../data/pricing';
import { Photo } from '../../components/Photo';
import { Lightbox } from '../../components/Lightbox';
import { Icon } from '../../components/Icon';
import { Calendar } from '../../components/Calendar';
import { Sheet } from '../../components/Sheet';
import { Counter, PriceBreakdown, maxGuests, guestHint } from '../../components/Checkout';
import { EventPart } from '../../components/Pickers';
import { Confirmed } from '../../components/Confirmed';
import { problem, quote, toParams, type Selection, calValue, calChange, slot, slotHours } from '../../lib/booking';
import { medium, short } from '../../lib/dates';
import { useFonts, useSelection, useTitle, useTop } from '../../lib/hooks';
import { ListingBook } from './ListingBook';
import './listing.css';

// The Classic Listing is the site's front page: everything hangs off the root.
export const BASE = '';

export default function Listing() {
  useFonts('family=Inter:wght@400;500;600;700');
  useTitle(property.title);
  return (
    <div className="variant v-listing">
      <Routes>
        <Route index element={<ListingPage />} />
        <Route path="book" element={<ListingBook />} />
        <Route
          path="confirmed/:ref"
          element={
            <>
              <TopBar />
              <Confirmed base={BASE} heading="Your request is in" backLabel="Back to the listing" />
            </>
          }
        />
      </Routes>
    </div>
  );
}

export function TopBar() {
  return (
    <header className="l-top">
      <Link to="/" className="l-logo">
        <Icon name="home" size={26} />
        <span>stonehouse</span>
      </Link>
      <TopMenu />
    </header>
  );
}

/** The menu at the top right: reach the owner, or sign in to manage bookings. */
function TopMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  const { host } = property;
  return (
    <div className="l-menu" ref={ref}>
      <button type="button" className="l-menu-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name={open ? 'close' : 'menu'} size={18} />
        <span>Menu</span>
      </button>
      {open && (
        <div className="l-menu-list" role="menu">
          {host.phone && (
            <a role="menuitem" href={host.phoneHref} onClick={() => setOpen(false)}>
              <Icon name="phone" size={18} /> Call {host.phone}
            </a>
          )}
          {host.email && (
            <a role="menuitem" href={`mailto:${host.email}`} onClick={() => setOpen(false)}>
              <Icon name="mail" size={18} /> Email the owner
            </a>
          )}
          <hr />
          <Link role="menuitem" to="/admin" onClick={() => setOpen(false)}>
            <Icon name="lock" size={18} /> Admin
          </Link>
        </div>
      )}
    </div>
  );
}

/** Where the reserve buttons go: the Request to book page, carrying the dates. */
export function useReserve() {
  const navigate = useNavigate();
  return (s: Selection) => navigate(`${BASE}/book?${toParams(s)}`);
}

/** "Jun 5 · Evening, 4 hrs" style summary for the bottom bar */
export function whenLabel(s: Selection): string | null {
  if (!s.date) return null;
  if (!s.slot) return short(s.date);
  return `${short(s.date)} · ${slot(s.slot).label}${hourly(s.slot) ? `, ${slotHours(s.slot, s.hours)} hrs` : ''}`;
}

function ListingPage() {
  useTop();
  const [sel, setSel] = useSelection();
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [more, setMore] = useState(false);
  const [datesOpen, setDatesOpen] = useState(false);
  const [weddingOpen, setWeddingOpen] = useState(false);
  const reserve = useReserve();
  const q = quote(sel);
  const ready = !problem(sel);
  const calHeading = sel.date ? medium(sel.date) : 'Choose your event date';
  const calSub = sel.date ? (sel.slot ? 'Set your hours, or pick another time' : 'Now pick a time block') : 'Prices shown are each day’s lowest hourly rate';

  function bottomAction() {
    if (ready) return reserve(sel);
    setDatesOpen(true);
  }

  return (
    <>
      <TopBar />

      {/* phones: swipeable photos edge to edge */}
      <div className="l-carousel">
        <div className="l-carousel-track">
          {galleryOrder.map((k, i) => (
            <Photo key={k} name={k} eager={i === 0} sizes="100vw" onClick={() => setLightbox(i)} className="l-carousel-slide" />
          ))}
        </div>
        <span className="l-count">{galleryOrder.length} photos</span>
      </div>

      <main className="l-wrap">
        <div className="l-titlebar">
          <h1>{property.title}</h1>
        </div>

        {/* desktop: the five-photo mosaic */}
        <div className="l-mosaic">
          {galleryOrder.slice(0, 5).map((k, i) => (
            <Photo key={k} name={k} eager={i === 0} sizes={i === 0 ? '50vw' : '25vw'} onClick={() => setLightbox(i)} className={'l-mosaic-' + i} />
          ))}
          <button type="button" className="l-showall" onClick={() => setLightbox(0)}>
            Show all photos
          </button>
        </div>

        <div className="l-cols">
          <div className="l-main">
            <section className="l-sec l-headline">
              <h2>Event venue in Roca, Nebraska</h2>
              <Facts className="l-facts" />
              <PriceFrom />
            </section>

            <section className="l-sec l-host">
              <Photo name="owners" sizes="96px" className="l-avatar l-avatar--photo" />
              <div>
                <strong>Hosted by {property.host.names}</strong>
                <small>
                  {property.place} · built {property.built}
                </small>
              </div>
            </section>

            <section className="l-sec" id="options">
              <h2>{sections.options}</h2>
              <BookingOptions />
            </section>

            <section className="l-sec">
              <h2>{sections.about}</h2>
              <About />
              <div className={'l-more' + (more ? ' is-open' : '')} id="history">
                <h3>{sections.history}</h3>
                <History />
              </div>
              <button type="button" className="l-link" onClick={() => setMore(!more)} aria-expanded={more} aria-controls="history">
                {more ? 'Show less' : 'Read the history'}
              </button>
            </section>

            <section className="l-sec">
              <h2>{sections.stay}</h2>
              <StayText />
            </section>

            <section className="l-sec">
              <h2>{sections.amenities}</h2>
              <Amenities className="l-amen" />
            </section>

            <section className="l-sec">
              <h2>{sections.venue}</h2>
              <div className="l-venue">
                <Photo name="venue" sizes="(min-width: 900px) 50vw, 100vw" className="l-venue-art" />
                <div>
                  <VenueText />
                  <IdealFor />
                </div>
              </div>
              <TimeBlocks className="l-blocks" />
              <a href="#dates" className="l-btn-outline">
                Check venue dates
              </a>
            </section>

            <section className="l-sec" id="dates">
              <h2>{sections.book}</h2>
              <p className="l-cal-head">
                <strong>{calHeading}</strong> · <span className="l-muted">{calSub}</span>
              </p>
              <Calendar
                showPrices
                months={2}
                value={calValue(sel)}
                onChange={(r) => setSel(calChange(sel, r))}
              />
              {sel.date && (
                <div className="l-slots">
                  <EventPart sel={sel} setSel={setSel} />
                </div>
              )}
              {sel.date && (
                <button type="button" className="l-link l-clear" onClick={() => setSel({ ...sel, date: undefined, slot: undefined, hours: undefined })}>
                  Clear dates
                </button>
              )}
            </section>

            <section className="l-sec">
              <h2>{sections.location}</h2>
              <Location />
            </section>

            <section className="l-sec">
              <h2>{sections.host}</h2>
              <HostContact className="l-host-card" />
            </section>

            <section className="l-sec">
              <h2>{sections.know}</h2>
              <ThingsToKnow />
            </section>
          </div>

          {/* desktop: the reserve card that follows the page */}
          <aside className="l-aside">
            {/* the card and its note stick together, so nothing slides under the card */}
            <div className="l-aside-in">
            <div className="l-card">
              <div className="l-card-price">
                <strong>{q ? money(q.total) : 'From ' + money(fromPrices.venue)}</strong> <span>{q ? 'event total' : 'per hour'}</span>
              </div>
              <button type="button" className="l-datebox" onClick={() => setDatesOpen(true)}>
                <span>
                  <small>DATE</small>
                  {sel.date ? medium(sel.date) : 'Add date'}
                </span>
                <span>
                  <small>TIME</small>
                  {sel.slot ? slot(sel.slot).label + (hourly(sel.slot) ? `, ${slotHours(sel.slot, sel.hours)} hrs` : '') : 'Add time'}
                </span>
              </button>
              <div className="l-guestbox">
                <Counter label="Guests" value={sel.guests} max={maxGuests} onChange={(guests) => setSel({ ...sel, guests })} hint={guestHint} />
              </div>
              <button type="button" className="btn-primary l-reserve" onClick={bottomAction}>
                {ready ? 'Reserve' : 'Check availability'}
              </button>
              {ready && <p className="l-nocharge">You won’t be charged yet</p>}
              <PriceBreakdown q={q} />
            </div>
            {/* the wedding package, collapsed, follows the page with the card;
                its full details open over the page */}
            <WeddingCard className="l-wedding-side" onOpen={() => setWeddingOpen(true)} />
            <p className="l-aside-note">
              <Icon name="bed" size={18} /> Staying the night?{' '}
              <a href={property.stay.airbnb.url} target="_blank" rel="noopener">
                Book the upstairs on Airbnb
              </a>
            </p>
            </div>
          </aside>
        </div>
      </main>

      <footer className="l-foot">
        <p>
          © {property.name} · {property.address.street}, {property.address.city}, NE
        </p>
      </footer>

      {/* phones: the reserve bar pinned to the bottom */}
      <div className="l-bar">
        <div className="l-bar-info">
          <strong>{q ? money(q.total) : `From ${money(fromPrices.venue)}/hr`}</strong>
          <span>{whenLabel(sel) ?? 'Add dates for prices'}</span>
        </div>
        <button type="button" className="btn-primary" onClick={bottomAction}>
          {ready ? 'Reserve' : 'Check availability'}
        </button>
      </div>

      <DatesSheet open={datesOpen} onClose={() => setDatesOpen(false)} sel={sel} setSel={setSel} onDone={(s) => (problem(s) ? setDatesOpen(false) : (setDatesOpen(false), reserve(s)))} />

      <Sheet open={weddingOpen} onClose={() => setWeddingOpen(false)} title="Wedding Weekend Package" className="l-wedding-sheet">
        <WeddingDetails />
      </Sheet>

      <Lightbox items={galleryOrder} index={lightbox} onClose={() => setLightbox(null)} />
    </>
  );
}

/** The full-screen date picker phones get from "Check availability":
 *  a scrolling run of months, like Airbnb's. */
export function DatesSheet({ open, onClose, sel, setSel, onDone }: { open: boolean; onClose: () => void; sel: Selection; setSel: (s: Selection) => void; onDone: (s: Selection) => void }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      size="full"
      title="Select a date and time"
      className="l-dates"
      footer={
        <>
          <button type="button" className="l-link" onClick={() => setSel({ ...sel, date: undefined, slot: undefined, hours: undefined })}>
            Clear
          </button>
          <button type="button" className="btn-primary" onClick={() => onDone(sel)}>
            {problem(sel) ? 'Save' : 'Reserve'}
          </button>
        </>
      }
    >
      <p className="l-muted l-sheet-sub">{sel.date ? medium(sel.date) : 'Tap a date to see open times'}</p>
      {/* the calendar below is a long run of months: the event step sits up
          here, next to what was just tapped */}
      {sel.date && (
        <div className="l-slots l-slots--top">
          <EventPart sel={sel} setSel={setSel} />
        </div>
      )}
      <div className="l-sheet-cal">
        <Calendar
          layout="stack"
          ahead={12}
          legend={false}
          showPrices
          value={calValue(sel)}
          onChange={(r) => setSel(calChange(sel, r))}
        />
      </div>
      <Counter label="Guests" value={sel.guests} max={maxGuests} onChange={(guests) => setSel({ ...sel, guests })} hint={guestHint} />
    </Sheet>
  );
}
