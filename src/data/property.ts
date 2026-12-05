// Everything the site says about the place lives here, so a fact is
// corrected once. Facts and photos come from the owner (rate sheets and photo
// set, Oct 2026). Nothing here is made up.
import { fromPrices, minHours, money, payments, venueFees, weddingPackage } from './pricing';
import { venuePeakSummary } from './peak';

export const property = {
  name: 'The Historic Stone House',
  place: 'Roca, Nebraska',
  title: 'The Historic Stone House in Roca, Nebraska',
  tagline: 'Where History Meets Hospitality',
  built: 1879,
  address: { street: '4161 Main Street', city: 'Roca', state: 'NE', zip: '68430' },
  mapsUrl: 'https://www.google.com/maps/search/?api=1&query=4161+Main+Street+Roca+NE+68430',
  intro:
    'Experience a unique piece of Nebraska history at 4161 Main Street. This stone building was built in 1879 as a blacksmith shop. Today its ground floor is an event venue for birthdays, graduations, reunions, showers and wedding celebrations, with two fenced-in outdoor patios for the warmer months.',
  history: [
    'In 1879, when Roca was a young village on the Nebraska prairie, this building went up in stone as the town blacksmith shop. Blacksmiths shod horses, mended plows and forged the hardware a farming community ran on, so a shop like this sat at the center of daily life.',
    'More than a century later, the same stone walls hold a ground-floor gathering space, with a rental upstairs. The building has been adapted for modern use, and its character has been kept.',
  ],
  /** The upstairs rental: not booked here. One line, and the Airbnb card. */
  stay: {
    summary: 'The upstairs rental, right above the venue, sleeps up to six and is booked separately on Airbnb. It’s handy for out-of-town family or the guests of honor.',
    /** The upstairs is booked on Airbnb. The card on the page previews the
     *  listing with these, copied from it (Dec 2026); update them if it changes. */
    airbnb: {
      url: 'https://www.airbnb.com/rooms/1807384856491721250',
      title: 'Stonehouse in Roca NE',
      meta: 'Entire rental unit · 6 guests · 1 bedroom · 3 beds · 1 bath',
      rating: '5.0',
      reviews: '8 reviews',
      badge: 'Guest favorite',
      photo: 'great-room' as PhotoKey,
    },
  },
  /** The venue's amenities, for the Amenities section (icons from Icon) */
  amenities: [
    { icon: 'users', label: 'Up to 50 guests inside' },
    { icon: 'fire', label: 'Two fenced-in patios with gas fireplaces: 100+ inside and out (seasonal)' },
    { icon: 'table', label: `Tables and chairs for ${venueFees.tablesAndChairsFor} provided` },
    { icon: 'kitchen', label: 'Refrigerator, ice maker and counter space' },
    { icon: 'cake', label: 'Outside catering welcome' },
    { icon: 'heart', label: 'Bring your own alcohol, 21+ (signed form)' },
    { icon: 'car', label: 'Off-street parking for 12–15 vehicles' },
    { icon: 'beam', label: 'An 1879 stone building with a wood ceiling' },
  ],
  venue: {
    headline: 'The Downstairs Event Venue',
    summary:
      'The ground floor is an event space for life’s special moments: room for up to 50 guests inside and 100+ with the outdoor patios (seasonal), in an 1879 stone building that makes any gathering feel like an occasion.',
    body: [
      `Tables and chairs for ${venueFees.tablesAndChairsFor} are provided inside; you set them up and take them down. There’s a refrigerator, an ice maker and counter space for food and drinks.`,
      `Both fenced-in outdoor patios, each with a gas fireplace and patio furniture, are open spring through fall for an extra ${money(venueFees.patio)}. Outside catering is welcome, and outside alcohol is allowed when the renter signs a responsibility form. Off-street parking fits 12–15 vehicles.`,
      'Planning a wedding? The wedding weekend package gives you the whole house, upstairs and down, for three days.',
    ],
    idealFor: ['Birthday parties', 'Graduation parties', 'Family reunions', 'Wedding receptions', 'Private parties and celebrations'],
  },
  // The owner's public contact details (given Oct 27). Anything left empty is
  // hidden on the site; booking requests also reach the owner through the form.
  host: {
    phone: '(402) 417-3377',
    phoneHref: 'tel:+14024173377',
    email: 'jfunk@tg-1.com',
    /** Meet your hosts, as on their Airbnb profile (Dec 2026) */
    names: 'Jeff & Anne',
    bio: 'We have lived in the Roca area for 40+ years, and having our children and grandchildren all live within 20 minutes of where they were raised has been a blessing. We are honored to have the opportunity to carry on the history of a truly one-of-a-kind historic building.',
    reviews: 8,
    rating: '5.0',
  },
  // Where booking request emails go: the owner. The address Netlify actually
  // sends to is the booking-request form's email notification; keep the two
  // the same.
  bookingEmail: 'jfunk@tg-1.com',
};

