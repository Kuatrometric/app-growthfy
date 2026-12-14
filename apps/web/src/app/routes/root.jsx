// Marco de todas las rutas: navegación y el lugar donde se pinta cada pantalla.
import { createRootRouteWithContext, Link, Outlet } from '@tanstack/react-router';
import { NotFound } from '../../components/not-found.jsx';

function Layout() {
  return (
    <div className="web-shell">
      <nav aria-label="Secciones" className="row gap-xs">
        <Link to="/" className="btn" data-variant="ghost" data-size="sm" activeOptions={{ exact: true }}>Inicio</Link>
        <Link to="/permisos" className="btn" data-variant="ghost" data-size="sm">Permisos</Link>
      </nav>
      <main><Outlet /></main>
    </div>
  );
}

export const rootRoute = createRootRouteWithContext()({ component: Layout, notFoundComponent: NotFound });
