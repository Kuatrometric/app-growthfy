# Instrucciones para agentes

Este archivo es la única fuente de instrucciones del repo para Claude Code, Codex y cualquier otro agente. `CLAUDE.md` solo lo importa. Se edita acá y en ningún otro lado.

## La regla que va antes que todas: el código manda

La verdad sobre Growthfy está en el código. La documentación (`README.md`, `docs/*.md`, `apps/api/supabase/README.md`, `apps/api/supabase/functions/README.md`) es un resumen que se escribió en un momento y puede estar atrás. Por eso:

1. **Antes de afirmar algo del proyecto, se verifica en el código** y se cita `archivo:línea` o el comando que lo muestra. Lo que salió de un documento sin verificar se dice así. Ver `skills/responder-desde-el-codigo`.
2. **Para ubicarse, `docs/INVENTARIO.md`.** Lo genera `node tools/inventario.mjs` desde el código (pantallas, lógica pura, migraciones, Edge Functions, tests, permisos, librerías y huecos de documentación) y `npm test` falla si quedó viejo. Es un mapa: para afirmar, se abre el archivo que cita.
3. **Los números se cuentan con un comando**, nunca a ojo.
4. **Si un documento contradice al código, se avisa y se corrige el documento**, no el código. Ver `skills/sincronizar-docs`.
5. **Una regla de negocio vive en varios lugares** (la base, `packages/core/`, la demo). La que decide es la base, y la definición vigente de una función SQL es la de la última migración que la toca.

Orden de autoridad: migraciones y código → tests → `docs/INVENTARIO.md` (generado) → documentación escrita.

## Qué es Growthfy

Sistema operativo para agencias de marketing: clientes, proyectos mensuales y puntuales, tareas, horas, facturación (con ARCA), gastos, rentabilidad, portal del cliente, conectores de datos y un servidor MCP para asistentes de IA. Es multi-agencia: cada agencia es un tenant aislado por RLS en Supabase.

- **Navegador sin build:** HTML, Alpine y Basecoat por CDN (versiones en el inventario). `apps/app/index.html` (la app), `apps/portal/portal.html` (portal del cliente, sin login), `apps/admin/admin.html` (backoffice del equipo de Growthfy), `apps/app/privacidad.html`. El navegador pide cada archivo con su ruta del repo (`/apps/app/js/main.js`, `/packages/ui/src/tokens.css`); solo las páginas salen en la raíz (`/`, `/portal.html`, `/admin`, `/privacidad.html`; `ENTRY_PAGES` en `tools/site.mjs`).
- **React y TanStack:** `apps/web/` (TypeScript y Vite, se publica en `/web/`) es donde se construye lo nuevo en React, con TanStack Query y Router; `packages/react/` es su base agnóstica, que no sabe de Growthfy y se puede llevar a otro proyecto. Estructura, reglas y lo que falta: `docs/REACT.md`.
- **Pantallas:** `packages/core/src/screens.js` las declara (catálogo y menú, el mismo para Alpine y React; `apps/app/js/routes.js` les suma los contadores); cada una es una carpeta `apps/app/features/<id>/` con `<id>.js` (el componente), `<id>.html` (la vista), su `<id>.css` si tiene y sus tests `*.test.mjs`; el js y la vista se cargan al abrirla (`apps/app/js/views.js`). Cómo se escribe una: `docs/MODULES.md`.
- **API:** `packages/client/src/<id>/` tiene, por pantalla, `real.js` (Supabase), `demo.js` (base en memoria), `model.js` (lo que comparten pantalla y demo) e `index.js` (`api()`).
- **Lógica pura:** `packages/core/` (reglas de negocio y permisos, sin DOM ni red, probada con Node) y `packages/connectors/` (GA4, Google Ads, Meta Ads, Search Console, cliente MCP); `packages/mcp/` tiene la lógica del servidor MCP (el navegador no la usa). La app importa `core` y `connectors` por ruta relativa; las Edge Functions usan la copia **generada** `apps/api/supabase/functions/_shared/` (`node tools/sync-shared.mjs`; `npm test` falla si quedó vieja, y no se edita a mano).
- **Base:** `apps/api/supabase/migrations/` (Postgres, RLS, RPC), cada una con su `apps/api/supabase/rollback/*_drop.sql` y tests en `apps/api/supabase/tests/`. Permisos `módulo:acción` en la base y replicados en `packages/core/src/rbac.js`.
- **Edge Functions:** `apps/api/supabase/functions/` (Deno).
- **Demo:** `?demo` corre todo en memoria (`packages/client/src/demo/`), sin backend.
- **Servidor local y build:** `tools/server.mjs` y `tools/build.mjs`, solo Node; cabeceras y CSP en `tools/site.mjs`.

## Comandos

```bash
node tools/server.mjs                              # http://127.0.0.1:8410 (demo: /?demo)
npm run dev:web                              # apps/web (React) con Vite: http://127.0.0.1:5173/web/
npm run typecheck                            # TypeScript de apps/web y packages/react (npm test lo corre primero)
npm install                                  # una vez: dependency-cruiser (solo desarrollo)
npm test                                     # tests de Node, de componentes de apps/web (Vitest) y smoke del servidor (incluye inventario, skills y arquitectura)
npm run test:web                             # solo los tests de componentes de apps/web
npm run lint:arch                            # solo las reglas de arquitectura (.dependency-cruiser.cjs)
node tools/inventario.mjs                  # regenera docs/INVENTARIO.md
cd apps/api/supabase/tests/local && npm install && npm test   # migraciones, rollbacks y tests SQL en Postgres embebido
node tests/browser-check.mjs '#/clientes' --shot <archivo>.png   # demo en Chrome headless (WIDTH=390 para móvil; PAGE='/web/?demo' para React, después de npm run build:web)
node tools/build.mjs --write-vercel                # si cambió un script en línea (CSP por hash)
```

