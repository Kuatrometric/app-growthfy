// Marco de todas las rutas: navegación y el lugar donde se pinta cada pantalla.
import { createRootRouteWithContext, Link, Outlet } from '@tanstack/react-router';
import type { AppRouterContext } from '@growthfy/react';
import { NotFound } from '../../components/not-found.tsx';
import { UserMenu } from '../../features/session/index.ts';

function Layout() {
  return (
    <div className="web-shell">
      <header className="row wrap web-top">
        <nav aria-label="Secciones" className="row gap-xs">
          <Link to="/" className="btn" data-variant="ghost" data-size="sm" activeOptions={{ exact: true }}>Inicio</Link>
          <Link to="/permisos" className="btn" data-variant="ghost" data-size="sm">Permisos</Link>
        </nav>
        <UserMenu />
      </header>
      <main><Outlet /></main>
    </div>
  );
}

export const rootRoute = createRootRouteWithContext<AppRouterContext>()({ component: Layout, notFoundComponent: NotFound });
