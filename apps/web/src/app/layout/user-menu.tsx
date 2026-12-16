// Menú de la persona (abajo en el menú lateral): tema, «Demo: ver como», notificaciones, reportar un error, la consola de desarrollo y salir.
// El mismo menú que #user-menu en apps/app/index.html, con el marcado de Basecoat (.dropdown-menu > [data-popover] > [role=menu]) manejado por React.
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { avatarHue, initials } from '@growthfy/core/brand.js';
import { Icon } from '../../components/icon.tsx';
import type { Session } from '../../lib/client.ts';
import { demo } from '../../lib/env.ts';
import { setTheme, useTheme, type Theme } from '../../lib/theme.ts';
import { NotificationsPanel } from '../../features/notifications/index.ts';
import { ReportDialog, personas, switchPersona, useSignOut } from '../../features/session/index.ts';

const THEMES: [Theme, string, string][] = [['light', 'Claro', 'sun'], ['dark', 'Oscuro', 'moon'], ['system', 'Sistema', 'panel']];

/** Una opción del menú: Enter o espacio la eligen, igual que el clic. */
function Item({ role = 'menuitem', checked, onSelect, children }: { role?: 'menuitem' | 'menuitemradio'; checked?: boolean; onSelect: () => void; children: ReactNode }) {
  return (
    <div role={role} aria-checked={role === 'menuitemradio' ? checked : undefined} tabIndex={-1}
      onClick={onSelect} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(); } }}>{children}</div>
  );
}

interface UserMenuProps { session: Session; page: string; module: string }

export function UserMenu({ session, page, module }: UserMenuProps) {
  const [open, setOpen] = useState(false);
  const [report, setReport] = useState(false);
  const [notify, setNotify] = useState(false);
  const theme = useTheme();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const signOut = useSignOut();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const items = () => [...(root.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])];

  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('click', outside);
    requestAnimationFrame(() => (items().find(el => el.getAttribute('aria-checked') === 'true') ?? items()[0])?.focus());
    return () => document.removeEventListener('click', outside);
  }, [open]);

  const close = () => { setOpen(false); button.current?.focus(); };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const list = items(), i = list.indexOf(document.activeElement as HTMLElement);
    list[(i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]?.focus();
  };
  const leave = () => { if (demo) location.href = location.pathname; else signOut.mutate(); };

  /** Cierra el menú y después hace lo elegido. */
  const pick = (fn: () => void) => () => { close(); fn(); };

  return (
    <>
      <div id="user-menu" className="dropdown-menu" ref={root} onKeyDown={onKey}>
        <button ref={button} type="button" className="user-btn" id="user-menu-trigger" aria-haspopup="menu" aria-controls="user-menu-list" aria-expanded={open} onClick={() => setOpen(o => !o)}>
          <span className="av lg" style={{ '--h': avatarHue(session.me.id) } as CSSProperties}>{initials(session.me.name)}</span>
          <span className="who"><strong className="small">{session.me.name}</strong><span className="muted xs">{session.me.roleName}</span></span>
          <Icon name="chevrons" className="i muted" />
        </button>
        <div data-popover aria-hidden={!open} data-side="top" data-align="start">
          <div role="menu" id="user-menu-list" aria-labelledby="user-menu-trigger">
            <div role="group" aria-labelledby="menu-theme">
              <div role="heading" aria-level={3} id="menu-theme">Tema</div>
              {THEMES.map(([id, label, icon]) => <Item key={id} role="menuitemradio" checked={theme === id} onSelect={pick(() => setTheme(id))}><Icon name={icon} />{label}</Item>)}
            </div>
            {demo && (
              <>
                <hr role="separator" />
                <div role="group" aria-labelledby="menu-demo">
                  <div role="heading" aria-level={3} id="menu-demo">Demo: ver como</div>
                  {personas.map(u => (
                    <Item key={u.id} role="menuitemradio" checked={session.me.id === u.id} onSelect={pick(() => void switchPersona(queryClient, u.id))}>
                      <span className="av" style={{ '--h': avatarHue(u.id) } as CSSProperties}>{initials(u.name)}</span><span>{u.label}</span>
                    </Item>
                  ))}
                </div>
              </>
            )}
            <hr role="separator" />
            <Item onSelect={pick(() => setNotify(true))}><Icon name="bell" />Notificaciones</Item>
            <Item onSelect={pick(() => setReport(true))}><Icon name="bug" />Reportar un error</Item>
            {session.isDev && <Item onSelect={pick(() => void navigate({ to: '/dev' }))}><Icon name="terminal" />Consola de desarrollo</Item>}
            <hr role="separator" />
            <Item onSelect={pick(leave)}><Icon name="logout" />{demo ? 'Salir de la demo' : signOut.isPending ? 'Cerrando…' : 'Cerrar sesión'}</Item>
          </div>
        </div>
      </div>
      <NotificationsPanel open={notify} onClose={() => setNotify(false)} />
      <ReportDialog open={report} onClose={() => setReport(false)} page={page} module={module} role={session.me.roleName || ''} />
    </>
  );
}
