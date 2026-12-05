// Copies every booking request from the old address (the portfolio's Netlify
// project, bradlindersmith.com) to this site, keeping each one's number,
// dates, status and note. It only reads from the old site. A request the new
// site already has is skipped, so running it twice is harmless.
//
//   node scripts/move-bookings.mjs [--dry-run]
//
// The admin login comes from .env (STONEHOUSE_ADMIN_USER / _PASSWORD). If the
// old site's login differs, set OLD_STONEHOUSE_ADMIN_USER / _PASSWORD too.
try {
  process.loadEnvFile('.env');
} catch {
  /* the environment alone */
}
const env = process.env;
const FROM = (env.MOVE_FROM ?? 'https://bradlindersmith.com').replace(/\/$/, '');
const TO = (env.MOVE_TO ?? 'https://rocastonehouse.netlify.app').replace(/\/$/, '');
const user = env.STONEHOUSE_ADMIN_USER;
const pass = env.STONEHOUSE_ADMIN_PASSWORD;
const oldKey = `${env.OLD_STONEHOUSE_ADMIN_USER ?? user}:${env.OLD_STONEHOUSE_ADMIN_PASSWORD ?? pass}`;
const newKey = `${user}:${pass}`;
const dry = process.argv.includes('--dry-run');

/** Returns the exit code. (The script ends on its own rather than calling
 *  process.exit, which on Windows can trip over a connection still closing.) */
async function main() {
  if (!user || !pass || user === 'local-admin') {
    console.error('Put the live admin login in .env first (STONEHOUSE_ADMIN_USER, STONEHOUSE_ADMIN_PASSWORD).');
    return 1;
  }

  const got = await fetch(`${FROM}/api/stonehouse/admin/requests`, { headers: { 'x-admin-key': oldKey }, cache: 'no-store' });
  if (!got.ok) {
    console.error(`Couldn't read the old site's requests: ${got.status}${got.status === 401 ? ' (wrong login for the old site)' : ''}`);
    return 1;
  }
  const { requests } = await got.json();
  const by = (s) => requests.filter((r) => r.status === s).length;
  console.log(`Old site: ${requests.length} requests (${by('new')} new, ${by('contacted')} contacted, ${by('booked')} booked, ${by('declined')} declined)`);
  if (dry || !requests.length) {
    console.log(dry ? 'Dry run: nothing copied.' : 'Nothing to copy.');
    return 0;
  }

  const put = await fetch(`${TO}/api/stonehouse/admin/import`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-admin-key': newKey },
    body: JSON.stringify({ requests }),
  });
  if (!put.ok) {
    console.error(`Couldn't copy to the new site: ${put.status}${put.status === 401 ? ' (wrong login for the new site)' : ''}`);
    return 1;
  }
  const { added, skipped } = await put.json();
  console.log(`New site: ${added} copied, ${skipped} already there or unreadable`);

  // read it back: every request from the old site must now be on the new one
  const check = await fetch(`${TO}/api/stonehouse/admin/requests`, { headers: { 'x-admin-key': newKey }, cache: 'no-store' });
  const have = new Set((await check.json()).requests.map((r) => r.ref));
  // stay-only requests (from when the site booked the upstairs) stay behind: stays are on Airbnb now
  const stays = requests.filter((r) => r.kind === 'stay').map((r) => r.ref);
  if (stays.length) console.log(`Left on the old site (stay-only, booked on Airbnb now): ${stays.join(', ')}`);
  const missing = requests.filter((r) => r.kind !== 'stay' && !have.has(r.ref)).map((r) => r.ref);
  console.log(missing.length ? `MISSING on the new site: ${missing.join(', ')}` : 'Every request is on the new site.');
  return missing.length ? 1 : 0;
}

process.exitCode = await main();
