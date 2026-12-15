// Base de React y TanStack, agnóstica del proyecto. Qué es cada cosa y cómo se usa: docs/REACT.md.
export { createQueryClient, createQueryKeys, isPermanentError, retryTransient, QUERY_DEFAULTS, type ErrorLike } from './query.ts';
export { createAppRouter, resolveHistory, routeSearch, parseRouteSearch, HISTORIES, type AppRouterContext, type CreateAppRouterOptions, type HistoryName } from './router.ts';
export { allows, PermissionsProvider, usePermission, Can, type Has, type Permission, type CanProps } from './permissions.ts';
export { ErrorBoundary, DefaultErrorFallback, type ErrorBoundaryProps, type FallbackProps } from './error-boundary.ts';
export { AppProvider, type AppProviderProps } from './app-provider.ts';
export { shortcutBlocked, isSubmitShortcut, useShortcuts, type KeyLike } from './shortcuts.ts';
export { readStored, writeStored, useStoredState, type StorageLike } from './stored-state.ts';