## Reglas del repo

- **Idioma:** identificadores de código en inglés; comentarios, documentación, skills, textos de la interfaz y la descripción de los commits en español rioplatense con voseo. `README.md` está en inglés. JavaScript en todo el repo salvo `apps/web` y `packages/react`, que son TypeScript estricto (`docs/REACT.md`). Rutas, códigos de permiso, tablas, RPC y eventos de webhooks son contratos: no se renombran sin migración.
- **Interfaz:** manda `docs/STYLE-GUIDE.md` (glosario, formatos, componentes y vara visual V1…V28, vigilada por `tests/style.test.mjs` y `tests/visual.test.mjs`). Si una skill choca con la guía, gana la guía.
- **Base:** cada cambio es migración + rollback + test SQL + su fila en `apps/api/supabase/README.md`, con la versión después de la última. Ver `skills/nueva-migracion`.
- **Demo y base, misma interfaz:** `demoApi` devuelve y falla igual que `realApi`.
- **Secretos:** en el navegador solo claves públicas. Ver `skills/cuidar-datos-sensibles`.
- **Arquitectura:** `.dependency-cruiser.cjs` hace cumplir los límites, y `npm test` falla si se rompen (`tests/architecture.test.mjs`; también `npm run lint:arch`). `packages/core` no importa de nada fuera de sí mismo. Ningún paquete importa de `apps/`. Una app no importa de otra. Una pantalla de `apps/app/features/<id>/` no importa de otra (los tests sí pueden). Las Edge Functions solo importan `_shared/`, nunca `packages/`. `packages/react` solo importa de sí mismo y de npm, y en `apps/web` las dependencias bajan (`lib`/`components` → `features` → `app`), una feature no importa de otra y no se carga código que dependa de Alpine. Si una regla falla, lo compartido sube a un paquete: no se agrega una excepción.
- **Git:** rama por tarea desde `origin/main`, PR a `main` con squash, Conventional Commits con la descripción en español. No se mergea sin pedido explícito. Ver `skills/ramas-y-releases`.

## Antes de dar algo por terminado

1. `npm test` en verde (y los tests SQL si tocaste la base).
2. `node tools/inventario.mjs` si sumaste o cambiaste pantallas, migraciones, funciones, tests, permisos, librerías o skills.
3. Documentación al día con lo que cambió (`skills/sincronizar-docs`).
4. El reporte de entrega de `skills/cerrar-el-ciclo`, con lo que falta dicho.

## Skills

Viven en `skills/<nombre>/SKILL.md`, una sola copia. `.claude/skills` y `.agents/skills` son symlinks a `skills/`. Las marcadas «adaptada» o «de unllamas» vienen de [unllamas/skills](https://github.com/unllamas/skills) (MIT, `skills/LICENSE-unllamas`); las adaptadas se reescribieron para este repo. La marcada «ideas de bulletproof-react» toma conceptos de [alan2207/bulletproof-react](https://github.com/alan2207/bulletproof-react) (MIT), con texto propio.

| Skill | Origen | Cuándo |
|---|---|---|
| `responder-desde-el-codigo` | propia | Cualquier pregunta o análisis sobre el proyecto |
| `sincronizar-docs` | propia | La documentación quedó atrás del código |
| `nueva-migracion` | propia | Cualquier cambio en la base |
| `nueva-pantalla` | ideas de bulletproof-react | Se suma una pantalla o un módulo |
| `convenciones-de-codigo` | adaptada | Empieza un cambio de código |
| `ramas-y-releases` | adaptada | Ramas, commits, PRs y merges |
| `ui-para-gente-que-no-lee` | adaptada | Se diseña o revisa una pantalla |
| `escribir-copy` | adaptada | Textos de la interfaz, errores, avisos |
| `revisar-cambio-de-interfaz` | adaptada | Revisión de un diff de interfaz |
| `mostrar-datos` | de unllamas, con ajustes | Tablas, cifras, gráficos |
| `probar-antes-de-entregar` | de unllamas, con ajustes | Antes de entregar una pantalla |
| `analizar-antes-de-codear` | de unllamas, con ajustes | Pedido abierto o «analicemos» |
| `arreglar-de-raiz` | de unllamas, con ajustes | Un defecto que aparece en un lugar |
| `cerrar-el-ciclo` | de unllamas, con ajustes | Antes de decir «listo» |
| `cuidar-datos-sensibles` | de unllamas, con ajustes | Commits, docs y credenciales |
| `diagnosticar-reclamos` | de unllamas, con ajustes | Llega un reclamo de una agencia |
| `hablar-claro` | de unllamas | Cada respuesta a la persona |
| `traspasar-a-otro-agente` | de unllamas, con ajustes | Delegar o cerrar una sesión larga |

### Escribir una skill

- **Una sola cosa por skill**, en español, con la carpeta en `kebab-case` igual al `name` del frontmatter.
- **Esqueleto:** `# Título`, una línea «Esta skill hace UNA cosa: …», y después `## Postura`, `## Reglas duras` y, al final, `## Errores típicos del agente` (tabla `Lo que hace | Qué hacer`). Flujo, Formato y otras secciones van entre Reglas duras y Errores típicos.
- **Description:** dos oraciones, 300 caracteres como máximo. La primera dice qué hace; la segunda empieza con «Usar cuando…». Sin nombres de otras skills.
- Si se suma, renombra o borra una skill, cambia la tabla de arriba en el mismo commit. `tests/skills.test.mjs` revisa todo esto.
