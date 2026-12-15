// Menú lateral con las clases de Basecoat y packages/ui, igual al de la app de Alpine (apps/app/index.html).
// Abrir y cerrar lo maneja React (aria-hidden e inert), sin el JS de Basecoat.
import type { MouseEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { Icon } from '../../components/icon.tsx';
import { cfg, demo } from '../../lib/env.ts';
import type { Session } from '../../lib/client.ts';
import { UserMenu } from './user-menu.tsx';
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
  // En el teléfono el menú tapa la pantalla: se cierra al elegir algo o al tocar afuera.
  const onClick = (e: MouseEvent<HTMLElement>) => {
    const target = e.target as HTMLElement;
    if (target === e.currentTarget || (isMobile() && target.closest('a'))) onClose();
  };
  // La pantalla abierta, para el contexto de «Reportar un error».
  const current = groups.flatMap(g => g.items).find(i => i.inApp && i.to === pathname);
  const page = pathname === '/' ? 'home' : current?.id ?? pathname.replace(/^\//, '');
  const pageName = pathname === '/' ? 'Inicio' : current?.label ?? '';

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
        <footer><UserMenu session={session} page={page} module={pageName} /></footer>
      </nav>
    </aside>
  );
}
