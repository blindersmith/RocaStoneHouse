import { useCallback, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { fromParams, toParams, type Selection } from './booking';

/** The booking in progress, kept in the URL. A refresh, a back button, or a
 *  Facebook WebView that reloads the page on return all keep the dates. */
export function useSelection(): [Selection, (s: Selection) => void] {
  const [params, setParams] = useSearchParams();
  const sel = useMemo(() => fromParams(params), [params]);
  const set = useCallback(
    (s: Selection) => {
      const next = toParams(s);
      // keep anything else on the URL (a tab, a step)
      params.forEach((v, k) => {
        if (!['type', 'in', 'out', 'date', 'slot', 'hours', 'patio', 'pkg', 'guests', 'eguests', 'event'].includes(k)) next.set(k, v);
      });
      setParams(next, { replace: true });
    },
    [params, setParams],
  );
  return [sel, set];
}

const loaded = new Set<string>();

/** Loads a layout's Google Fonts only when that layout is opened. */
export function useFonts(families: string) {
  useEffect(() => {
    const href = `https://fonts.googleapis.com/css2?${families}&display=swap`;
    if (loaded.has(href)) return;
    loaded.add(href);
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = href;
    document.head.appendChild(l);
  }, [families]);
}

export function useTitle(title: string) {
  useEffect(() => {
    document.title = title;
  }, [title]);
}

/** Scroll to top on mount: route changes inside a layout otherwise keep the
 *  old scroll position. */
export function useTop(dep?: unknown) {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [dep]);
}
