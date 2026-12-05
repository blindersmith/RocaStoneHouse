// Layout checks shared by the in-browser site check. qa/deep.mjs carries a
// copy of seeThrough for the Playwright run: keep the two in step.

/** Finds pinned (sticky or fixed) parts of the page that other content shows
 *  through: a floating card or bar with no background lets text and photos
 *  scroll visibly underneath it. Scrolls the page top to bottom, and at each
 *  stop samples points across every pinned element. A point fails when nothing
 *  painted there from the pinned element down has a solid background, and
 *  text or an image from outside it sits underneath. */
export function seeThrough(win: Window): string[] {
  const doc = win.document;
  const issues = new Set<string>();
  const start = win.scrollY;
  const solid = (el: Element) => {
    const cs = win.getComputedStyle(el);
    const m = cs.backgroundColor.match(/[\d.]+/g);
    const alpha = m ? (m.length > 3 ? Number(m[3]) : 1) : 0;
    return alpha >= 0.85 || cs.backgroundImage !== 'none' || el.tagName === 'IMG' || el.tagName === 'IFRAME';
  };
  const hasContent = (el: Element) => el.tagName === 'IMG' || [...el.childNodes].some((n) => n.nodeType === 3 && (n.textContent ?? '').trim() !== '');
  const name = (el: Element) => el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).join('.') : '');
  const pinned = [...doc.querySelectorAll('body *')].filter((el) => {
    const cs = win.getComputedStyle(el);
    return (cs.position === 'sticky' || cs.position === 'fixed') && el.getClientRects().length > 0 && cs.visibility !== 'hidden' && !el.closest('.qa-panel, .qa-report, .qa-ring');
  });
  const H = doc.documentElement.scrollHeight;
  // small steps: a thin line of text can slip between bigger ones
  for (let y = 0; y < H; y += 60) {
    win.scrollTo(0, y);
    for (const el of pinned) {
      const r = el.getBoundingClientRect();
      if (r.width < 8 || r.height < 8 || r.bottom <= 0 || r.top >= win.innerHeight) continue;
      const pts: [number, number][] = [];
      for (const fx of [0.1, 0.3, 0.5, 0.7, 0.9]) for (const fy of [0.1, 0.3, 0.5, 0.7, 0.9]) pts.push([fx, fy]);
      for (const [fx, fy] of pts) {
        const x = r.left + r.width * fx;
        const py = r.top + r.height * fy;
        if (x < 0 || py < 0 || x >= win.innerWidth || py >= win.innerHeight) continue;
        const stack = doc.elementsFromPoint(x, py);
        const i = stack.indexOf(el);
        if (i < 0) continue; // something else is on top here
        if (stack.slice(0, i + 1).some(solid)) continue; // covered at this point
        const under = stack.slice(i + 1).find((u) => !u.contains(el) && hasContent(u));
        if (under) issues.add(`${name(el)} lets “${(under.textContent ?? under.tagName).trim().slice(0, 30)}” show through`);
      }
    }
  }
  win.scrollTo(0, start);
  return [...issues];
}
