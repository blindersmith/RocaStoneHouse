// The in-browser site check. It drives the real app in this tab (clicks,
// typing, navigation) so you can watch it, then checks every page at four
// screen widths in a small frame. Booking requests made during the run are
// dry runs (see submit.ts): nothing is sent and nothing is stored.
import { BUILD_ID } from '../lib/update';
import { qa, type Entry } from './state';
import { seeThrough } from './checks';
import { checkPeakDates, checkPhotos, checkPricing, checkRateCard } from './content';

type Nav = (to: string) => void;
interface Step {
  group: string;
  name: string;
  run: () => Promise<string | void>;
}

const BASE = import.meta.env.BASE_URL; // '/'
const STEP_MS = 90; // a beat between actions so the run can be followed
const WIDTHS = [320, 393, 768, 1280];
const PAGES = ['/'];

class Stopped extends Error {}

// ---- DOM helpers ------------------------------------------------------------

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function checkStop() {
  if (qa.get().stopped) throw new Stopped('stopped');
}

async function until<T>(fn: () => T | null | undefined | false, what: string, timeout = 7000): Promise<T> {
  const end = Date.now() + timeout;
  for (;;) {
    checkStop();
    const v = fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await sleep(50);
  }
}

const visible = (el: Element | null): el is HTMLElement => !!el && (el as HTMLElement).getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';

function one(sel: string, root: ParentNode = document): HTMLElement | null {
  return [...root.querySelectorAll<HTMLElement>(sel)].find(visible) ?? null;
}

function byText(sel: string, text: RegExp | string, root: ParentNode = document): HTMLElement | null {
  const test = (s: string) => (typeof text === 'string' ? s.trim() === text : text.test(s));
  return [...root.querySelectorAll<HTMLElement>(sel)].find((el) => visible(el) && test(el.textContent ?? '')) ?? null;
}

/** A ring drawn over the element about to be used, so the run can be followed. */
function ring(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  const d = document.createElement('div');
  d.className = 'qa-ring';
  Object.assign(d.style, { left: `${r.left - 4}px`, top: `${r.top - 4}px`, width: `${r.width + 8}px`, height: `${r.height + 8}px` });
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 450);
}

async function click(el: HTMLElement | null, what: string) {
  checkStop();
  if (!el) throw new Error(`couldn’t find ${what}`);
  el.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior });
  await sleep(30);
  ring(el);
  await sleep(STEP_MS);
  el.click();
  await sleep(STEP_MS);
}

/** Types into a React-controlled field the way a person would. */
function setValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
}

function field(label: string, root: ParentNode = document) {
  const l = [...root.querySelectorAll('label')].find((x) => visible(x) && (x.querySelector('span')?.textContent ?? '').trim().startsWith(label));
  return l?.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input, textarea, select') ?? null;
}

async function type(label: string, value: string, root: ParentNode = document) {
  const el = await until(() => field(label, root), `the “${label}” field`);
  el.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior });
  ring(el);
  await sleep(STEP_MS);
  setValue(el, value);
  await sleep(STEP_MS);
}

// Netlify may add a trailing slash to a folder's page: '/admin/' is '/admin'
const path = () => location.pathname.replace(/(.)\/$/, '$1') || '/';

function noOverflow(doc: Document = document) {
  const de = doc.documentElement;
  if (de.scrollWidth !== de.clientWidth) throw new Error(`page scrolls sideways (${de.scrollWidth}px content in ${de.clientWidth}px)`);
}

// ---- booking flows ------------------------------------------------------------

type Scope = () => ParentNode;
const scoped = (sel: string): Scope => () => document.querySelector(sel) ?? document;

const enabledDays = (root: ParentNode) => [...root.querySelectorAll<HTMLButtonElement>('.cal-day:not(:disabled)')].filter(visible);

async function pickEvent(scope: Scope) {
  await until(() => enabledDays(scope()).length, 'the calendar');
  await click(enabledDays(scope())[0], 'an event date');
  const slot = await until(() => one('.slot:not(:disabled), .s-slot-grid button:not(:disabled)', scope()), 'an open time slot');
  await click(slot, 'a time slot');
  // morning and evening are by the hour: add one past the 3-hour minimum
  const more = await until(() => one('button[aria-label="More hours"]', scope()) ?? (slot.textContent?.includes('Full day') ? document.body : null), 'the hours counter');
  if (more !== document.body) await click(more, 'one more hour');
  // add the patio when it's offered, so its charge is exercised too
  patioPicked = false;
  const patio = one('.patio input', scope()) as HTMLInputElement | null;
  if (patio && !patio.checked) {
    await click(patio, 'the patio add-on');
    patioPicked = true;
  }
}

