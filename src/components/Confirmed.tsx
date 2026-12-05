import { Link, useLocation, useParams } from 'react-router-dom';
import { loadRequest, type Request } from '../lib/submit';
import { bookingSections } from '../lib/email';
import { quote } from '../lib/booking';
import { property } from '../data/property';
import { useTop } from '../lib/hooks';
import { Icon } from './Icon';
import { Photo } from './Photo';
import { PriceBreakdown } from './Checkout';

/** The last page of every booking: the request has gone to the owner by
 *  email and onto their admin page, and this shows exactly what was sent. */
export function Confirmed({ base, backLabel = 'Back to the Stone House' }: { base: string; heading?: string; backLabel?: string }) {
  useTop();
  const { ref = '' } = useParams();
  const state = useLocation().state as Request | null;
  const r = state?.ref === ref ? state : loadRequest(ref);

  if (!r)
    return (
      <section className="confirmed">
        <h1>Request {ref}</h1>
        <p className="confirmed-ref">This request was made on another device or browser, so its details aren’t here. The owner has it.</p>
        <Link className="btn-secondary" to={base || '/'}>
          {backLabel}
        </Link>
      </section>
    );

  const s = r.selection;
  const q = quote(s);

  return (
    <section className="confirmed confirmed--send">
      <div className="confirmed-mark">
        <Icon name="check" size={28} />
      </div>
      <h1>Request sent</h1>
      <p className="confirmed-ref">
        Request <strong>{r.ref}</strong>
      </p>
      <p className="confirmed-note">
        Thanks, {r.contact.name.split(' ')[0]}. Your request went to the owner, who replies to <strong>{r.contact.email}</strong>
        {r.contact.phone ? ' or calls you' : ''} to confirm your dates. Nothing has been charged.
      </p>

      <article className="send-card">
        <div className="send-card-head">
          <Photo name="venue" sizes="160px" className="send-card-img" eager />
          <div>
            <small>Event venue</small>
            <strong>{property.title}</strong>
            <small>
              {property.address.street}, {property.address.city}, NE
            </small>
          </div>
        </div>
        {bookingSections(s).map((sec) => (
          <div className="send-sec" key={sec.title}>
            <h2>{sec.title}</h2>
            <dl>
              {sec.rows.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
        <div className="send-sec">
          <h2>Your details</h2>
          <dl>
            <div>
              <dt>Name</dt>
              <dd>{r.contact.name}</dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>{r.contact.email}</dd>
            </div>
            {r.contact.phone && (
              <div>
                <dt>Phone</dt>
                <dd>{r.contact.phone}</dd>
              </div>
            )}
          </dl>
          {r.contact.message.trim() && <p className="send-msg">“{r.contact.message.trim()}”</p>}
        </div>
        {q && (
          <div className="send-sec">
            <h2>Estimated price</h2>
            <PriceBreakdown q={q} />
          </div>
        )}
      </article>

      <ol className="confirmed-next">
        <li>
          <strong>The owner confirms your dates</strong> by email or phone. Nothing has been charged.
        </li>
        <li>
          <strong>Payment is arranged directly.</strong> Events reserve with 50% of the rental and a $100 refundable security deposit.
        </li>
      </ol>
      {(property.host.phone || property.host.email) && (
        <div className="confirmed-contact">
          {property.host.phone && (
            <a href={property.host.phoneHref}>
              <Icon name="phone" size={18} /> {property.host.phone}
            </a>
          )}
          {property.host.email && (
            <a href={`mailto:${property.host.email}`}>
              <Icon name="mail" size={18} /> {property.host.email}
            </a>
          )}
        </div>
      )}
      <Link className="btn-secondary" to={base || '/'}>
        {backLabel}
      </Link>
    </section>
  );
}
