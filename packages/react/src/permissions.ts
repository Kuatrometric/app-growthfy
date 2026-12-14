// Permisos en la interfaz: solo muestran u ocultan. El que decide es el backend.
// El proyecto inyecta `has(code)`; un permiso puede ser un código, una lista (alcanza con uno) o null (siempre).
import { createContext, createElement as h, useContext, type ReactNode } from 'react';

export type Has = (code: string) => boolean;
export type Permission = string | readonly string[] | null | undefined;

export function allows(has: Has, permission: Permission): boolean {
  if (permission == null) return true;
  const list: readonly string[] = typeof permission === 'string' ? [permission] : permission;
  return list.length === 0 || list.some(code => has(code));
}

const PermissionsContext = createContext<Has>(() => false);

export function PermissionsProvider({ has, children }: { has: Has; children?: ReactNode }) {
  return h(PermissionsContext.Provider, { value: has }, children);
}

export function usePermission(permission: Permission): boolean {
  return allows(useContext(PermissionsContext), permission);
}

export interface CanProps {
  permission: Permission;
  fallback?: ReactNode;
  children?: ReactNode;
}

/** `<Can permission="clientes:manage" fallback={…}>…</Can>` */
export function Can({ permission, fallback = null, children }: CanProps): ReactNode {
  return usePermission(permission) ? children : fallback;
}