let patioPicked = false;

async function contact(root: ParentNode = document) {
  await type('Full name', 'Site Check', root);
  await type('Email', 'check@example.com', root);
}

async function eventType(root: ParentNode = document) {
  const sel = await until(() => field('Type of event', root) as HTMLSelectElement | null, 'the event type menu');
  ring(sel);
  setValue(sel, sel.options[1].value);
  await sleep(STEP_MS);
}

async function confirmed() {
  await until(() => path().startsWith('/confirmed/'), 'the confirmation page', 9000);
  const card = await until(() => one('.send-card'), 'the booking summary');
  if (!/\$\d/.test(card.textContent ?? '')) throw new Error('confirmation shows no total');
  if (patioPicked && !/Seasonal patios\s*Yes/i.test(card.textContent ?? '')) throw new Error('patio was added but the confirmation doesn’t include it');
  const withPatio = patioPicked;
  patioPicked = false;
  noOverflow();
  const ref = one('.confirmed-ref strong')?.textContent ?? '';
  await click(one('.confirmed > .btn-secondary'), 'the back button');
  await until(() => path() === '/', 'the site again');
  return `reached confirmation ${ref}${withPatio ? ' with patio' : ''} (dry run, not sent)`;
}

/** Books an event from the page's own calendar to the confirmation page. */
async function bookEvent(go: (p: string) => Promise<void>) {
  await go('/');
  await pickEvent(scoped('#dates'));
  await click(one('.l-bar .btn-primary') ?? one('.l-reserve'), 'Reserve');
  await until(() => path() === '/book', 'the Request to book page');
  await eventType();
  await contact();
  await click(byText('button', 'Request to book'), 'Request to book');
  return confirmed();
}

// ---- the plan -------------------------------------------------------------------

