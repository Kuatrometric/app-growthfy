// Menú desplegable con el marcado de Basecoat (.dropdown-menu > [data-popover] > [role=menu]). En Alpine lo abre el JS de Basecoat;
// acá lo maneja React: se abre con el botón, se cierra con Esc, con un clic afuera o al elegir, y las flechas recorren las opciones.
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Icon } from './icon.tsx';

export interface MenuItem { label: string; icon?: string; onSelect: () => void }

interface MenuProps {
  /** Lo que dice el botón (con su ícono, si va). */
  label: ReactNode;
  icon?: string;
  items: MenuItem[];
  align?: 'start' | 'end';
  /** 'primary' para la acción principal de la pantalla; por defecto, outline. */
  variant?: 'primary' | 'outline';
  /** id del botón (para abrirlo desde un atajo: document.getElementById(id).click()). */
  id?: string;
  disabled?: boolean;
  /** La tecla del atajo, que se muestra en el botón. */
  kbd?: string;
}

export function Menu({ label, icon, items, align = 'end', variant = 'outline', id: triggerId, disabled = false, kbd }: MenuProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const trigger = triggerId ?? id + '-trigger';
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const options = () => [...(root.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];

  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('click', outside);
    requestAnimationFrame(() => options()[0]?.focus());
    return () => document.removeEventListener('click', outside);
  }, [open]);

  const close = () => { setOpen(false); button.current?.focus(); };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const list = options(), i = list.indexOf(document.activeElement as HTMLElement);
    list[(i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]?.focus();
  };

  return (
    <div className="dropdown-menu" ref={root} onKeyDown={onKey}>
      <button ref={button} type="button" className="btn" data-variant={variant === 'outline' ? 'outline' : undefined} data-size="sm" id={trigger} aria-haspopup="menu" aria-controls={id + '-list'} aria-expanded={open}
        disabled={disabled} onClick={() => setOpen(o => !o)}>
        {icon && <Icon name={icon} />}{label}{kbd && <kbd className="kbd ml-xs">{kbd}</kbd>}<Icon name="chevron-down" className="i sm" /></button>
      <div data-popover aria-hidden={!open} data-align={align}>
        <div role="menu" id={id + '-list'} aria-labelledby={trigger}>
          {items.map(it => (
            <div key={it.label} role="menuitem" tabIndex={-1} onClick={() => { close(); it.onSelect(); }}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); close(); it.onSelect(); } }}>
              {it.icon && <Icon name={it.icon} />}{it.label}</div>
          ))}
        </div>
      </div>
    </div>
  );
}
