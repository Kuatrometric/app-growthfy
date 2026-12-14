// Lo que la feature ofrece al resto de la app. Desde afuera se importa de acá, nunca de sus carpetas internas.
export { permissionKeys, permissionsQueryOptions, usePermissions, getPermissions, type PermissionGroup, type PermissionItem } from './api/get-permissions.ts';
export { PermissionList } from './components/permission-list.tsx';