function plan(go: (p: string) => Promise<void>): Step[] {
  const steps: Step[] = [];
  const add = (group: string, name: string, run: Step['run']) => steps.push({ group, name, run });

  add('Setup', 'Site is on the newest version', async () => {
    const res = await fetch(`${BASE}version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (BUILD_ID === 'dev') return 'local dev server (no build version)';
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) throw new Error(`version.json: ${res.status}`);
    const v = (await res.json()).build;
    if (BUILD_ID !== 'dev' && v !== BUILD_ID) throw new Error(`this tab runs ${BUILD_ID}, the server has ${v}: reload first`);
    return `build ${v}`;
  });

  add('Setup', 'Prices match the owner’s rate sheets', async () => checkPricing());
  add('Setup', 'Peak dates and holidays fall on the right days', async () => checkPeakDates());

  {
    const g = 'The site';
    add(g, 'Loads, no sideways scroll', async () => {
      await go('/');
      await sleep(250);
      noOverflow();
    });
    add(g, 'Shows the current rate card, peak dates and payments', async () => checkRateCard(document.querySelector('.variant') ?? document));
    add(g, 'Shows only the owner’s photos, and every one loads', async () => checkPhotos(document.querySelector('.variant') ?? document));
    add(g, 'Nothing shows through pinned or floating parts', async () => {
      const issues = seeThrough(window);
      if (issues.length) throw new Error(issues.slice(0, 3).join('; '));
    });
    add(g, 'Every in-page link has a target', async () => {
      const missing = [...document.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute('href')!).filter((h) => h.length > 1 && !document.getElementById(h.slice(1)));
      if (missing.length) throw new Error('missing: ' + missing.join(', '));
    });
    add(g, 'Every site link resolves', async () => {
      const hrefs = [...new Set([...document.querySelectorAll('a[href^="/"]')].map((a) => a.getAttribute('href')!))];
      for (const h of hrefs) {
        const r = await fetch(h, { cache: 'no-store' });
        if (!r.ok) throw new Error(`${h} → ${r.status}`);
      }
      return `${hrefs.length} links`;
    });
    add(g, 'Photo viewer opens, steps and closes', async () => {
      await click(one('button.photo--btn'), 'a photo');
      await until(() => document.querySelector('.lightbox'), 'the photo viewer');
      const next = one('.lb-next');
      if (next) await click(next, 'next photo');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await until(() => !document.querySelector('.lightbox'), 'the viewer to close');
    });
    add(g, 'Book an event, to confirmation', () => bookEvent(go));
    add(g, 'Booking options shows the three ways to book', async () => {
      const sec = document.querySelector('.variant #options');
      if (!sec || !/Booking options/.test(sec.querySelector('h2')?.textContent ?? '')) throw new Error('no Booking options section');
      const about = [...document.querySelectorAll('.variant h2')].find((h) => /About this place/.test(h.textContent ?? ''));
      if (!about || !(sec.compareDocumentPosition(about) & Node.DOCUMENT_POSITION_FOLLOWING)) throw new Error('Booking options isn’t above About this place');
      const rows = [...document.querySelectorAll<HTMLElement>('.variant .c-options > li')];
      const text = rows.map((r) => r.textContent ?? '');
      if (rows.length !== 3) throw new Error(`${rows.length} booking rows, not 3`);
      if (!/Wedding Weekend Package/.test(text[0]) || !/Event venue only/.test(text[1]) || !/Airbnb/.test(text[2])) throw new Error('the rows are out of order: ' + text.map((t) => t.slice(0, 24)).join(' / '));
      const venue = rows[1].querySelector<HTMLAnchorElement>('a');
      if (venue?.getAttribute('href') !== '#dates') throw new Error('Event venue only doesn’t go to the calendar');
      const air = rows[2].querySelector<HTMLAnchorElement>('a');
      if (!air || !/^https:\/\/www\.airbnb\.com\/rooms\//.test(air.href) || air.target !== '_blank') throw new Error('the Airbnb row doesn’t open the listing in a new tab');
      // the wedding row starts collapsed, as small as the others, and opens in place
      const wed = rows[0].querySelector<HTMLDetailsElement>('details.c-wedding');
      if (!wed) throw new Error('the wedding row isn’t the package');
      if (wed.open) throw new Error('the wedding package starts open');
      const tallest = Math.max(rows[1].getBoundingClientRect().height, rows[2].getBoundingClientRect().height);
      if (rows[0].getBoundingClientRect().height > tallest * 1.6) throw new Error('the collapsed wedding row is much bigger than the other two');
      await click(wed.querySelector('summary'), 'the wedding package');
      await until(() => wed.open && /rehearsal dinner/i.test(wed.querySelector('.c-wedding-body')?.textContent ?? '') && wed.querySelector('.c-wedding-body')!.getBoundingClientRect().height > 0, 'the package to open');
      await click(wed.querySelector('summary'), 'the wedding package again');
      await until(() => !wed.open, 'the package to close');
    });
    add(g, 'Says the upstairs is booked on Airbnb', async () => {
      const card = document.querySelector<HTMLAnchorElement>('.variant a.c-airbnb');
      if (!card || !/^https:\/\/www\.airbnb\.com\/rooms\//.test(card.href)) throw new Error('no Airbnb card for the upstairs');
      if (card.target !== '_blank') throw new Error('the Airbnb card doesn’t open in a new tab');
      if (document.querySelector('.variant .seg button[data-kind]')) throw new Error('there’s still a stay / event toggle');
    });
    add(g, 'Wedding weekend package and the hosts’ card are on the page', async () => {
      const w = document.querySelector('.variant .c-wedding');
      if (!w || !/\$2,000/.test(w.textContent ?? '')) throw new Error('no wedding weekend package with its price');
      const h = document.querySelector('.variant .c-host-card');
      if (!h || !/Jeff & Anne/.test(h.textContent ?? '')) throw new Error('no hosts’ card');
      // the owners want visitors kept on the page: the card opens nothing
      if (h.closest('a') || h.querySelector('a')) throw new Error('the hosts’ card is a link');
    });
  }

  for (const p of PAGES)
    for (const w of WIDTHS)
      add('Screen sizes', `The site at ${w}px`, () => sizeCheck(p, w));

  return steps;
}

// ---- the screen-size pass ---------------------------------------------------------

let frame: HTMLIFrameElement | null = null;

/** Loads a page into the preview frame at a given width and checks its layout. */
async function sizeCheck(p: string, width: number): Promise<void> {
  const src = `${BASE}${p.slice(1)}`;
  qa.set({ preview: { src, width } });
  frame = await until(() => document.querySelector<HTMLIFrameElement>('.qa-frame'), 'the preview frame');
  const f = frame;
  const errors: string[] = [];
  await new Promise<void>((res) => {
    f.onload = () => res();
    f.style.width = `${width}px`;
    f.src = src + `?qa-frame=${Date.now()}`;
  });
  const win = f.contentWindow!;
  win.addEventListener('error', (e) => {
    if (e.filename && e.filename.startsWith(location.origin)) errors.push(`${e.message} (${e.filename.replace(location.origin, '')}:${e.lineno})`);
  });
  const doc = await until(() => f.contentDocument?.querySelector('.variant') && f.contentDocument, 'the page in the frame', 20000);
  await sleep(500);
  noOverflow(doc);
  const small = [...doc.querySelectorAll('input, textarea, select')].filter((el) => parseFloat(win.getComputedStyle(el).fontSize) < 16);
  if (small.length) throw new Error(`${small.length} form control(s) under 16px (iOS would zoom)`);
  const through = seeThrough(win);
  if (through.length) throw new Error(through.slice(0, 2).join('; '));
  if (errors.length) throw new Error(errors[0]);
}

// ---- running -------------------------------------------------------------------

export async function runQA(navigate: Nav) {
  const origin = { path: path() + location.search, y: window.scrollY };
  const go = async (to: string) => {
    if (path() + location.search !== to) navigate(to);
    await until(() => path() === to.split('?')[0] && document.querySelector('.variant'), `the page ${to}`);
    await sleep(150);
  };

  // Errors from the site's own code fail the check, with where they came from.
  // A bare "Script error." with no file is the browser hiding an error from a
  // script on another site (a browser extension, a content blocker, the map
  // embed). It can't come from this site, so it's noted, not failed.
  const errors: string[] = [];
  let outside = 0;
  const onErr = (e: ErrorEvent) => {
    const file = e.filename ?? '';
    if (!file || (e.message === 'Script error.' && !e.lineno)) outside++;
    else if (!file.startsWith(location.origin)) outside++;
    else errors.push(`${e.message} (${file.replace(location.origin, '')}:${e.lineno})`);
  };
  const onRej = (e: PromiseRejectionEvent) => errors.push(`unhandled: ${String(e.reason?.message ?? e.reason)}`);
  window.addEventListener('error', onErr);
  window.addEventListener('unhandledrejection', onRej);

  const steps = plan(go);
  qa.set({ phase: 'running', total: steps.length, done: 0, entries: [], startedAt: Date.now(), width: window.innerWidth, stopped: false, preview: null });

  for (const s of steps) {
    if (qa.get().stopped) break;
    qa.set({ current: `${s.group}: ${s.name}` });
    const t = Date.now();
    let entry: Entry;
    try {
      const detail = await s.run();
      entry = { group: s.group, name: s.name, ok: true, detail: detail || undefined, ms: Date.now() - t };
    } catch (e) {
      if (e instanceof Stopped) break;
      entry = { group: s.group, name: s.name, ok: false, detail: (e as Error).message, ms: Date.now() - t };
      // leave any open sheet or viewer behind before the next step
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    }
    const st = qa.get();
    qa.set({ entries: [...st.entries, entry], done: st.done + 1 });
  }

  window.removeEventListener('error', onErr);
  window.removeEventListener('unhandledrejection', onRej);
  const st = qa.get();
  qa.set({
    entries: [
      ...st.entries,
      {
        group: 'Setup',
        name: 'No errors from the site’s own code',
        ok: errors.length === 0,
        detail:
          errors.slice(0, 3).join(' | ') ||
          (outside ? `${outside} error${outside > 1 ? 's' : ''} from outside scripts ignored (browser extension, content blocker or map embed)` : undefined),
        ms: 0,
      },
    ],
    preview: null,
    current: 'Returning you to where you were…',
  });

  // back to where you started, same page, choices and scroll
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  navigate(origin.path);
  await sleep(600);
  window.scrollTo(0, origin.y);
  qa.set({ phase: 'done', finishedAt: Date.now(), current: '' });
}
