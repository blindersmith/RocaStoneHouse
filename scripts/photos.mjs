// Turns the owner's photos into web-sized files in public/photos.
// sharp drops EXIF by default, which also strips any location data the
// originals carry.
//
//   npm run photos -- <december folder> <airbnb folder> [name,name]
//   (names: rebuild only those, leaving the rest as they are)
//
// december: the owner's December 2026 set (outside, patios, the venue).
// airbnb:   photos from the owner's own Airbnb listing, at the size they were
//           uploaded (the listing's /original/ URLs; Airbnb's AVIF downloads
//           are enlarged copies, no sharper): the front of the building on
//           Main Street, the site's lead photo.
//           Kept in Desktop/stonehouse.pics/airbnb.
// The upstairs great room (the Airbnb card's photo, from the October set) is
// kept as already built: its original isn't in either folder, and it's
// sharper than the Airbnb copy of the same shot.
import sharp from 'sharp';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const [dec, airbnb, only] = process.argv.slice(2);
const chosen = only ? new Set(only.split(',')) : null;
if (!dec || !airbnb) {
  console.error('usage: npm run photos -- <december folder> <airbnb folder>');
  process.exit(1);
}

// published name -> where it comes from, and an optional trim (fractions of
// the original) for photos with dead space nobody needs to see in any frame
const photos = {
  owners: { from: dec, file: 'IMG_4503.jpg' }, // the owners out front: Meet your hosts
  // the front on Main Street: the lead photo. A near-square photo cropped to
  // a link preview loses the roof, so its preview shows the building whole,
  // from just above the chimney to the sidewalk, over a blurred copy of itself
  front: { from: airbnb, file: 'ab-front.jpg', og: { top: 0.18, bottom: 0.14 } },
  exterior: { from: dec, file: 'IMG_4254.jpg' },
  venue: { from: dec, file: 'IMG_4267(1).jpg' },
  'venue-bar': { from: dec, file: 'IMG_4269.jpg' },
  'venue-counter': { from: dec, file: 'IMG_4274.jpg' },
  patio: { from: dec, file: 'IMG_4278.jpg', trim: { bottom: 0.2 } }, // sidewalk below the gate
  'patio-night': { from: dec, file: 'IMG_4280.jpg', trim: { bottom: 0.2 } },
  'side-patio': { from: dec, file: 'IMG_4281.jpg', trim: { bottom: 0.22 } }, // sidewalk below the fence
};
const kept = ['great-room'];

const out = 'public/photos';
mkdirSync(out, { recursive: true });
// drop anything no longer used, and the old files of every photo rebuilt here
const keep = new Set(kept);
for (const f of chosen ? [] : readdirSync(out)) {
  const name = f.replace(/-(480|960|1600|og)\.(webp|jpg)$/, '');
  if (!keep.has(name)) rmSync(join(out, f));
}

for (const [name, { from, file, trim, og }] of Object.entries(photos)) {
  if (chosen && !chosen.has(name)) continue;
  let input = sharp(join(from, file)).rotate();
  if (trim) {
    const { width, height } = await input.metadata();
    input = sharp(await input.extract({ left: 0, top: 0, width, height: Math.round(height * (1 - (trim.bottom ?? 0))) }).toBuffer());
  }
  for (const w of [480, 960, 1600]) {
    await input.clone().resize({ width: w, withoutEnlargement: true }).webp({ quality: 80 }).toFile(join(out, `${name}-${w}.webp`));
  }
  // JPEG for link previews: Facebook's scraper is happiest with a 1200x630 jpg
  const card = og ? await whole(input, og) : input.clone().resize({ width: 1200, height: 630, fit: 'cover', position: sharp.strategy.attention });
  await card.jpeg({ quality: 82, mozjpeg: true }).toFile(join(out, `${name}-og.jpg`));
  console.log('ok', name);
}
for (const name of kept) if (!readdirSync(out).includes(`${name}-1600.webp`)) throw new Error(`kept photo ${name} is missing`);
console.log(readdirSync(out).length, 'files');

/** A 1200x630 preview showing a band of the photo (fractions cut from its top
 *  and bottom) whole, at full height, with the sides filled by the same photo
 *  enlarged, blurred and dimmed, so there are no bars and nothing is cropped. */
async function whole(input, { top, bottom }) {
  const { width, height } = await input.metadata();
  const band = { left: 0, top: Math.round(height * top), width, height: Math.round(height * (1 - top - bottom)) };
  const front = await input.clone().extract(band).resize({ height: 630 }).toBuffer();
  const back = await input.clone().extract(band).resize({ width: 1200, height: 630, fit: 'cover' }).blur(28).modulate({ brightness: 0.8 }).toBuffer();
  return sharp(back).composite([{ input: front, gravity: 'center' }]);
}
