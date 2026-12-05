import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from './Icon';
import { Portal } from './Portal';

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  /** 'full' covers the phone screen (date pickers); 'auto' sizes to content */
  size?: 'full' | 'auto';
}

/** A bottom sheet on phones and a centered dialog from 760px up. The page
 *  behind isn't scroll-locked (that would need overflow on body); the sheet
 *  sits over it and contains its own scrolling. */
export function Sheet({ open, onClose, title, children, footer, className = '', size = 'auto' }: Props) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('keydown', key);
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <Portal>
    <div className={`sheet sheet--${size} ${className}`}>
      <div className="sheet-scrim" onClick={onClose} />
      <div className="sheet-panel" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={panel}>
        <div className="sheet-head">
          <button type="button" className="sheet-x" onClick={onClose} aria-label="Close">
            <Icon name="close" size={18} />
          </button>
          <h2>{title}</h2>
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </div>
    </Portal>
  );
}
