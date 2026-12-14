# apps/

Lo que se despliega: cada carpeta tiene una URL o un servicio propio.

| App | Quién entra | Página |
|---|---|---|
| `app/` | El equipo de cada agencia (usuario y contraseña) | `/` (`index.html`) y `/privacidad.html`; pantallas en `features/<id>/` (js, vista, css y tests juntos) |
| `portal/` | El cliente de la agencia, sin login, por link privado `#t=<token>` | `/portal.html` |
| `admin/` | El equipo de Growthfy (solo `app_developer`) | `/admin` (`admin.html`) |
| `web/` | Lo nuevo en React con TanStack Query y Router, en TypeScript (con build de Vite; `docs/REACT.md`) | `/web/` |
| `api/` | Supabase: migraciones, rollbacks, tests SQL y Edge Functions | no se publica en el navegador |

`web/` es la única con build: Vite la arma en `dist/web/` y su código vive en `web/src/` (`app/`, `features/`, `components/`, `lib/`). Las demás no tienen build.

Cada app de Alpine tiene `js/`, `ui/` (y la app también `views/` y `assets/`). El navegador las pide con la misma ruta que tienen en el repo (`/apps/app/js/main.js`), así los imports relativos resuelven igual en disco, en `tools/server.mjs` y en `dist/`. Solo las páginas de entrada salen en la raíz (`ENTRY_PAGES` en `tools/site.mjs`).

Regla: `apps/` = se despliega, `packages/` = se importa. El portal no importa de `apps/app` ni de `apps/admin`, ni el admin de `apps/app` ni de `apps/portal` (lo comprueba `tests/dist-imports.test.mjs`): lo común vive en `packages/`.