export type PhotoKey =
  | 'owners'
  | 'front'
  | 'exterior'
  | 'venue'
  | 'venue-bar'
  | 'venue-counter'
  | 'patio'
  | 'patio-night'
  | 'side-patio'
  | 'great-room';

/** pos: the focal point kept in view when a photo is cropped to its frame */
export const photos: Record<PhotoKey, { alt: string; caption: string; pos?: string }> = {
  owners: { alt: 'The owners standing out front of the Stone House, under its black awning and sign', caption: 'Welcome to the Stone House', pos: '50% 38%' },
  front: { alt: 'The front of the Stone House on Main Street: “The Stone House” sign over a black awning, a flower-painted shop window, lanterns and potted ferns either side of the door', caption: 'The Stone House on Main Street', pos: '50% 58%' },
  exterior: { alt: 'The stone building with black shutters, its fenced front patio with lounge seating, fire table, umbrellas and string lights, and the outside stairs to the second level', caption: 'The stone house and front patio', pos: '50% 50%' },
  venue: { alt: 'The downstairs event space set with long tables, white chairs, candles and greenery under a wood ceiling', caption: 'The downstairs event space', pos: '50% 50%' },
  'venue-bar': { alt: 'Venue counter with butcher-block tops, a glass-front beverage refrigerator, an ice maker and shelves of lanterns and plants', caption: 'Counter, refrigerator and ice maker', pos: '50% 55%' },
  'venue-counter': { alt: 'Downstairs serving island with stools and butcher-block counters beside dark cabinets', caption: 'Serving island and counter space', pos: '50% 45%' },
  patio: { alt: 'Fenced brick patio with a string-light arch, lounge chairs around a fire table and a high-top dining set', caption: 'The brick patio and fire table', pos: '50% 45%' },
  'patio-night': { alt: 'The brick patio at dusk, the string-light arch and path lights glowing and the fire table lit', caption: 'The brick patio at night', pos: '50% 45%' },
  'side-patio': { alt: 'Fenced side patio with chairs around a fire table and an umbrella table beside the stone building', caption: 'The side patio', pos: '50% 50%' },
  'great-room': { alt: 'Upstairs great room with exposed beams, a chandelier, wood stove, sofa and the queen Murphy bed folded down', caption: 'The upstairs great room', pos: '50% 55%' },
};

/** The venue set (Dec 2026), the front of the building on Main Street first:
 *  the Classic Listing's lead photo on phones and in the desktop mosaic.
 *  The owners' photo is for Meet your hosts. The upstairs deck and stairs
 *  are left out (owner's call, Dec 2026): they belong to the Airbnb rental,
 *  which has its own card. */
export const galleryOrder: PhotoKey[] = ['front', 'exterior', 'venue', 'patio-night', 'venue-bar', 'patio', 'side-patio', 'venue-counter'];

// ---- the shared page ------------------------------------------------------
// The page's sections and their headings.

export const sections = {
  gallery: 'Photos',
  options: 'Booking options',
  about: 'About this place',
  history: 'The history',
  venue: 'The Downstairs Event Venue',
  amenities: 'Amenities',
  book: 'Check availability',
  stay: 'Staying the night?',
  location: 'Location',
  host: 'Meet your hosts',
  know: 'Things to know',
} as const;

/** The quick facts table: eight, so it splits evenly two or four across.
 *  A fact with `href` is a link (the whole box is tappable). */
