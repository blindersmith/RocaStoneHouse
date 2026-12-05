import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { qa } from '../qa/state';

// Keeps people who have the site open on the newest deploy without losing
// their place. Every build stamps its id into the bundle (__BUILD_ID__) and
// publishes it in version.json, which is never cached. When the two differ,
// the page reloads the same URL: same layout, same sub-page, same booking
// choices (they live in the URL) and the same scroll position.
//
// It never reloads while someone has typed into a form. Then it waits for
// their next move to another page and loads that page fresh instead.

declare const __BUILD_ID__: string;
export const BUILD_ID = typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : 'dev';

const VERSION_URL = `${import.meta.env.BASE_URL}version.json`;
const STAMP = '_v';
const SCROLL_KEY = 'stonehouse:scroll';
const CHECK_EVERY = 3 * 60 * 1000;

let stale = false;

async function latest(): Promise<string | null> {
  try {
    const res = await fetch(`${VERSION_URL}?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const v = (await res.json()) as { build?: string };
    return typeof v.build === 'string' ? v.build : null;
  } catch {
    return null; // offline or mid-deploy: try again next time
  }
}

/** Someone has typed into a form. Only fields that hold typing count: a
 *  checkbox or radio always has a value ("on"), typed or not, and its
 *  choice lives in the URL anyway, so it survives the reload. */
function typing(): boolean {
  const typed = 'input:not([disabled]):not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea';
  return [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(typed)].some((el) => el.value.trim() !== '');
}

/** Load `path` (default: where we are) fresh from the server. A stamped URL,
 *  not location.reload(): a resumed in-app or home-screen browser can answer
 *  a plain reload from its suspended session. */
export function hardNavigate(path = location.pathname + location.search + location.hash, keepScroll = true) {
  try {
    if (keepScroll) sessionStorage.setItem(SCROLL_KEY, JSON.stringify({ path: location.pathname + location.search, y: window.scrollY }));
  } catch {
    // storage blocked: the page still reloads, just at the top
  }
  const url = new URL(path, location.origin);
  url.searchParams.set(STAMP, Date.now().toString(36));
  location.replace(url.toString());
}

/** Run once at startup: drop the stamp from the address bar and put the
 *  scroll position back where it was before an update reload. */
export function settleAfterReload() {
  const url = new URL(location.href);
  if (url.searchParams.has(STAMP)) {
    url.searchParams.delete(STAMP);
    history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  }
  let saved: { path: string; y: number } | null = null;
  try {
    saved = JSON.parse(sessionStorage.getItem(SCROLL_KEY) || 'null');
    sessionStorage.removeItem(SCROLL_KEY);
  } catch {
    saved = null;
  }
  if (saved && saved.path === location.pathname + location.search && saved.y > 0) {
    // after the page (and its lazy layout) has painted and pages have scrolled to top
    const y = saved.y;
    window.setTimeout(() => window.scrollTo(0, y), 450);
  }
}

/** Mount once inside the router. */
export function useUpdates() {
  const loc = useLocation();
  const first = useRef(true);

  // A route change is a safe moment: nothing typed on the old page matters.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (stale && !qa.active) hardNavigate(loc.pathname + loc.search + loc.hash, false);
  }, [loc.pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (BUILD_ID === 'dev') return;
    let alive = true;
    const check = async () => {
      const v = await latest();
      if (!alive || !v || v === BUILD_ID) return;
      stale = true;
      if (document.visibilityState === 'visible' && !typing() && !qa.active) hardNavigate();
    };
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (stale && !typing() && !qa.active) hardNavigate();
      else check();
    };
    const timer = window.setInterval(check, CHECK_EVERY);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, []);
}

/** Wraps a lazy layout import: if its file is gone (a deploy replaced it
 *  while this tab was open), load the page fresh once instead of failing. */
export function retryImport<T>(load: () => Promise<T>): () => Promise<T> {
  return () =>
    load().catch((err) => {
      const key = 'stonehouse:chunk-retry';
      let tried = false;
      try {
        tried = sessionStorage.getItem(key) === location.pathname;
        sessionStorage.setItem(key, location.pathname);
      } catch {
        tried = true; // can't remember trying, so don't risk a loop
      }
      if (!tried) {
        hardNavigate(undefined, false);
        return new Promise<T>(() => {}); // the page is going away
      }
      throw err;
    });
}
