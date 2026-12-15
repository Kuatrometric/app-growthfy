# Inventario de Growthfy (generado desde el código)

> **No se edita a mano.** Lo genera `node tools/inventario.mjs` leyendo el código, y `npm test` falla si quedó viejo.
> Es un mapa para ubicarse: la verdad está en los archivos que cita. Las reglas para usarlo están en [AGENTS.md](../AGENTS.md).

## Consistencia

- ✓ Cada pantalla tiene su controlador y su vista, y cada migración su rollback, sin versiones repetidas.

## Huecos de documentación

Lo que existe en el código y la documentación de referencia todavía no menciona. Se cierra actualizando el documento, no el código.

- Migraciones que no figuran en la tabla de `apps/api/supabase/README.md`: **23 de 82**: `20261114000100_fx_auto`, `20261115000100_billing_entity`, `20261123000100_invite_pending`, `20261125000100_deliverables`, `20261126000100_portal_deliverables`, `20261127000100_connections`, `20261128000100_assistant_external`, `20261129000100_assistant_deliverables`, `20261130000100_assistant_hours_off`, `20261201000100_search_console`, `20261202000100_ga4`, `20261203000100_google_ads`, `20261204000100_meta_ads`, `20261205000100_invoice_issuer_data`, `20261206000100_factura_e`, `20261224000100_creative_studio_phase1`, `20261224000200_creative_studio_phase2`, `20261224000300_creative_studio_phase3`, `20261224000400_creative_studio_phase4`, `20261224000500_creative_studio_images`, `20261224000600_creative_studio_formats`, `20261224000700_creative_studio_polish`, `20261224000800_security_hardening`.
- Edge Functions que no figuran en `apps/api/supabase/functions/README.md`: **1 de 11**: `creative-studio`.

## Pantallas (21, `packages/core/src/screens.js`)

| id | Ruta | Nombre | Grupo | Permiso para verla | Notas |
|---|---|---|---|---|---|
| `home` | `#/inicio` | Inicio | General | — |  |
| `bots` | `#/bots` | Bots | General | — | solo demo, siempre activa |
| `crm` | `#/comercial` | Oportunidades | Comercial | `crm:view` |  |
| `proposals` | `#/propuestas` | Propuestas | Comercial | `crm:view` |  |
| `clients` | `#/clientes` | Clientes | Clientes | `clientes:view` |  |
| `strategy` | `#/estrategia` | Estrategia | Clientes | `clientes:view` o `contenidos:view` | dentro de «clients» |
| `projects` | `#/proyectos` | Proyectos | Clientes | `proyectos:view` |  |
| `tasks` | `#/tareas` | Tareas | Operación | `tareas:view` o `tareas:manage` o `horas:own` |  |
| `content` | `#/contenidos` | Contenidos | Operación | `contenidos:view` |  |
| `time` | `#/horas` | Horas | Operación | `horas:own` o `horas:view_all` |  |
| `capacity` | `#/capacidad` | Capacidad | Operación | `equipo:view` o `capacidad:manage` |  |
| `invoices` | `#/facturacion` | Facturación | Finanzas | `facturacion:view` |  |
| `expenses` | `#/gastos` | Gastos | Finanzas | `gastos:view` |  |
| `reports` | `#/reportes` | Reportes | según permisos | `finanzas:view` o `reportes:view` |  |
| `team` | `#/equipo` | Equipo | Agencia | `equipo:view` |  |
| `agency` | `#/agencia` | Configuración | Agencia | `agencia:manage` |  |
| `import` | `#/importar` | Importar datos | Agencia | `clientes:manage` o `proyectos:manage` o `horas:own` o `horas:manage_all` o `facturacion:manage` |  |
| `connections` | `#/conexiones` | Conexiones | Agencia | `conexiones:manage` o `agencia:manage` |  |
| `assistant` | — | Conectar con IA | Agencia | — | oculta en el menú |
| `notifications` | — | Notificaciones | Agencia | — | oculta en el menú |
| `dev` | `#/dev` | Consola de desarrollo | Desarrollo | — | solo desarrollo |

Cada pantalla es una carpeta `apps/app/features/<id>/`: `<id>.js` (realApi + demoApi + componente), `<id>.html` (la vista), y si los tiene `<id>.css` y sus tests `*.test.mjs`. Páginas aparte: `apps/portal/portal.html` (`apps/portal/js/`), `apps/admin/admin.html` (`apps/admin/js/`), `apps/app/privacidad.html`.

## Lógica pura (29, `packages/core/src/`)

