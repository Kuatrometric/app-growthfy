// Permisos en la interfaz: solo muestran u ocultan. El que decide es el backend.
// El proyecto inyecta `has(code)`; un permiso puede ser un código, una lista (alcanza con uno) o null (siempre).
import { createContext, createElement as h, useContext } from 'react';

export function allows(has, permission) {
  if (permission == null) return true;
  const list = Array.isArray(permission) ? permission : [permission];
  return list.length === 0 || list.some(code => has(code));
}

const PermissionsContext = createContext(() => false);

export function PermissionsProvider({ has, children }) {
  return h(PermissionsContext.Provider, { value: has }, children);
}

export function usePermission(permission) {
  return allows(useContext(PermissionsContext), permission);
}

/** `<Can permission="clientes:manage" fallback={…}>…</Can>` */
export function Can({ permission, fallback = null, children }) {
  return usePermission(permission) ? children : fallback;
}
