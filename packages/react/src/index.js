// Base de React y TanStack, agnóstica del proyecto. Qué es cada cosa y cómo se usa: docs/REACT.md.
export { createQueryClient, createQueryKeys, isPermanentError, retryTransient, QUERY_DEFAULTS } from './query.js';
export { createAppRouter, resolveHistory, HISTORIES } from './router.js';
export { allows, PermissionsProvider, usePermission, Can } from './permissions.js';
export { ErrorBoundary, DefaultErrorFallback } from './error-boundary.js';
export { AppProvider } from './app-provider.js';
