import { useEffect, useRef, useState } from 'react';
import { photos, type PhotoKey } from '../data/property';
import { photoSrc } from './Photo';
import { Icon } from './Icon';
import { Portal } from './Portal';

interface Props {
  items: PhotoKey[];
  index: number | null;
  onClose: () => void;
  className?: string;
}

/** Full-screen photo viewer, laid out like Airbnb's: black, Close at the top
 *  left, "3 / 9" at the top center, the photo as large as fits with its
 *  caption under it, and round outlined arrows at the sides on desktop (each
 *  hidden at its end). Phones swipe: that's native horizontal scroll-snap,
 *  which behaves the same in Safari, Chrome and the Facebook/Instagram
 *  WebViews without any touch handling of our own. Arrow keys and Escape work
 *  on desktop. */
export function Lightbox({ items, index, onClose, className = '' }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const open = index !== null;
  const [at, setAt] = useState(index ?? 0);

  useEffect(() => {
    if (!open || !track.current) return;
    const el = track.current;
    const start = Math.min(Math.max(0, index ?? 0), items.length - 1);
    el.scrollLeft = el.clientWidth * start;
    setAt(start);
    // the counter follows the photo in view, however it got there
    const onScroll = () => setAt(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') el.scrollBy({ left: el.clientWidth, behavior: 'smooth' });
      if (e.key === 'ArrowLeft') el.scrollBy({ left: -el.clientWidth, behavior: 'smooth' });
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('keydown', key);
    return () => {
      el.removeEventListener('scroll', onScroll);
      window.removeEventListener('keydown', key);
    };
  }, [open, index, onClose, items.length]);

  if (!open) return null;
  const step = (n: number) => track.current?.scrollBy({ left: n * track.current.clientWidth, behavior: 'smooth' });
  const first = at <= 0;
  const last = at >= items.length - 1;

  return (
    <Portal>
      <div className={'lightbox ' + className} role="dialog" aria-modal="true" aria-label="Photos">
        <div className="lb-top">
          <button type="button" className="lb-close" onClick={onClose} aria-label="Close photos">
            <Icon name="close" size={16} />
            <span>Close</span>
          </button>
          <span className="lb-count" aria-live="polite">
            {at + 1} / {items.length}
          </span>
        </div>
        <div className="lb-track" ref={track}>
          {items.map((k, i) => (
            <figure className="lb-slide" key={k} aria-label={`Photo ${i + 1} of ${items.length}`}>
              <img
                src={photoSrc(k, 1600)}
                srcSet={`${photoSrc(k, 960)} 960w, ${photoSrc(k, 1600)} 1600w`}
                sizes="(min-width: 1100px) 1000px, 100vw"
                alt={photos[k].alt}
                loading={Math.abs(i - at) <= 1 ? 'eager' : 'lazy'}
                decoding="async"
              />
              <figcaption>{photos[k].caption}</figcaption>
            </figure>
          ))}
        </div>
        <button type="button" className={'lb-arrow lb-prev' + (first ? ' is-end' : '')} onClick={() => step(-1)} aria-label="Previous photo" disabled={first}>
          <Icon name="chevL" size={18} />
        </button>
        <button type="button" className={'lb-arrow lb-next' + (last ? ' is-end' : '')} onClick={() => step(1)} aria-label="Next photo" disabled={last}>
          <Icon name="chevR" size={18} />
        </button>
      </div>
    </Portal>
  );
}