export const facts: { label: string; value: string; href?: string }[] = [
  { label: 'Inside', value: 'Up to 50' },
  { label: 'With patios', value: '100+, seasonal' },
  { label: 'Rates', value: `From ${money(fromPrices.venue)}/hr` },
  { label: 'Minimum', value: `${minHours} hours` },
  { label: 'Parking', value: '12–15 vehicles' },
  { label: 'Built', value: '1879' },
  { label: 'Weddings', value: `${money(weddingPackage.price)} weekend` },
  { label: 'Upstairs stays', value: 'On Airbnb', href: property.stay.airbnb.url },
];


/** The owner's wedding weekend package, in their words (Dec 2026). */
export const wedding = {
  intro: 'Make your wedding weekend even more memorable and convenient by renting the entire Historic Roca Stone House. The package includes three days of access to the downstairs event venue and two nights of overnight accommodations upstairs.',
  days: [
    { title: 'Day before the wedding', text: 'Host your rehearsal dinner with the flexibility to bring in catered food of your choice, enjoy time with family and friends, and stay the night upstairs.' },
    { title: 'Wedding day', text: 'Use the facility for wedding preparations, getting dressed and gathering with your wedding party, then enjoy a second overnight stay.' },
    { title: 'Morning after', text: 'Gather with family and friends to open wedding gifts, enjoy breakfast and reflect on your special day.' },
  ],
  body: [
    'The upstairs sleeps up to six guests, and the downstairs venue holds up to 50 inside, 100+ with the patios. Both fenced-in outdoor patios are included for your private enjoyment, each with a gas fireplace and patio furniture: more seasonal space to relax, socialize and celebrate.',
    'Bring your own food, choose your own caterer and bring your own alcoholic beverages. Alcohol is permitted throughout the facility, including both fenced-in patios, for guests 21 and older; when outdoors, no alcohol beyond the fenced-in patio areas. There are no designated quiet hours; we simply ask that you and your guests be considerate of our neighbors.',
  ],
};

const methods = payments.methods.slice(0, -1).join(', ') + ' or ' + payments.methods[payments.methods.length - 1].toLowerCase();

/** Six groups, so the grid splits evenly at two or three across. */
export const thingsToKnow: { title: string; items: string[] }[] = [
  { title: 'Wedding weekend', items: [`${weddingPackage.days} days downstairs, ${weddingPackage.nights} nights upstairs, both patios`, `${money(weddingPackage.price)}, booked with the owner`] },
  { title: 'Patios', items: ['Two fenced-in patios with gas fireplaces', `Open spring through fall: +${money(venueFees.patio)}`, 'Room for 100+ inside and out'] },
  { title: 'Events', items: [`Mornings 8–12 and evenings 4–midnight, by the hour, ${minHours}-hour minimum`, 'Or the full day, 8 AM to midnight', 'Renter sets up and takes down tables and chairs', 'Outside catering welcome'] },
  { title: 'Alcohol', items: ['Bring your own, for guests 21 and older', 'Inside and on the fenced-in patios, not beyond them', 'The renter signs a responsibility form'] },
  {
    title: 'Peak dates',
    items: [venuePeakSummary.dates, `Also ${venuePeakSummary.weekends}`, 'Peak dates may be adjusted'],
  },
  {
    title: 'Booking and payment',
    items: [
      `Events: ${Math.round(venueFees.depositShare * 100)}% of the rental to reserve, ${money(venueFees.securityDeposit)} refundable security deposit, ${money(venueFees.cleaning)} cleaning`,
      `${methods} (cards add ${Math.round(payments.cardFee * 100)}%)`,
    ],
  },
];

export const location = {
  line: `${property.address.street}, ${property.address.city}, Nebraska ${property.address.zip}`,
  blurb: 'In the village of Roca, Lancaster County, a short drive south of Lincoln. The building sits right on Main Street, with off-street parking.',
  /** Pinned on the Stone House. z=13 is zoomed out enough that Roca Berry
   *  Farm (about a mile southwest) shows on a 260px phone map; at 14 it falls
   *  off the bottom edge. This embed always centers on the pin. */
  embed: 'https://www.google.com/maps?q=4161+Main+Street,+Roca,+NE+68430&z=13&output=embed',
};

export { fromPrices };