| Archivo | Qué dice su encabezado |
|---|---|
| `packages/core/src/agency.js` | Cálculos de agencia: funciones puras, sin DOM ni red. Las usan los módulos, la demo y los tests (apps/app/features/agency/agency.test.mjs). |
| `packages/core/src/agents.js` | Agentes de IA (20261214000100_ai_agents): reglas puras que usan la app, la demo y las pruebas. Los mensajes son los mismos que la base. |
| `packages/core/src/alert-groups.js` | Agrupación de las alertas de la campana (apps/app/js/alerts.js): por cliente, o por la entidad cuando no tiene cliente. |
| `packages/core/src/alerts.js` | Reglas de alertas de Growthfy: funciones puras (docs/DATA-MODEL.md → «Alertas»). La demo las corre en el navegador; |
| `packages/core/src/arca.js` | Factura electrónica de ARCA (ex AFIP): funciones puras, sin red ni dependencias. Ver docs/ARCA.md. |
| `packages/core/src/assistant.js` | «Conectar con IA»: funciones puras (sin DOM ni core.js, así corren también en Node para los tests). |
| `packages/core/src/bots.js` | Catálogo, chat compartido, flujos (rutinas), métricas y microVM (/workspace) de los Bots de la agencia. |
| `packages/core/src/brand.js` | Sello único de la agencia en todos los documentos y en el portal (docs/DATA-MODEL.md → «Contacto, cobros y marca»). |
| `packages/core/src/creative-images.js` | El editor es dueño del texto sin guardar. Una respuesta de generación solo aporta el archivo. |
| `packages/core/src/creative.js` | Capa pura del Estudio Creativo IA (Fase 1, docs/DATA-MODEL.md → «Estudio Creativo IA»). |
| `packages/core/src/deeplink.js` | Links directos a una entidad: «#/<pantalla>/<uuid>» (los arman los avisos de Growthfy Watch, docs/WEBHOOKS.md). Sin DOM: probado con Node. |
| `packages/core/src/delete.js` | Eliminar para siempre: conteos de la confirmación y reglas, con la misma forma que las vistas previas de la base |
| `packages/core/src/errors.js` | Errores de la base: funciones puras que comparten la app (core.js) y las páginas que no la cargan. |
| `packages/core/src/format.js` | Cómo se muestran fechas, importes y números en toda la interfaz (Alpine y React), con el idioma, la moneda y la zona horaria de la agencia. |
| `packages/core/src/import.js` | Importador de planillas (módulo Importar datos): funciones puras, sin DOM ni red (apps/app/features/import/import.test.mjs). |
| `packages/core/src/labels.js` | Textos de los valores de la base (enums de docs/DATA-MODEL.md): datos puros que comparten las pantallas, la demo y packages/client. |
| `packages/core/src/notify.js` | Notificaciones fuera de la app (email y WhatsApp): catálogo y reglas puras que usan la pantalla y la demo. |
| `packages/core/src/objects.js` | Utilidades de objetos sin DOM ni red: armar un patch con solo las claves que corresponden. |
| `packages/core/src/onboarding.js` | Alta según el tipo de agencia: perfil (servicios y tamaño del equipo) → módulos activos y recomendados. |
| `packages/core/src/proposals.js` | Reglas puras de propuestas y de clientes nuevos desde una oportunidad (docs/DATA-MODEL.md → Fase 2, «Cliente nuevo desde una oportunidad»… |
| `packages/core/src/rbac.js` | Permisos granulares `módulo:acción`. Funciones puras: la base es la que decide (private_rbac.has_perm en |
| `packages/core/src/sample.js` | Datos de ejemplo: reglas puras del borrado (las mismas que public.remove_sample_data, migración 20261117000100_onboarding.sql). |
| `packages/core/src/screens.js` | Las pantallas de la app y cómo se arma el menú: lo mismo para el shell de Alpine (apps/app/js/routes.js y shell.js) y el de React… |
| `packages/core/src/share.js` | Links privados para clientes (share_link, docs/DATA-MODEL.md → Fase 2). El token va en el # para que no viaje en logs ni en el Referer. |
| `packages/core/src/strategy.js` | Reglas puras de la estrategia de cliente (docs/DATA-MODEL.md → «Estrategia de cliente»). La base (save_strategy) valida lo mismo. |
| `packages/core/src/task-ai.js` | «Que la haga la IA» (20261212000100_task_ai): reglas, etiquetas y cronómetro de los pedidos a la IA (task_ai_run). |
| `packages/core/src/text.js` | Texto: funciones puras sin DOM ni red, compartidas por la app, el portal y el backoffice (tests/text.test.mjs). |
| `packages/core/src/timer.js` | Cronómetro de Horas: funciones puras compartidas por el módulo Horas y por la pastilla global del shell. |
| `packages/core/src/timesheets.js` | Horas con menos fricción: funciones puras (tests/timesheets.test.mjs). Las usan Horas, Tareas, la demo y las alertas. |

## Conectores (6, `packages/connectors/src/`)

| Archivo | Qué dice su encabezado |
|---|---|
| `packages/connectors/src/connections.js` | Conexiones de la agencia con servicios externos (docs/CONNECTORS.md, docs/DATA-MODEL.md → «Conexiones»): funciones puras, sin DOM ni red. |
| `packages/connectors/src/ga4.js` | Conector de Google Analytics 4 (docs/DATA-MODEL.md → «Google Analytics 4»): reglas puras y cliente de las APIs de GA4 con la red inyectada. |
| `packages/connectors/src/google-ads.js` | Conector de Google Ads (docs/DATA-MODEL.md → «Google Ads»): reglas puras y cliente de la API de Google Ads con la red inyectada. |
| `packages/connectors/src/mcp-client.js` | Cliente MCP mínimo (Streamable HTTP, sin estado propio) para hablar con los servidores de las conexiones de una agencia. |
| `packages/connectors/src/meta-ads.js` | Conector de Meta Ads (docs/DATA-MODEL.md → «Meta Ads»): reglas puras y cliente de la Graph API / Marketing API de Meta con la red inyectada. |
| `packages/connectors/src/search-console.js` | Conector de Google Search Console (docs/CONNECTORS.md, docs/DATA-MODEL.md → «Search Console»): reglas puras y un cliente de las APIs de |

## Servidor MCP (1, `packages/mcp/src/`)

| Archivo | Qué dice su encabezado |
|---|---|
| `packages/mcp/src/handler.js` | Servidor MCP de Growthfy: lógica del protocolo (Streamable HTTP, sin estado, solo POST con JSON-RPC 2.0). |

Las Edge Functions no importan de `packages/`: usan la copia generada en `apps/api/supabase/functions/_shared/` (8 archivos, `node tools/sync-shared.mjs`; `npm test` falla si quedó vieja).

## React y TanStack (`apps/web/` y `packages/react/`)

`apps/web` se arma con Vite y se publica en `/web/`. Features (3, `apps/web/src/features/`): `expenses`, `permissions`, `session`. Cómo se suma una: `docs/REACT.md`.

| Archivo de `packages/react/src/` (TypeScript, agnóstico del proyecto) | Qué dice su encabezado |
|---|---|
| `packages/react/src/app-provider.ts` | Todo lo que una app necesita alrededor de sus pantallas, en un solo componente: caché de datos, permisos y corte de errores. |
| `packages/react/src/error-boundary.ts` | Corta un error de render en una parte de la pantalla y ofrece reintentar. Con TanStack Query, el reintento también |
| `packages/react/src/index.ts` | Base de React y TanStack, agnóstica del proyecto. Qué es cada cosa y cómo se usa: docs/REACT.md. |
| `packages/react/src/permissions.ts` | Permisos en la interfaz: solo muestran u ocultan. El que decide es el backend. |
| `packages/react/src/query.ts` | Cliente de TanStack Query con valores por defecto para apps de gestión, y la fábrica de claves de caché de cada dominio. |
| `packages/react/src/router.ts` | Router de TanStack con el historial elegido por el proyecto y el QueryClient en el contexto de las rutas, |
| `packages/react/src/shortcuts.ts` | Atajos de teclado de una pantalla. Agnóstico: no sabe qué hace cada tecla, solo cuándo no corresponde atenderla. |

| Librería de npm (`apps/web/package.json`) | Versión | Uso |
|---|---|---|
| `@supabase/supabase-js` | 2.118.0 | navegador |
| `@tanstack/react-query` | 5.108.4 | navegador |
| `@tanstack/react-router` | 1.170.46 | navegador |
| `react` | 19.3.1 | navegador |
| `react-dom` | 19.3.1 | navegador |
| `@vitejs/plugin-react` | 6.3.0 | build |
| `vite` | 8.4.0 | build |

## Migraciones (82, `apps/api/supabase/migrations/`)

Se aplican en orden de nombre. Última versión: `20261224001400`; una migración nueva va **después** de esa.

| Versión | Nombre | Rollback | En `apps/api/supabase/README.md` | Qué dice su encabezado |
|---|---|---|---|---|
| 20261104000100 | `baseline` | ✓ | ✓ | base (Fase 1): tablas, restricciones, índices, catálogo de permisos, ayudantes de RLS/RBAC en `private`, |
| 20261104000200 | `rpc` | ✓ | ✓ | RPC atómicas (docs/DATA-MODEL.md → «Funciones»): alta de agencia, contexto de sesión, facturación, cobros, |
| 20261104000300 | `metrics` | ✓ | ✓ | agency_metrics(p_month): lo que muestra Inicio, con las mismas reglas que packages/core/src/agency.js |
| 20261104000400 | `alerts` | ✓ | ✓ | current_alerts(): las alertas calculadas para quien llama, con las mismas reglas y los mismos textos que packages/core/src/alerts.js |
| 20261104000500 | `dev_console` | ✓ | ✓ | consola de desarrollo: reportes de error de las personas (bug_report) y registro de errores de la app (app_log). |
| 20261104000600 | `cost_privacy` | ✓ | ✓ | privacidad de costos (docs/DATA-MODEL.md → time_entry «Privacidad de costos») y project_usage. |
| 20261105000100 | `phase2_schema` | ✓ | ✓ | Fase 2, esquema (docs/DATA-MODEL.md → «Fase 2»): catálogo de permisos nuevo (crm:*, contenidos:*, capacidad:manage), roles de fábrica, |
| 20261105000200 | `phase2_rpc` | ✓ | ✓ | Fase 2, RPC (docs/DATA-MODEL.md → «Funciones nuevas»): comercial (move_deal, win_deal, send_proposal, accept_proposal, |
| 20261105000300 | `retainer_counts` | ✓ | ✓ | regla de MRR actualizada (docs/DATA-MODEL.md → «Métricas», agency.retainerCounts): un retainer cuenta en un mes si corre ese mes y |
| 20261105000400 | `reports` | ✓ | ✓ | agency_reports(p_from, p_to) (docs/DATA-MODEL.md → «Reportes»): por mes, por cliente, por persona y pipeline, con las mismas |
| 20261105000500 | `alerts_phase2` | ✓ | ✓ | current_alerts() con las reglas de Fase 2 (docs/DATA-MODEL.md → «Alertas nuevas»): deal_stale, deal_close_overdue, |
| 20261105000600 | `portal` | ✓ | ✓ | Fase 2, portal del cliente (docs/DATA-MODEL.md → «Seguridad del portal» y «Portal: forma de portal_get»). |
| 20261106000100 | `strategy` | ✓ | ✓ | Fase 3a, estrategia de cliente (docs/DATA-MODEL.md → «Estrategia de cliente»): client_strategy (una por cliente), strategy_revision |
| 20261106000200 | `portal_strategy` | ✓ | ✓ | Fase 3a, la estrategia en el portal (docs/DATA-MODEL.md → «Estrategia de cliente» → «Portal»): portal_get (kind portal) devuelve |
| 20261107000100 | `ux_reports` | ✓ | ✓ | Correcciones de la auditoría UX (tanda 1), mes en curso y pipeline (docs/DATA-MODEL.md → «Mes en curso», «Pipeline: mensual y puntual… |
| 20261107000200 | `ux_proposals` | ✓ | ✓ | Correcciones de la auditoría UX (tanda 1), propuestas, proyectos y alertas (docs/DATA-MODEL.md → «Propuesta rechazada → la oportunidad se… |
| 20261107000300 | `kpi_checks` | ✓ | ✓ | kpi_snapshot: coherencia de los embudos (docs/DATA-MODEL.md → «Aclaraciones de la implementación (tanda 1)»): |
| 20261108000100 | `portal_docs` | ✓ | ✓ | Portal y documentos del cliente (tanda 3 de la auditoría UX; docs/DATA-MODEL.md → «Portal y documentos del cliente»). |
| 20261109000100 | `proposal_versions` | ✓ | ✓ | Versiones de propuesta (docs/DATA-MODEL.md → «Versiones de propuesta»). |
| 20261110000100 | `assistant` | ✓ | ✓ | Asistente con IA: servidor MCP de solo lectura (docs/DATA-MODEL.md → «Asistente con IA», docs/ASSISTANT.md). |
| 20261111000100 | `oauth` | ✓ | ✓ | OAuth 2.1 para clientes MCP interactivos (Grok Bot, Claude, ChatGPT) (docs/DATA-MODEL.md → «OAuth para clientes MCP interactivos»). |
| 20261112000100 | `assistant_write` | ✓ | ✓ | Asistente con IA: el servidor MCP también ESCRIBE (docs/ASSISTANT.md → «Herramientas de escritura»). |
| 20261113000100 | `backoffice` | ✓ | ✓ | backoffice del producto (admin.html): métricas de todo el producto, agencias registradas, usuarios y correos, visitas. |
| 20261114000100 | `fx_auto` | ✓ | — | tipos de cambio automáticos. |
| 20261115000100 | `billing_entity` | ✓ | — | facturar a nombre de distintas entidades. |
| 20261116000100 | `notifications` | ✓ | ✓ | notificaciones fuera de la app (email y WhatsApp). |
| 20261117000100 | `onboarding` | ✓ | ✓ | alta según el tipo de agencia, datos de ejemplo y primeros pasos. |
| 20261118000100 | `import` | ✓ | ✓ | importador de datos desde planillas (clientes, proyectos, horas y facturas históricas). |
| 20261119000100 | `timesheets` | ✓ | ✓ | horas con menos fricción: semanas enviadas, aprobadas o cerradas, y la dirección iCal de cada persona. |
| 20261119000200 | `task_comments` | ✓ | ✓ | comentarios y @menciones en tareas, y las alertas nuevas de horas y menciones. |
| 20261120000100 | `notify_hooks` | ✓ | ✓ | Avisos por email/WhatsApp de las @menciones en tareas y de las semanas de horas (enviada, aprobada, devuelta). |
| 20261122000100 | `arca` | ✓ | ✓ | factura electrónica de ARCA (ex AFIP) integrada. Ver docs/ARCA.md. |
| 20261123000100 | `invite_pending` | ✓ | — | Invitaciones pendientes de verdad: la invitación crea la cuenta de auth y carga member.auth_user_id en el acto, así que «sin auth_user_id» |
| 20261124000100 | `drop_oauth` | ✓ | ✓ | Sin OAuth: el servidor MCP se conecta solo con tokens de Growthfy (gf_pat_, y gf_ses_ para la sesión del navegador). |
| 20261125000100 | `deliverables` | ✓ | — | entregables y «sin horas» (docs/DATA-MODEL.md → «Entregables»): |
| 20261126000100 | `portal_deliverables` | ✓ | — | el portal del cliente sin horas (docs/DATA-MODEL.md → «Entregables»): |
| 20261127000100 | `connections` | ✓ | — | conexiones de la agencia con servicios externos (docs/DATA-MODEL.md → «Conexiones», docs/CONNECTORS.md): |
| 20261128000100 | `assistant_external` | ✓ | — | el asistente como cliente MCP (docs/DATA-MODEL.md → «Herramientas externas del asistente»): |
| 20261129000100 | `assistant_deliverables` | ✓ | — | entregables en el asistente con IA (docs/DATA-MODEL.md → «Entregables»): tres herramientas nuevas del servidor MCP. |
| 20261130000100 | `assistant_hours_off` | ✓ | — | el asistente sin horas (docs/DATA-MODEL.md → «Entregables y sin horas»): si la agencia apagó el módulo Horas |
| 20261201000100 | `search_console` | ✓ | — | conector de Google Search Console (docs/DATA-MODEL.md → «Search Console», docs/CONNECTORS.md): |
| 20261202000100 | `ga4` | ✓ | — | conector de Google Analytics 4 (docs/DATA-MODEL.md → «Google Analytics 4»): |
| 20261203000100 | `google_ads` | ✓ | — | conector de Google Ads (docs/DATA-MODEL.md → «Google Ads»): |
| 20261204000100 | `meta_ads` | ✓ | — | conector de Meta Ads (docs/DATA-MODEL.md → «Meta Ads»): |
| 20261205000100 | `invoice_issuer_data` | ✓ | — | datos del emisor que pide la hoja impresa de una factura (RG 1415; docs/ARCA.md → «Imprimir»): |
| 20261206000100 | `factura_e` | ✓ | — | Factura E (exportación de servicios) con WSFEXv1 de ARCA (docs/ARCA.md → «Factura E»): |
| 20261207000100 | `webhooks` | ✓ | ✓ | webhooks salientes hacia «Growthfy Watch» (un solo receptor para todas las agencias). Contrato: docs/WEBHOOKS.md. |
| 20261208000100 | `mcp_watch_reads` | ✓ | ✓ | lecturas del MCP para «Growthfy Watch» (docs/DATA-MODEL.md → «Lecturas para Growthfy Watch», docs/WEBHOOKS.md). |
| 20261209000100 | `mcp_limits` | ✓ | ✓ | límites del MCP más altos (docs/DATA-MODEL.md → «Límites de uso»). |
| 20261210000100 | `task_approved` | ✓ | ✓ | columna «Aprobada» en el tablero de tareas y webhook `task.approved` hacia «Growthfy Watch» (docs/WEBHOOKS.md → `task.approved`). |
| 20261211000100 | `mcp_get_task` | ✓ | ✓ | detalle completo de una tarea en el MCP (docs/DATA-MODEL.md → «Detalle de una tarea (get_task)»). |
| 20261212000100 | `task_ai` | ✓ | ✓ | «Que la haga la IA»: pedirle a Grok (Growthfy Watch) que trabaje una tarea desde la tarea misma, ver en qué está y cuánto tardó |
| 20261213000100 | `task_ai_brief` | ✓ | ✓ | «Que la haga la IA» sin trabas de más (sigue a 20261212000100_task_ai.sql). |
| 20261214000100 | `ai_agents` | ✓ | ✓ | agentes de IA como integrantes del equipo (docs/DATA-MODEL.md → «Agentes de IA»). Cada persona puede tener su propio Grok: |
| 20261215000100 | `ai_teammates` | ✓ | ✓ | Grok como un compañero más del tablero (docs/DATA-MODEL.md → «Grok como compañero»). Simplifica 20261212–20261214: en vez de |
| 20261216000100 | `realtime_tasks` | ✓ | ✓ | el panel de una tarea se actualiza solo (Supabase Realtime): comentarios nuevos (de una persona o de un agente de IA), cambios de |
| 20261217000100 | `ai_review` | ✓ | ✓ | cerrar el circuito con la IA (docs/DATA-MODEL.md → «Revisar lo que hizo la IA»). |
| 20261218000100 | `no_money` | ✓ | ✓ | acceso sin nada económico (docs/DATA-MODEL.md → «Permisos» y «Montos de los proyectos»). Para quien trabaja en contenido, |
| 20261218000200 | `own_rates` | ✓ | ✓ | las tarifas propias tampoco (docs/DATA-MODEL.md → «Acceso sin montos»). Equipo ya decía «los costos y tarifas por hora los ven |
| 20261218000300 | `fee_alert` | ✓ | ✓ | «Toca ajustar el fee» solo para quien ve los fees (docs/DATA-MODEL.md → «Acceso sin montos»). La alerta fee_adjust_due le llegaba |
| 20261218000400 | `reports_perm` | ✓ | ✓ | Reportes con permiso propio (docs/DATA-MODEL.md → «Acceso sin montos»). Hasta ahora Reportes (y los KPIs de marketing de los clientes: |
| 20261219000100 | `mcp_delete_tasks` | ✓ | ✓ | el MCP puede BORRAR tareas (issue #2; docs/DATA-MODEL.md → «Borrar tareas desde el MCP»). |
| 20261220000100 | `client_delete` | ✓ | ✓ | Archivar y eliminar clientes con reglas en la base (docs/DATA-MODEL.md → «Archivar y eliminar clientes»). |
| 20261221000100 | `fee_correction` | ✓ | ✓ | corregir el fee de un proyecto (docs/DATA-MODEL.md → «Corregir el fee»). |
| 20261222000100 | `project_owners` | ✓ | ✓ | dos responsables por proyecto (docs/DATA-MODEL.md → «Responsables del proyecto»). |
| 20261222000200 | `fee_inline` | ✓ | ✓ | el fee y la moneda se editan en Datos y se guardan con «Guardar» (docs/DATA-MODEL.md → «Corregir el fee»). |
| 20261223000200 | `deal_proposal_delete` | ✓ | ✓ | Eliminar oportunidades y propuestas con reglas en la base (docs/DATA-MODEL.md → «Eliminar oportunidades y propuestas»). |
| 20261223000300 | `project_edit` | ✓ | ✓ | editar proyectos sin montos (docs/DATA-MODEL.md → «Editar proyectos sin montos»). |
| 20261224000100 | `creative_studio_phase1` | ✓ | — | Estudio Creativo IA (Fase 1, docs/DATA-MODEL.md → «Estudio Creativo IA»): |
| 20261224000200 | `creative_studio_phase2` | ✓ | — | Estudio Creativo IA — Fase 2 (Estudio Visual, docs/DATA-MODEL.md): |
| 20261224000300 | `creative_studio_phase3` | ✓ | — | Estudio Creativo IA — Fase 3 (Clonador de Anuncios + Biblioteca por rubro, docs/DATA-MODEL.md): |
| 20261224000400 | `creative_studio_phase4` | ✓ | — | Estudio Creativo IA — Fase 4 (Publicación directa en redes y Meta Ads, docs/DATA-MODEL.md): |
| 20261224000500 | `creative_studio_images` | ✓ | — | Estudio Creativo IA — Generación real de imágenes (Gemini / OpenAI → Supabase Storage `creative-assets`). |
| 20261224000600 | `creative_studio_formats` | ✓ | — | Estudio Creativo IA — Formatos visuales ampliados (Post, Carrusel, Historias y Anuncios, docs/DATA-MODEL.md): |
| 20261224000700 | `creative_studio_polish` | ✓ | — | Estudio Creativo IA — Fase 6 (Pulido integral Producto, Velocidad, Usabilidad y UX): |
| 20261224000800 | `security_hardening` | ✓ | — | Endurecimiento de seguridad (auditoría P0/P1): |
| 20261224000900 | `invoice_draft` | ✓ | ✓ | Un guardado del editor incluye la cabecera, el detalle y los vínculos que |
| 20261224001000 | `meta_publish` | ✓ | ✓ | La reserva se confirma antes de hablar con Meta. Ningún bloqueo cruza la red. |
| 20261224001100 | `account_kpis` | ✓ | ✓ | Una conexión es una credencial. La cuenta externa es la unidad de medición. |
| 20261224001200 | `daily_profitability` | ✓ | ✓ | La rentabilidad se calcula con el costo y la cotización de cada registro. |
| 20261224001300 | `creative_images` | ✓ | ✓ | La posición en el arreglo solo es una coordenada de presentación. Cada |
| 20261224001400 | `task_review` | ✓ | ✓ | Incluso si vuelve a «review», una versión anterior no puede devolver la tarea. |

## Edge Functions (11, `apps/api/supabase/functions/`)

| Función | Archivos | Usa de `_shared/` | Mismo nombre que un archivo de `packages/` | En su README | Qué dice su encabezado |
|---|---|---|---|---|---|
| `arca` | `crypto.js`, `index.ts`, `wsfe.ts` | `arca.js` | — | ✓ | Edge Function arca: factura electrónica de ARCA (ex AFIP). Ver docs/ARCA.md y apps/api/supabase/functions/README.md. |
| `calendar-events` | `ics.js`, `index.ts` | — | — | ✓ | Edge Function calendar-events: eventos del calendario de la persona (Google Calendar, Outlook…) para cargar horas desde Horas → Semana. |
| `connections` | `crypto.js`, `index.ts` | `connections.js`, `ga4.js`, `google-ads.js`, `mcp-client.js`, `meta-ads.js`, `search-console.js` | — | ✓ | Edge Function connections: guarda cifrado el token de una conexión y la prueba. Ver docs/CONNECTORS.md y… |
| `connections-hook` | `crypto.js`, `index.ts` | `ga4.js`, `google-ads.js`, `meta-ads.js`, `search-console.js` | — | ✓ | Edge Function connections-hook: lo que las conexiones necesitan recibir sin la sesión de una persona. Ver… |
| `creative-studio` | `index.ts` | — | — | — | Edge Function creative-studio: motor de IA del Estudio Creativo (Fase 1). |
| `fx-sync` | `index.ts` | — | — | ✓ | Edge Function fx-sync: baja las cotizaciones del día de una API pública (dolarapi.com) y las guarda en cada agencia que tenga activados |
| `invite-member` | `index.ts` | `search-console.js` | — | ✓ | Edge Function invite-member: alta de una persona del equipo por invitación de email. |
| `mcp` | `README.md`, `crypto.js`, `index.ts` | `handler.js`, `mcp-client.js` | — | ✓ | Edge Function mcp: servidor MCP de Growthfy (Streamable HTTP sin estado). |
| `meta-publish` | `dispatch.js`, `index.ts` | `connections.js`, `meta-ads.js` | — | ✓ | Edge Function meta-publish: publicación directa en Instagram / Facebook y creación de campañas en Meta Ads (Fase 4). |
| `notify` | `index.ts`, `notify.js` | — | notify.js (otro archivo) | ✓ | Edge Function notify: manda los avisos de Growthfy por email (Resend) y WhatsApp (Cloud API de Meta, con plantillas aprobadas). |
| `webhook-dispatch` | `crypto.js`, `index.ts`, `webhook.js` | `connections.js` | — | ✓ | Edge Function webhook-dispatch: manda los eventos de Growthfy a «Growthfy Watch» (un solo receptor para todas las agencias). |

## Tests

- Node: **43** archivos transversales `tests/*.test.{mjs,ts}` y **23** junto a su pantalla `apps/app/features/<id>/*.test.mjs`, más `tests/smoke.mjs` (los corre `npm test`).
- Navegador: **6** recorridos `tests/*-browser.js` (`invoice-browser.js`, `login-browser.js`, `meta-publish-browser.js`, `profitability-browser.js`, `routes-browser.js`, `views-browser.js`).
- SQL: **73** archivos `apps/api/supabase/tests/*.test.sql` sobre Postgres embebido (`cd apps/api/supabase/tests/local && npm install && npm test`).
- De punta a punta con Postgres local: `creative-image-e2e.mjs`, `mcp-e2e.mjs`, `meta-publish-e2e.mjs`, `run.mjs`, `webhook-e2e.mjs`.

## Permisos (28, `packages/core/src/rbac.js` → `CATALOG`, igual a `public.rbac_permission`)

| Código | Qué permite |
|---|---|
| `crm:view` | Ver oportunidades comerciales y propuestas |
| `crm:manage` | Gestionar oportunidades, crear y enviar propuestas |
| `clientes:view` | Ver clientes, contactos y accesos |
| `clientes:manage` | Crear y editar clientes, contactos, accesos y onboarding |
| `clientes:portal` | Ver, copiar y compartir el link del portal del cliente (y crearlo si no hay) |
| `reportes:view` | Ver Reportes: KPIs de marketing de los clientes (inversión, leads, ROAS) |
| `proyectos:view` | Ver proyectos y retainers |
| `proyectos:edit` | Editar proyectos sin montos: nombre, responsables, fechas, estado y entregables del mes |
| `proyectos:manage` | Crear y editar proyectos, fees y ajustes |
| `proyectos:fees` | Ver fees, precios y ajustes de los proyectos |
| `tareas:view` | Ver todas las tareas |
| `tareas:manage` | Crear, asignar y editar cualquier tarea |
| `contenidos:view` | Ver el calendario de contenidos |
| `contenidos:manage` | Crear y editar contenidos y pedir aprobación al cliente |
| `horas:own` | Cargar y editar sus propias horas |
| `horas:view_all` | Ver las horas de todo el equipo |
| `horas:manage_all` | Editar y borrar horas de cualquier persona |
| `gastos:view` | Ver gastos |
| `gastos:manage` | Cargar, editar y borrar gastos |
| `facturacion:view` | Ver facturas y cobros |
| `facturacion:manage` | Emitir facturas, anularlas y registrar cobros |
| `finanzas:view` | Ver MRR, márgenes, costos por hora y rentabilidad |
| `capacidad:manage` | Planificar horas del equipo por semana |
| `equipo:view` | Ver el equipo y su capacidad |
| `equipo:manage` | Invitar personas, asignar roles, permisos, costos y tarifas |
| `ia:manage` | Sumar y configurar las IA del equipo (token, avisos y rol) |
| `conexiones:manage` | Conectar herramientas: servidores MCP, Google Ads, GA4, Meta y Search Console |
| `agencia:manage` | Configurar la agencia (datos fiscales, moneda, alertas, módulos) |

## Librerías externas (CDN)

| Paquete | Versión | Dónde | Con SRI |
|---|---|---|---|
| `@supabase/supabase-js` | 2.118.0 | `apps/admin/admin.html`, `apps/app/index.html`, `apps/portal/js/main.js` | no / sí |
| `alpinejs` | 3.17.5 | `packages/ui/src/alpine.js` | no |
| `basecoat-css` | 1.1.0 | `apps/admin/admin.html`, `apps/app/index.html`, `apps/app/privacidad.html`, `apps/portal/portal.html` | sí |

## Documentación de referencia

| Archivo | Título |
|---|---|
| `README.md` | Growthfy |
| `apps/api/supabase/README.md` | Supabase de Growthfy |
| `apps/api/supabase/functions/README.md` | Edge Functions de Growthfy |
| `docs/ARCA.md` | Factura electrónica de ARCA (ex AFIP) |
| `docs/ASSISTANT.md` | Asistente con IA y conectores para Growthfy |
| `docs/AUDITORIA.md` | Growthfy · Auditoría de producto y arquitectura |
| `docs/BACKOFFICE.md` | Backoffice del producto |
| `docs/BOTS.md` | Bots de la agencia en Growthfy · Arquitectura sobre el stack de Vercel |
| `docs/CONNECTORS.md` | Conectores de datos (Fase 3): investigación |
| `docs/DATA-MODEL.md` | Modelo de datos de Growthfy (Fase 1) |
| `docs/MODULES.md` | Cómo se escribe un módulo de Growthfy |
| `docs/REACT.md` | React y TanStack en Growthfy |
| `docs/RESEARCH.md` | Growthfy: research para un sistema operativo de agencia |
| `docs/STYLE-GUIDE.md` | Guía de estilo de Growthfy |
| `docs/WEBHOOKS.md` | Webhooks salientes → «Growthfy Watch» |

## Skills (18, `skills/`)

`analizar-antes-de-codear`, `arreglar-de-raiz`, `cerrar-el-ciclo`, `convenciones-de-codigo`, `cuidar-datos-sensibles`, `diagnosticar-reclamos`, `escribir-copy`, `hablar-claro`, `mostrar-datos`, `nueva-migracion`, `nueva-pantalla`, `probar-antes-de-entregar`, `ramas-y-releases`, `responder-desde-el-codigo`, `revisar-cambio-de-interfaz`, `sincronizar-docs`, `traspasar-a-otro-agente`, `ui-para-gente-que-no-lee`
