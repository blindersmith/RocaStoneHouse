import { facts, location, property, thingsToKnow, wedding } from '../data/property';
import { fromPrices, hourly, minHours, money, payments, venueFees, venueRates, venueSlots, weddingPackage, type VenueDay } from '../data/pricing';
import { Icon } from './Icon';
import { Photo } from './Photo';

// The page's content, one component per block (class names start with c-).
// The listing's stylesheet decides how they look.

/** Six quick facts: two even rows of three, or one row of six with `row`
 *  where the layout gives them the full page width. */
export function Facts({ className = '', row }: { className?: string; row?: boolean }) {
  return (
    <dl className={'c-facts ' + (row ? 'c-facts--row ' : '') + className}>
      {facts.map((f) => (
        <div key={f.label}>
          <dt>{f.label}</dt>
          <dd>{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function PriceFrom({ className = '' }: { className?: string }) {
  return (
    <p className={'c-from ' + className}>
      Events from <strong>{money(fromPrices.venue)}</strong>/hour · Wedding weekends <strong>{money(weddingPackage.price)}</strong> · Upstairs stays on Airbnb
    </p>
  );
}

export function About() {
  return (
    <>
      <p className="c-about">{property.intro}</p>
      <BookEither />
    </>
  );
}

/** Says plainly what's booked here (the downstairs venue) and where the
 *  upstairs rental is booked (Airbnb). */
export function BookEither({ className = '' }: { className?: string }) {
  return (
    <p className={'c-either ' + className}>
      <Icon name="calendar" size={18} />
      <span>
        <strong>Book the downstairs event venue right here, by the hour or for the full day.</strong> The upstairs rental is booked through{' '}
        <a href={property.stay.airbnb.url} target="_blank" rel="noopener">
          Airbnb
        </a>
        , and the {weddingPackage.days}-day wedding weekend, with both floors, is booked with the owner.
      </span>
    </p>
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
      <WeddingWeekend />
    </>
  );
}

/** The wedding weekend package: the whole house for three days, booked with
 *  the owner rather than through the venue calendar. */
export function WeddingWeekend({ className = '' }: { className?: string }) {
  const { phone, phoneHref, email } = property.host;
  return (
    <section className={'c-wedding ' + className} aria-labelledby="c-wedding-h">
      <p className="c-wedding-kicker">Wedding Weekend Package</p>
      <h3 id="c-wedding-h">
        The whole Stone House, three days, <span className="c-wedding-price">{money(weddingPackage.price)}</span>
      </h3>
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
        To book the wedding weekend, call{' '}
        <a href={phoneHref}>{phone}</a> or email <a href={`mailto:${email}?subject=${encodeURIComponent('Wedding weekend package')}`}>{email}</a>.
      </p>
    </section>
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
