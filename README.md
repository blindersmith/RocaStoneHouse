# Roca Stone House

The booking site for The Historic Stone House, the 1879 stone building at
4161 Main Street, Roca, Nebraska: a downstairs event venue booked by the hour,
a wedding weekend package, and an upstairs rental that's booked on Airbnb.

Live at **bradlindersmith.com/stonehouse**, served from the portfolio's
Netlify project (this repo builds it; the portfolio repo serves it).

## Pages

- `/stonehouse/`: the site. Photos, the venue, rates, the calendar and
  booking requests.
- `/stonehouse/admin`: the owner's bookings desk. Booking requests land here
  to be marked contacted, booked or declined; booked dates close on the
  site's calendar. It also holds the bug button, which runs the whole site
  check in the owner's own browser.

Old addresses from the design-layout trial (`/stonehouse/otherstone/...`,
`/stonehouse/royal` and so on) redirect to the site.

## Working on it

    npm install
    npm run dev        # http://localhost:5173/stonehouse/ (admin works too)
    npm run build      # type check, build, link previews
    npm run qa         # the full check: see REVIEW.md

Read `REVIEW.md` before any change goes live.

Where things live:

- `src/data/`: every fact on the page. Rates in `pricing.ts`, peak dates in
  `peak.ts`, everything else (address, hosts, photos, wording) in
  `property.ts`.
- `src/components/Content.tsx`: the page's content blocks.
- `src/variants/listing/`: the page layout and the booking page.
- `src/admin/`: the bookings desk.
- `server/`: the bookings API. In dev it runs inside Vite and keeps bookings in
  `.local/bookings.json`; in production it's a Netlify Function (Netlify Blobs).
- `scripts/photos.mjs`: turns the owner's photos into web sizes and strips
  their location data.

## Admin sign-in

The admin username and password come from environment variables,
`STONEHOUSE_ADMIN_USER` and `STONEHOUSE_ADMIN_PASSWORD`, set in the portfolio's
Netlify project. Locally, without them, it's `local-admin` / `local-admin`.

## Publishing

Build and copy into the portfolio repo, then run its checks, commit and push
there (Netlify deploys in about a minute):

    npm run portfolio -- "C:/Users/Bradley/live.portfolio/brad.port2"

That copies the site into `public/stonehouse` and the bookings API into
`netlify/functions/stonehouse.ts`.

## Photos

The originals are kept outside the repo, in `Desktop/stonehouse.pics` (the
owner's set) and `Desktop/stonehouse.pics/airbnb` (from the owner's Airbnb
listing, at full size). To rebuild:

    npm run photos -- "C:/Users/Bradley/Desktop/stonehouse.pics" "C:/Users/Bradley/Desktop/stonehouse.pics/airbnb"
