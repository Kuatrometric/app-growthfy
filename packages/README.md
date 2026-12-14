# packages/

Lo que otros importan: reglas de negocio, cliente de la API, conectores, servidor MCP y UI compartida.

Regla: `apps/` = se despliega, `packages/` = se importa. Un paquete se justifica si tiene dos o más consumidores o un límite que vale la pena hacer respetar. Hoy hay seis, en JavaScript puro salvo `react`, que es TypeScript (los cuatro primeros los carga el navegador tal cual, con rutas relativas, sin build ni import map; `react` la empaqueta Vite dentro de `apps/web`):

- `core/`: reglas de negocio puras y permisos (`src/rbac.js`).
- `connectors/`: GA4, Google Ads, Meta Ads, Search Console, cliente MCP y reglas de conexiones.
- `ui/`: estilos compartidos (tokens, base, components, shell, patterns, states, responsive, motion), `icons.svg`, `assets/` (logos), Alpine, motion, scroll-fade, theme, charts y `core.js` (configuración, cliente de Supabase y utilidades que usan la app, el portal y el backoffice; el registro de pantallas es de la app: `apps/app/js/core.js`).
- `client/`: cómo las apps le hablan a la API. Un dominio por pantalla (`src/<id>/`: `real.js` con Supabase, `demo.js` sobre la base en memoria, `model.js` con lo que comparten pantalla y demo, e `index.js` con `api()`), las lecturas compartidas (`src/queries.js`), lo que recibe del entorno (`src/runtime.js`: cliente de Supabase, `demo`, config y sesión, que cada app le pasa con `configureClient`; el paquete no importa `ui/` ni lee `window`), la forma de la sesión fuera de Alpine (`src/session/model.js`, `sessionView`) y la base de la demo (`src/demo/`: db, seed, convert). `tests/client-contract.test.mjs` vigila que real y demo tengan la misma interfaz.
- `react/`: en TypeScript, la base de React y TanStack (QueryClient, claves de caché, router, permisos, corte de errores), agnóstica del proyecto: solo importa de sí misma y de npm (`docs/REACT.md`). La usa `apps/web`, que la empaqueta con Vite; no se publica suelta.
- `mcp/`: la lógica del servidor MCP (protocolo, herramientas, validaciones), sin I/O propio: la base y la red se inyectan. Solo la usa la Edge Function `mcp`; el navegador no la necesita.

El navegador publica `packages/{core,connectors,ui,client}/src/` (`BROWSER_PACKAGES` en `tools/site.mjs`); `mcp` es de servidor y nunca se publica, y `react` sale dentro del bundle de `apps/web` (`dist/web/`). Las Edge Functions no importan de acá: usan la copia generada en `apps/api/supabase/functions/_shared/` (`node tools/sync-shared.mjs`). El resto llega en las fases siguientes de la épica #2.
