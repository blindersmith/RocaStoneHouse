# Roca Stone House

The booking site for The Historic Stone House, the 1879 stone building at
4161 Main Street, Roca, Nebraska: a downstairs event venue booked by the hour,
a wedding weekend package, and an upstairs rental that's booked on Airbnb.

Its own Netlify project, **rocastonehouse.netlify.app** (a custom domain can
be connected in Netlify later; nothing in the code changes when it is).
Netlify builds and publishes every push to `main`.

## Pages

- `/`: the site. Photos, the venue, rates, the calendar and booking requests.
- `/admin`: the owner's bookings desk. Booking requests land here to be marked
  contacted, booked or declined; booked dates close on the site's calendar.
  It also holds the bug button, which runs the whole site check in the
  owner's own browser.

Old addresses keep working: `/stonehouse/...` (where the site used to live, on
bradlindersmith.com) goes to the same page here, and the design-layout trial's
`/otherstone/...`, `/royal` and so on go to the site.

## Working on it

    npm install
    npm run dev        # http://localhost:5173/ (admin works too)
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
- `server/bookings.ts`: the bookings API. In dev it runs inside Vite and keeps
  bookings in `.local/bookings.json`; live, `netlify/functions/stonehouse.ts`
  runs it on Netlify Blobs.
- `netlify.toml`: the build, the API route and the old-address redirects.
- `scripts/photos.mjs`: turns the owner's photos into web sizes and strips
  their location data.

## Netlify settings (once, in the Netlify UI)

- **Repository:** blindersmith/RocaStoneHouse, branch `main` (build settings
  come from `netlify.toml`).
- **Environment variables:** `STONEHOUSE_ADMIN_USER` and
  `STONEHOUSE_ADMIN_PASSWORD`, the admin page's login.
- **Forms:** form detection on, and an email notification for the
  `booking-request` form to the owner's booking address
  (`property.bookingEmail`). That's how booking requests reach the owner by
  email.

## Admin sign-in

Live, the login is the two environment variables above. Locally it comes from
`.env` (git ignores it; see `.env.example`), or `local-admin` / `local-admin`
without one.

## Moving the bookings from bradlindersmith.com

`node scripts/move-bookings.mjs` copies every request from the old address to
this site, keeping numbers, dates, statuses and notes, and reads them back to
check. It only reads from the old site, and it's safe to run twice. It needs
the live admin login in `.env`. `--dry-run` only counts them.

## Photos

The originals are kept outside the repo, in `Desktop/stonehouse.pics` (the
owner's set) and `Desktop/stonehouse.pics/airbnb` (from the owner's Airbnb
listing, at full size). To rebuild:

    npm run photos -- "C:/Users/Bradley/Desktop/stonehouse.pics" "C:/Users/Bradley/Desktop/stonehouse.pics/airbnb"
