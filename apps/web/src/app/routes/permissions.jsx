// La ruta precarga los datos con el loader y la pantalla los lee de la caché: sin esqueleto al navegar.
import { createRoute } from '@tanstack/react-router';
import { permissionsQueryOptions, PermissionList } from '../../features/permissions/index.js';
import { PageHeader } from '../../components/page-header.jsx';
import { rootRoute } from './root.jsx';

function PermissionsPage() {
  return (
    <>
      <PageHeader title="Permisos" description="Qué puede hacer cada rol, por módulo." />
      <PermissionList />
    </>
  );
}

export const permissionsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/permisos',
  loader: ({ context }) => context.queryClient.ensureQueryData(permissionsQueryOptions()),
  component: PermissionsPage,
});
