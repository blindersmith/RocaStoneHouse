// After `vite build`: give the site and the admin page their own index.html
// with their own link preview. Facebook's scraper doesn't run JavaScript, so the title, text and
// image it shows for a shared link have to be in the HTML that path serves.
// Netlify serves dist/admin/index.html before the SPA fallback.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const out = 'dist';
const base = '';
// Where people see the site. On Netlify, URL is the site's main address: the
// netlify.app one now, and the custom domain once one is connected, with no
// change here. PUBLIC_ORIGIN can override it.
const origin = (process.env.PUBLIC_ORIGIN || process.env.URL || 'https://rocastonehouse.netlify.app').replace(/\/$/, '');

const html = readFileSync(`${out}/index.html`, 'utf8');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function page({ title, description, image, path }) {
  const og = `<!--og-->
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="The Historic Stone House" />
    <meta property="og:title" content="${esc(title)}" />
    <meta property="og:description" content="${esc(description)}" />
    <meta property="og:url" content="${origin}${base}${path}" />
    <meta property="og:image" content="${origin}${base}/photos/${image}-og.jpg?v=2" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <!--/og-->`;
  return html
    .replace(/<!--og-->[\s\S]*?<!--\/og-->/, og)
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(description)}" />`);
}

const noindex = (html) => html.replace('</head>', '    <meta name="robots" content="noindex, nofollow" />\n  </head>');

// The site, at the root
writeFileSync(
  `${out}/index.html`,
  page({
    title: 'The Historic Stone House · Roca, Nebraska',
    description: 'An 1879 stone blacksmith shop in Roca, Nebraska: a downstairs event venue for up to 50 inside and 100+ with its two fenced patios, booked by the hour, plus a wedding weekend package and an upstairs rental on Airbnb.',
    image: 'front',
    path: '/',
  }),
);

// The owner's bookings desk
mkdirSync(`${out}/admin`, { recursive: true });
writeFileSync(`${out}/admin/index.html`, noindex(page({ title: 'Bookings · The Historic Stone House', description: 'Bookings.', image: 'front', path: '/admin' })));

console.log(`postbuild: the site and admin; previews point at ${origin}${base}`);
