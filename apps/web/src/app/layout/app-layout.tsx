// El marco de todas las rutas: menú lateral, barra superior con la miga y el lugar donde se pinta cada pantalla.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Outlet, useRouterState } from '@tanstack/react-router';
import { Icon } from '../../components/icon.tsx';
import { Bell } from '../../features/alerts/index.ts';
import { useCurrentSession } from '../../lib/session-context.ts';
import { Sidebar } from './sidebar.tsx';
import { Tabbar } from './tabbar.tsx';
import { pageLabel, webNav } from './nav.ts';

const BREAKPOINT = 1024;   // el mismo data-breakpoint que el menú de la app de Alpine
const isMobile = () => window.innerWidth < BREAKPOINT;

export function AppLayout() {
  const session = useCurrentSession();
  const pathname = useRouterState({ select: s => s.location.pathname });
  const groups = useMemo(() => webNav(session), [session]);
  const [open, setOpen] = useState(() => !isMobile());
  const close = useCallback(() => setOpen(false), []);
  const label = pageLabel(groups, pathname);

  // En el teléfono, Escape cierra el menú abierto (como el JS de Basecoat en la app de Alpine).
  useEffect(() => {
    if (!open || !isMobile()) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [open, close]);

  return (
    <>
      <Sidebar session={session} groups={groups} pathname={pathname} open={open} onClose={close} isMobile={isMobile} />
      <main className="app-main">
        <header className="topbar">
          <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" aria-label="Mostrar u ocultar navegación" aria-controls="sidebar" aria-expanded={open}
            onClick={() => setOpen(o => !o)}><Icon name="panel" /></button>
          <nav className="crumbs" aria-label="Ubicación">
            <span className="muted hide-sm">{session.tenant.name}</span>
            {label && <><span className="sep hide-sm">/</span><strong className="crumb-current">{label}</strong></>}
          </nav>
          <span className="grow" />
          <Bell />
        </header>
        <Outlet />
      </main>
      <Tabbar groups={groups} pathname={pathname} open={open} onMore={() => setOpen(o => !o)} />
    </>
  );
}
