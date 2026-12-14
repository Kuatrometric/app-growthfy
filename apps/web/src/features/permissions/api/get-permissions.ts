// Una llamada, un archivo: la clave de caché, la función que trae los datos y su queryOptions.
// Hoy lee el catálogo de @growthfy/core; cuando venga de la base, cambia solo queryFn.
import { queryOptions, useSuspenseQuery } from '@tanstack/react-query';
import { createQueryKeys } from '@growthfy/react';
import { GROUPS } from '@growthfy/core/rbac.js';

export interface PermissionItem { code: string; label: string }
export interface PermissionGroup { module: string; label: string; items: PermissionItem[] }

export const permissionKeys = createQueryKeys('permissions');

export async function getPermissions(): Promise<PermissionGroup[]> {
  return GROUPS.map((g: PermissionGroup) => ({ module: g.module, label: g.label, items: g.items.map(({ code, label }) => ({ code, label })) }));
}

export const permissionsQueryOptions = () => queryOptions({ queryKey: permissionKeys.lists(), queryFn: getPermissions, staleTime: Infinity });

export const usePermissions = () => useSuspenseQuery(permissionsQueryOptions());
