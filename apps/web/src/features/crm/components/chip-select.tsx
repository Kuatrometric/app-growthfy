// Filtro de un solo valor con el marcado de Basecoat (.popover > .chip-btn + [data-popover] > .options): el mismo de la app de Alpine.
// Se abre con el botón, se cierra con Esc, con un clic afuera o al elegir; las flechas recorren las opciones.
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Icon } from '../../../components/icon.tsx';

interface Option { id: string; label: string; count: number }

export function ChipSelect({ icon, label, ariaLabel, value, options, onChange }: {
  icon: string; label: string; ariaLabel: string; value: string; options: Option[]; onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const items = () => [...(root.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];

  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('click', outside);
    requestAnimationFrame(() => (items().find(o => o.getAttribute('aria-selected') === 'true') ?? items()[0])?.focus());
    return () => document.removeEventListener('click', outside);
  }, [open]);

  const close = () => { setOpen(false); button.current?.focus(); };
  const pick = (v: string) => { onChange(v); close(); };
  const onKey = (e: KeyboardEvent) => {
    if (!open) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const list = items(), i = list.indexOf(document.activeElement as HTMLElement);
    list[(i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]?.focus();
  };

  return (
    <div className="popover" ref={root} onKeyDown={onKey}>
      <button ref={button} type="button" className={'chip-btn' + (value ? ' on' : '')} aria-expanded={open} aria-controls={id} onClick={() => setOpen(o => !o)}>
        <Icon name={icon} className="i sm" /><span>{label}</span>{value && <span className="n">1</span>}</button>
      <div className="flush" id={id} data-popover aria-hidden={!open} data-align="start">
        <div className="options" role="listbox" aria-label={ariaLabel}>
          {options.map(o => (
            <div key={o.id} className="option" role="option" tabIndex={0} aria-selected={value === o.id} onClick={() => pick(o.id)}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(o.id); } }}>
              {value === o.id ? <Icon name="check" className="i sm" /> : <span className="i sm" aria-hidden="true" />}
              <span>{o.label}</span><span className="cnt">{o.count}</span></div>
          ))}
        </div>
      </div>
    </div>
  );
}
