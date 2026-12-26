import { facts, location, property, thingsToKnow, wedding } from '../data/property';
import { fromPrices, hourly, minHours, money, payments, venueFees, venueRates, venueSlots, weddingPackage, type VenueDay } from '../data/pricing';
import { Icon } from './Icon';
import { Photo } from './Photo';

// The page's content, one component per block (class names start with c-).
// The listing's stylesheet decides how they look.

/** The quick facts: eight boxes, two across on phones and four across where
 *  the table has the room (it measures itself, so beside the desktop reserve
 *  card it stays two across). A linked fact is tappable as a whole box. */
export function Facts({ className = '' }: { className?: string }) {
  return (
    <div className="c-facts-wrap">
      <dl className={'c-facts ' + className}>
        {facts.map((f) => (
          <div key={f.label} className={f.href ? 'c-fact--link' : undefined}>
            <dt>{f.label}</dt>
            <dd>
              {f.href ? (
                <a href={f.href} target="_blank" rel="noopener">
                  {f.value}
                </a>
              ) : (
                f.value
              )}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function About() {
  return (
    <>
      <p className="c-about">{property.intro}</p>
    </>
  );
}

/** The three ways to book the Stone House, the Booking options section
 *  above About this place, all the same size: the wedding weekend (both floors, with the owner;
 *  collapsed, it opens in place), the event venue alone (right here), and
 *  the upstairs alone (on Airbnb). */
export function BookingOptions({ className = '' }: { className?: string }) {
  return (
    <ul className={'c-options ' + className} aria-label="Ways to book">
      <li>
        <WeddingWeekend id="wedding" />
      </li>
      <li>
        <a className="c-option" href="#dates">
          <Icon name="calendar" />
          <span className="c-option-text">
            <strong>Event venue only</strong>
            <span>Downstairs, by the hour from {money(fromPrices.venue)} or the full day, booked right here</span>
          </span>
          <span className="c-option-go">Check dates</span>
        </a>
      </li>
      <li>
        <a className="c-option" href={property.stay.airbnb.url} target="_blank" rel="noopener">
          <Icon name="bed" />
          <span className="c-option-text">
            <strong>Airbnb</strong>
            <span>The upstairs only, for overnight stays</span>
          </span>
          <span className="c-option-go">Click here to book Airbnb</span>
        </a>
      </li>
    </ul>
  );
}

export function History() {
  return (
    <>
      {property.history.map((p) => (
        <p key={p}>{p}</p>
      ))}
    </>
  );
}

/** The upstairs rental isn't booked here: one line and the Airbnb card. */
export function StayText() {
  return (
    <>
      <p>{property.stay.summary}</p>
      <AirbnbCard />
    </>
  );
}

/** The upstairs rental is booked on Airbnb: a link card that previews the
 *  listing (its photo, name, size and rating) and opens it in a new tab. */
export function AirbnbCard({ className = '' }: { className?: string }) {
  const a = property.stay.airbnb;
  return (
    <a className={'c-airbnb ' + className} href={a.url} target="_blank" rel="noopener">
      <Photo name={a.photo} sizes="(min-width: 900px) 360px, 100vw" className="c-airbnb-photo" />
      <span className="c-airbnb-body">
        <span className="c-airbnb-tag">
          <Icon name="home" size={16} /> Upstairs rental · booked on Airbnb
        </span>
        <strong className="c-airbnb-title">{a.title}</strong>
        <span className="c-airbnb-meta">{a.meta}</span>
        <span className="c-airbnb-rating">
          <span aria-hidden="true">★</span> {a.rating} · {a.reviews} · {a.badge}
        </span>
        <span className="c-airbnb-cta">
          See dates and prices <Icon name="arrow" size={16} />
        </span>
      </span>
    </a>
  );
}

export function Amenities({ className = '' }: { className?: string }) {
  return (
    <ul className={'c-amenities ' + className}>
      {property.amenities.map((a) => (
        <li key={a.label}>
          <Icon name={a.icon} />
          <span>{a.label}</span>
        </li>
      ))}
    </ul>
  );
}

export function VenueText() {
  return (
    <>
      <p>{property.venue.summary}</p>
      {property.venue.body.map((p) => (
        <p key={p}>{p}</p>
      ))}
    </>
  );
}

/** The wedding weekend package in full: the owner's words, the three days,
 *  and how to book it (with the owner, not through the venue calendar). */
export function WeddingDetails({ className = '' }: { className?: string }) {
  const { phone, phoneHref, email } = property.host;
  return (
    <div className={'c-wedding-body ' + className}>
      <p>{wedding.intro}</p>
      <ol className="c-wedding-days">
        {wedding.days.map((d) => (
          <li key={d.title}>
            <strong>{d.title}</strong>
            <span>{d.text}</span>
          </li>
        ))}
      </ol>
      {wedding.body.map((p) => (
        <p key={p}>{p}</p>
      ))}
      <p className="c-wedding-ask">
        To book the wedding weekend:
        <span className="c-wedding-contact">
          <a href={`mailto:${email}?subject=${encodeURIComponent('Wedding weekend package')}`}>{email}</a>
          <a href={phoneHref}>{phone}</a>
        </span>
      </p>
    </div>
  );
}

/** The wedding weekend as one of the Booking options rows: collapsed to the
 *  same size as the other two, it opens the full package in place. */
export function WeddingWeekend({ className = '', id }: { className?: string; id?: string }) {
  return (
    <details className={'c-wedding c-wedding--row ' + className} id={id}>
      <summary className="c-option">
        <Icon name="heart" />
        <span className="c-option-text">
          <strong>Stone House Wedding Weekend Package</strong>
          <span>
            The whole house: {weddingPackage.days} days downstairs, {weddingPackage.nights} nights upstairs, both patios ·{' '}
            <strong className="c-wedding-price">{money(weddingPackage.price)}</strong>
          </span>
        </span>
        <span className="c-option-go c-wedding-more">
          <span className="c-wedding-more-closed">See the package</span>
          <span className="c-wedding-more-open">Show less</span>
          <Icon name="chevD" size={16} />
        </span>
      </summary>
      <WeddingDetails />
    </details>
  );
}

/** The wedding weekend's quick facts, small enough to ride under the reserve
 *  card on desktop. It opens the full package over the page (`onOpen`)
 *  rather than growing, so the pinned card never outgrows the screen. */
export function WeddingCard({ className = '', onOpen }: { className?: string; onOpen: () => void }) {
  return (
    <button type="button" className={'c-wedding c-wedding--card ' + className} onClick={onOpen} aria-haspopup="dialog">
      <span className="c-wedding-kicker">Wedding Weekend Package</span>
      <span className="c-wedding-line">
        The whole Stone House, {weddingPackage.days} days · <strong className="c-wedding-price">{money(weddingPackage.price)}</strong>
      </span>
      <span className="c-wedding-quick">
        {weddingPackage.days} days downstairs · {weddingPackage.nights} nights upstairs · both patios
      </span>
      <span className="c-wedding-more">
        See what’s included <Icon name="chevR" size={16} />
      </span>
    </button>
  );
}

export function IdealFor({ className = '' }: { className?: string }) {
  return (
    <ul className={'c-ideal ' + className}>
      {property.venue.idealFor.map((t) => (
        <li key={t}>{t}</li>
      ))}
    </ul>
  );
}

const venueRows: [VenueDay, string][] = [
  ['weekday', 'Sun–Thu'],
  ['weekend', 'Fri–Sat'],
  ['peak', 'Peak dates'],
];

/** Event rates by day and time block, from the rate sheet: mornings and
 *  evenings by the hour, a full day flat. */
export function TimeBlocks({ className = '' }: { className?: string }) {
  return (
    <div className={'c-rates ' + className}>
      <table>
        <caption>Event rates</caption>
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">Day</span>
            </th>
            {venueSlots.map((s) => (
              <th scope="col" key={s.id}>
                {s.label}
                <small>{s.time}</small>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {venueRows.map(([d, label]) => (
            <tr key={d}>
              <th scope="row">{label}</th>
              {venueSlots.map((s) => (
                <td key={s.id}>
                  {money(venueRates[d][s.id])}
                  {hourly(s.id) && <small>/hr</small>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="c-rates-note">
        Mornings and evenings are by the hour, {minHours}-hour minimum. <strong>Wedding weekend package</strong>: {weddingPackage.days} days downstairs, {weddingPackage.nights} nights upstairs and both patios, {money(weddingPackage.price)}, booked with the owner.
      </p>
      <p className="c-rates-note">
        Plus {money(venueFees.cleaning)} cleaning and a {money(venueFees.securityDeposit)} refundable security deposit. {Math.round(venueFees.depositShare * 100)}% of the rental reserves your date. Seasonal patio access (spring–fall) +
        {money(venueFees.patio)}. Cards add {Math.round(payments.cardFee * 100)}%.
      </p>
    </div>
  );
}

export function ThingsToKnow({ className = '' }: { className?: string }) {
  return (
    <div className={'c-know ' + className}>
      {thingsToKnow.map((g) => (
        <div key={g.title}>
          <h3>{g.title}</h3>
          <ul>
            {g.items.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function Location({ map = true, className = '' }: { map?: boolean; className?: string }) {
  return (
    <div className={'c-location ' + className}>
      {map && <iframe className="c-map" title={`Map of ${location.line}`} loading="lazy" src={location.embed} />}
      <p className="c-address">
        <Icon name="pin" size={20} />
        <strong>{location.line}</strong>
      </p>
      <p>{location.blurb}</p>
      <a className="c-directions" href={property.mapsUrl} target="_blank" rel="noreferrer">
        Get directions →
      </a>
    </div>
  );
}

/** Meet your hosts: the owners' card, laid out like their Airbnb profile
 *  card (photo, names, reviews and rating). It isn't a link: the owners
 *  want visitors kept on this page. Beside it, their story and how to
 *  reach them. */
export function HostContact({ className = '' }: { className?: string }) {
  const { phone, phoneHref, email, names, bio, reviews, rating } = property.host;
  return (
    <div className={'c-host ' + className}>
      <div className="c-host-card">
        <span className="c-host-who">
          <Photo name="owners" sizes="160px" className="c-host-photo" />
          <strong>{names}</strong>
          <span>Hosts</span>
        </span>
        <span className="c-host-stats">
          <span>
            <b>{reviews}</b> Reviews
          </span>
          <span>
            <b>
              {rating}
              <span aria-hidden="true"> ★</span>
            </b>{' '}
            Rating
          </span>
          <span>
            <b>40+</b> Years in Roca
          </span>
        </span>
      </div>
      <div className="c-host-text">
        <p className="c-host-note">{bio}</p>
        <p className="c-host-note">Questions about a date, an event or the wedding weekend? Call or email, or send a request from the booking section and we’ll get back to you to confirm.</p>
        <div className="c-host-links">
          {phone && (
            <a href={phoneHref}>
              <Icon name="phone" size={18} /> {phone}
            </a>
          )}
          {email && (
            <a href={`mailto:${email}`}>
              <Icon name="mail" size={18} /> {email}
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
