import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';

/** Renders overlays (sheets, drawers, the photo viewer) at the top of the
 *  layout's root, outside any sticky or transformed parent that would trap
 *  them under other pinned bars. The layout root keeps its theme colors. */
export function Portal({ children }: { children: ReactNode }) {
  const root = typeof document !== 'undefined' ? document.querySelector('.variant') ?? document.body : null;
  return root ? createPortal(children, root) : <>{children}</>;
}
