// After `vite build`: give the site and the admin page their own index.html
// with their own link preview. Facebook's scraper doesn't run JavaScript, so the title, text and
// image it shows for a shared link have to be in the HTML that path serves.
// Netlify serves dist/stonehouse/admin/index.html before the SPA fallback.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const out = 'dist/stonehouse';
const base = '/stonehouse';
// PUBLIC_ORIGIN is where people see the site (netlify.toml sets it); URL is
// Netlify's own address for the deploy, the fallback for a branch deploy.
const origin = (process.env.PUBLIC_ORIGIN || process.env.URL || 'https://bradlindersmith.com').replace(/\/$/, '');

const html = readFileSync(`${out}/index.html`, 'utf8');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function page({ title, description, image, path }) {
  const og = `<!--og-->
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="The Historic Stone House" />
    <meta property="og:title" content="${esc(title)}" />
    <meta property="og:description" content="${esc(description)}" />
    <meta property="og:url" content="${origin}${base}${path}" />
    <meta property="og:image" content="${origin}${base}/photos/${image}-og.jpg" />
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
