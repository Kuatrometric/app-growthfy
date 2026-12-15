// La ruta precarga los datos con el loader y la pantalla los lee de la caché: sin esqueleto al navegar.
import { createRoute } from '@tanstack/react-router';
import { permissionsQueryOptions, PermissionList } from '../../features/permissions/index.ts';
import { PageHeader } from '../../components/page-header.tsx';
import { rootRoute } from './root.tsx';

function PermissionsPage() {
  return (
    <section className="page">
      <PageHeader title="Permisos" description="Todos los permisos por módulo, y cuáles tenés vos." />
      <PermissionList />
    </section>
  );
}

export const permissionsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/permisos',
  loader: ({ context }) => context.queryClient.ensureQueryData(permissionsQueryOptions()),
  component: PermissionsPage,
});
