// Importar datos en React: la misma ruta que en la app de Alpine (#/importar). ?kind=clients|projects|time|invoices abre el importador con ese tipo
// (lo usan los botones «Importar» de otras pantallas, también desde Alpine: go('import', { kind })).
import { createRoute } from '@tanstack/react-router';
import { ImportPage } from '../../features/import/index.ts';
import { rootRoute } from './root.tsx';

function Import() {
  const { kind } = importRoute.useSearch();
  return <ImportPage key={kind ?? ''} initialKind={kind ?? ''} />;
}

export const importRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/importar',
  validateSearch: (s: Record<string, unknown>): { kind?: string } => (typeof s.kind === 'string' ? { kind: s.kind } : {}),
  component: Import,
});
