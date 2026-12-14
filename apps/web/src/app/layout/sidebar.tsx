// Menú lateral con las clases de Basecoat y packages/ui, igual al de la app de Alpine (apps/app/index.html).
// Abrir y cerrar lo maneja React (aria-hidden e inert), sin el JS de Basecoat.
import type { MouseEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { initials } from '@growthfy/core/brand.js';
import { Icon } from '../../components/icon.tsx';
import { cfg, demo } from '../../lib/env.ts';
import type { Session } from '../../lib/client.ts';
import { useSignOut } from '../../features/session/index.ts';
import type { NavGroup } from './nav.ts';
import logo from '../../../../../packages/ui/src/assets/logo.svg?url';

interface SidebarProps {
  session: Session;
  groups: NavGroup[];
  pathname: string;
  open: boolean;
  onClose: () => void;
  isMobile: () => boolean;
}

export function Sidebar({ session, groups, pathname, open, onClose, isMobile }: SidebarProps) {
  const signOut = useSignOut();
  // En el teléfono el menú tapa la pantalla: se cierra al elegir algo o al tocar afuera.
  const onClick = (e: MouseEvent<HTMLElement>) => {
    const target = e.target as HTMLElement;
    if (target === e.currentTarget || (isMobile() && target.closest('a'))) onClose();
  };
  const leaveDemo = () => { location.href = location.pathname; };

  return (
    <aside id="sidebar" className="sidebar" data-side="left" data-sidebar-initialized="true" aria-label="Navegación" aria-hidden={!open} inert={!open} onClick={onClick}>
      <nav aria-label="Secciones">
        <header>
          <Link to="/" className="workspace">
            <div className="logo-mark sm"><img src={session.tenant.logo || logo} alt="" /></div>
            <div className="workspace-name">
              <strong>{session.tenant.name || cfg.APP_NAME}</strong>
              <span className="muted xs">{demo ? 'Demo · datos ficticios' : cfg.APP_NAME}</span>
            </div>
          </Link>
        </header>
        <section className="scrollbar-sm">
          {groups.map(g => (
            <div role="group" aria-label={g.label} key={g.label}>
              <h3 role="presentation" aria-hidden="true">{g.label}</h3>
              <ul>
                {g.items.map(item => {
                  const active = item.inApp && item.to === pathname;
                  const inner = <><Icon name={item.icon} /><span>{item.label}</span></>;
                  return (
                    <li key={item.id}>
                      {item.inApp
                        ? <Link to={item.to as '/'} data-mod={item.id} aria-current={active ? 'page' : undefined} data-active={active}>{inner}</Link>
                        : <a href={item.to} data-mod={item.id}>{inner}</a>}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </section>
        <footer>
          <div className="user-btn">
            <span className="av lg">{initials(session.me.name)}</span>
            <span className="who"><strong className="small">{session.me.name}</strong><span className="muted xs">{session.me.roleName}</span></span>
          </div>
          {demo
            ? <button type="button" className="btn w-full" data-variant="ghost" data-size="sm" onClick={leaveDemo}><Icon name="logout" />Salir de la demo</button>
            : <button type="button" className="btn w-full" data-variant="ghost" data-size="sm" disabled={signOut.isPending} onClick={() => signOut.mutate()}><Icon name="logout" />{signOut.isPending ? 'Cerrando…' : 'Cerrar sesión'}</button>}
        </footer>
      </nav>
    </aside>
  );
}
