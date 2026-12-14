# packages/

Lo que otros importan: reglas de negocio, cliente de la API, conectores, servidor MCP y UI compartida.

Regla: `apps/` = se despliega, `packages/` = se importa. Un paquete se justifica si tiene dos o más consumidores o un límite que vale la pena hacer respetar. Hoy hay tres, en JavaScript puro (los dos primeros los carga el navegador tal cual, con rutas relativas, sin build ni import map):

- `core/`: reglas de negocio puras y permisos (`src/rbac.js`).
- `connectors/`: GA4, Google Ads, Meta Ads, Search Console, cliente MCP y reglas de conexiones.
- `mcp/`: la lógica del servidor MCP (protocolo, herramientas, validaciones), sin I/O propio: la base y la red se inyectan. Solo la usa la Edge Function `mcp`; el navegador no la necesita.

El navegador publica `packages/*/src/`. Las Edge Functions no importan de acá: usan la copia generada en `apps/api/supabase/functions/_shared/` (`node tools/sync-shared.mjs`). El resto llega en las fases siguientes de la épica #2.
