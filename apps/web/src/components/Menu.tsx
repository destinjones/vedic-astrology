import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import './menu.css';

/**
 * A header button that drops down a group of actions. The actions stay mounted when the menu is
 * closed (only hidden), so a dialog one of them opened stays on screen.
 */
export function Menu({ label, icon, stay, children }: { label: string; icon?: IconName; /** keep open after a choice, so progress on a button stays visible */ stay?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      box.current?.querySelector<HTMLButtonElement>('.menu-button')?.focus();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  return (
    <div className={`menu ${open ? 'is-open' : ''}`} ref={box}>
      <button type="button" className="btn-ghost menu-button" aria-expanded={open} onClick={() => setOpen((o) => !o)}>{icon && <Icon name={icon} />}{label} <span aria-hidden>▾</span></button>
      {/* choosing an item closes the menu; anything that works in place (progress, dialogs) keeps running */}
      <div className="menu-panel" onClick={(e) => { const el = (e.target as Element).closest('button, a'); if (!stay && el && !el.closest('dialog')) setOpen(false); }}>
        {children}
      </div>
    </div>
  );
}
