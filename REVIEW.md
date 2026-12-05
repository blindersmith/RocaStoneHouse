# Review before every change goes live

Use this whenever anything is added or changed, however small. It's written
so an agent can run it start to finish: hand it this file and say "review the
Stone House site per REVIEW.md". It checks old and new work, not just the diff.

## 1. Run the automated checks

    npm run qa

This builds the site, serves the build and runs these suites:

- **deep**: checks the site shows the current rate card, peak dates and
  payment terms, and only the owner's photos (all loading); then clicks
  through everything on an iPhone-sized phone and a 1280px desktop. It books
  an event to the confirmation page, and checks the photo viewer, every
  in-page link, every internal link, that old design-layout addresses land on
  the site, and console errors.
- **pages**: the site, the booking page and the admin page at 320, 393, 768
  and 1280px wide. Fails on sideways scrolling, on any form control under
  16px (iOS zooms the page when one takes focus), and on console errors.
  Saves full-page screenshots.
- **sub-pages**: screenshots of every sheet, menu, the booking page, the
  confirmation page and the photo viewer, on phone and desktop.
- **bug button**: signs in to the admin page, where the in-page site check
  (the bug icon in the header) lives and nowhere else, presses it on a phone
  and a desktop, and requires its report to say everything passed and that it
  brought the owner back to the admin page, still signed in.
- **update in place**: an open page picks up a new deploy and keeps its page,
  booking choices and scroll.
- **booking → admin → calendar**: books an event on the site, checks the
  Request sent page, opens Admin from the menu at the top right, signs in,
  marks the request contacted and then booked, and checks the site's calendar
  now shows those dates taken. Bookings the checks make go to a throwaway file.
- **every calendar**: books events (an evening, a full day and a morning)
  through the API, marks them booked, and reads every calendar on phone and
  desktop: the site's own, its phone date sheet and the booking page's Edit
  sheet. Events close their slot (Full day closes the day). Then cancels them
  and checks everything is open again.
- **phone sizes**: the whole journey at 320, 375, 393 and 430px, screen by
  screen into `qa/out/mobile`; fails on sideways scroll, form text under
  16px and tap targets under 40px.
- **booked dates**: booked evenings, mornings and full days on every
  calendar, phone and desktop; the API refuses a clash; the admin can't book
  over a booking; a booking page left open can't request a time booked
  meanwhile. Requests go through the API (no email) and are deleted after.
- **admin both ways, and the email**: every admin action on an iPhone in the
  Facebook browser and on a desktop: sign in, the card, the note, new →
  contacted → booked and back (Undo booked, Decline, Reopen), a clash
  refused, Delete (declined only), a tab left open on a deleted request, a
  dropped connection, Refresh, the tile counts, sign out. Then the owner's
  email: exactly one per request, after the record is saved, only with
  fields the Netlify form declares; none for a time booked meanwhile, and
  none for anything the admin does. Locally the page is opened as if it were
  live, so the email is sent from the page and caught before it leaves.

Each suite ends with `SUITE PASSED` or `SUITE FAILED`; read that line, not
just the next suite's header.

The owner's bookings desk is `/admin` (login in Netlify env:
`STONEHOUSE_ADMIN_USER`, the owner's email, and `STONEHOUSE_ADMIN_PASSWORD`;
locally from `.env`, or `local-admin`). A declined request can be deleted for
good; a booked one must be undone and declined first.

**After every push to main, check the live site** (it takes about a minute to
deploy): `node qa/booked.mjs https://rocastonehouse.com --live` (no email) and
`node qa/flows.mjs https://rocastonehouse.com --live`, which sends the owner
one real email from "TEST - admin flow" through the booking page. Both delete
everything they made.

The deep run and the bug button both include **nothing shows through**: they
scroll the page and fail if text or photos show through any sticky or fixed
element (a floating card or bar without a solid background).

Results print live as each check finishes (✅ / ❌), so post a running status
while it goes. Every line must pass and the run must end `QA passed`. A failure is a stop.
Fix it, don't skip it.

On the live site, the owner can press the bug button on the admin page to run
the same check in their own browser. Bookings it makes are dry runs, never
sent or stored.

## 2. Look at every screenshot

Passing checks don't mean it looks right. Open everything in `qa/out/`. On
phone shots, look at each screen-height of the page, not a shrunk full page
(`node qa/seg.mjs <base> qa/out <path> 393 1700` cuts one into segments).
Check:

- **Every section is there.** The page shows every section in `sections`
  (`src/data/property.ts`). Content comes from `src/components/Content.tsx`.
- **Centered controls.** Arrow, close, plus and minus buttons use the drawn
  icons (`Icon` with chevL / chevR / chevD / close / plus / minus), never a
  typed ‹ › ✕ + character, so the icon sits in the middle of its hover and
  focus circle.
- **Hover and focus.** Hover lands on the thing hovered, focus rings follow
  the shape (round on calendar days), and nothing jumps.
- **Overlays on top.** Sheets and the photo viewer cover the page, pinned
  bars included. They render through `Portal`.
- **Pinned parts are solid.** Anything sticky or fixed has a solid
  background, and anything that belongs with it (a note under a card) sticks
  with it, so content never scrolls visibly underneath.
- **No outside names.** Nothing names another site or company the design
  came from (the Airbnb card for the upstairs rental is the owner's own).

## 3. Rules that have to hold

- **Only the owner's data and photos.** No sample bookings, stock photos,
  made-up names or contact details. Rates, policies and peak dates come from
  the owner's rate sheets, in `src/data/pricing.ts` and `src/data/peak.ts`;
  photos from the owner's set via `npm run photos`. Contact details left
  empty in `property.host` are hidden, never filled with a stand-in.
- **Prices change in one place.** When the owner's rates change, edit
  `pricing.ts` and the hand-worked cases in `src/qa/content.ts` together:
  the site check fails if the two disagree.
- **No secrets in the repo.** This repo is public. The admin login lives only
  in Netlify's environment variables.

- Never put `overflow` on `html` or `body`. Clip inside `.variant`.
- Every input, select and textarea is 16px or more.
- Photos go through `npm run photos`, which strips location data.
- Nothing is charged online. The payment step explains the owner's terms;
  payment is arranged directly once the owner confirms.

## 4. Publish

Commit and push `main`. Netlify builds it (`netlify.toml`) and publishes in
about a minute; a failed build leaves the last good version up.

Open pages update themselves: each build writes `version.json`, and an open
tab reloads in place the next time it's in view and nobody is typing into a
form. A tab still on the previous build that asks for a file the new deploy
no longer has reloads onto the new build (`retryImport` in `src/lib/update.ts`).

## 5. Check production, read only

Load the site at phone and desktop size. Check `/version.json` shows the new
build. Don't submit booking requests
on production without the owner's say-so: each one emails the booking inbox
(Netlify Forms, `booking-request`, notification set to
`property.bookingEmail`) and lands in the admin. Remove any test request from
the admin afterwards (decline it, which also frees its dates).
