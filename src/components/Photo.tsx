import { photos, type PhotoKey } from '../data/property';

interface Props {
  name: PhotoKey;
  /** Hint for which width to fetch, as an <img sizes> value */
  sizes?: string;
  className?: string;
  eager?: boolean;
  onClick?: () => void;
}

export const photoSrc = (name: PhotoKey, w: 480 | 960 | 1600 = 960) => `${import.meta.env.BASE_URL}photos/${name}-${w}.webp`;

/** A listing photo that fills its box (object-fit: cover). Give the box a
 *  size or aspect ratio in CSS. */
export function Photo({ name, sizes = '100vw', className = '', eager, onClick }: Props) {
  const img = (
    <img
      src={photoSrc(name)}
      srcSet={`${photoSrc(name, 480)} 480w, ${photoSrc(name, 960)} 960w, ${photoSrc(name, 1600)} 1600w`}
      sizes={sizes}
      alt={photos[name].alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      width={1600}
      height={1200}
      style={photos[name].pos ? { objectPosition: photos[name].pos } : undefined}
    />
  );
  if (!onClick) return <div className={'photo ' + className}>{img}</div>;
  return (
    <button type="button" className={'photo photo--btn ' + className} onClick={onClick} aria-label={`Open photo: ${photos[name].caption}`}>
      {img}
    </button>
  );
}
