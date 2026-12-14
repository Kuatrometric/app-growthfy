# React y TanStack en Growthfy

Growthfy tiene dos formas de hacer interfaz y conviven:

- **Alpine sin build** (`apps/app`, `apps/portal`, `apps/admin`): las 21 pantallas de hoy. Se escriben como dice `docs/MODULES.md`.
- **React con TanStack** (`apps/web`): lo nuevo se construye acá. Lo arma Vite y se publica en `/web/`.

La base tiene dos partes, y la separación entre ellas es lo que permite llevarla a otros proyectos:

| Dónde | Qué es | Sabe de Growthfy |
|---|---|---|
| `packages/react/` | Base de React y TanStack: QueryClient, claves de caché, router, permisos, corte de errores y el proveedor que los junta | **No**. Solo importa de sí mismo y de npm (regla `react-agnostico`) |
| `apps/web/` | La app de Growthfy: rutas, features, estilos de `packages/ui` | Sí |

Para empezar otro proyecto se copia `packages/react/` tal cual y se arma una app con la estructura de `apps/web/`.

## Librerías

Versiones exactas en `apps/web/package.json` y el `package.json` de la raíz (y en `docs/INVENTARIO.md`): React 19, TanStack Query 5, TanStack Router 1, Vite 8 y TypeScript 6. No se usan rangos `^`: una versión nueva entra con un PR.

- **TanStack Query** guarda en caché lo que viene del backend. Se encarga de cargar, reintentar, invalidar y de que dos pantallas pidan lo mismo una sola vez.
- **TanStack Router** maneja las rutas. Usa historial por hash (`#/permisos`), igual que la app de Alpine, así anda en cualquier hosting estático sin reescrituras. Cada ruta puede precargar sus datos con `loader` antes de pintarse.
- **TypeScript estricto** en `apps/web` (`.ts` y `.tsx`) y `packages/react` (`.ts`). El resto del repo sigue en JS. Hay un solo `tsconfig.json` en la raíz y `npm test` empieza por `tsc` (`npm run typecheck` lo corre solo). TypeScript 6 y no 7, porque el 7 no trae la API de JavaScript que usa dependency-cruiser para leer `.ts`.
- **Sin compilar para probar:** Node 22.18 o más nuevo borra los tipos al importar un `.ts` (type stripping), así que los tests `tests/*.test.ts` corren con `node --test`. Por eso el `tsconfig` exige `erasableSyntaxOnly` (nada de `enum`, `namespace` ni propiedades en el constructor) y los imports llevan la extensión (`./query.ts`). `packages/react` no usa JSX (`createElement`): un `.tsx` no corre en Node sin compilar.
- **Lo de `packages/core` (JS) se importa tal cual.** TypeScript infiere sus tipos (`allowJs`) y no lo chequea (`checkJs: false`).

## `packages/react`: qué ofrece

| Export | Para qué |
|---|---|
| `createQueryClient(opts?)` | QueryClient con valores por defecto: 30 s de frescura y hasta dos reintentos, solo en errores pasajeros (no en 4xx ni con `retryable: false`). Lo que pasa el proyecto pisa campo por campo |
| `createQueryKeys(scope)` | Claves jerárquicas (`all`, `lists()`, `list(params)`, `details()`, `detail(id)`) para invalidar de lo general a lo particular |
| `createAppRouter({ routeTree, queryClient, history })` | Router con el QueryClient en el contexto de las rutas. `history` puede ser `'hash'` (por defecto), `'browser'`, `'memory'` o un historial armado |
| `AppProvider({ queryClient, has, errorFallback, onError })` | Junta QueryClient, permisos y corte de errores. Va alrededor del `RouterProvider` |
| `Can`, `usePermission`, `allows` | Muestran u ocultan según `has(code)`, que inyecta el proyecto. Un permiso puede ser un código, una lista (alcanza con uno) o `null`. **Solo es interfaz: el que decide es el backend** |
| `ErrorBoundary` | Corta un error de render y ofrece reintentar, incluidas las consultas que fallaron |

## `apps/web`: estructura

Tomada de [bulletproof-react](https://github.com/alan2207/bulletproof-react) (MIT), como la skill `nueva-pantalla`:

```
apps/web/
  index.html            página de entrada (Vite la reescribe en el build)
  vite.config.ts        base /web/, chunks (vendor, supabase, demo) y /config.js en desarrollo
  src/
    main.tsx            estilos de packages/ui, tema y montaje
    app/                composición: proveedores (index.tsx), árbol de rutas y tipos del router (router.ts), routes/ y app.css
    features/<id>/      una carpeta por dominio
      api/              una llamada por archivo: clave, función y queryOptions
      components/       los componentes de la feature
      index.ts          lo único que se importa desde afuera
    components/         piezas de interfaz que usan varias features
    lib/                instancias compartidas: query-client.ts, env.ts (config y ?demo), supabase.ts y client.ts (conecta packages/client)
```

Las dependencias van en una sola dirección, `lib/` y `components/` → `features/` → `app/`, y `.dependency-cruiser.cjs` lo hace cumplir:

- `web-capas`: `features/`, `components/` y `lib/` nunca importan de `app/`.
- `web-features-separadas`: una feature no importa de otra. Lo compartido va a `components/`, `lib/` o un paquete.
- `web-features-por-index`: desde afuera, una feature se usa por su `index.ts`.
- `web-sin-alpine`: `apps/web` no importa el núcleo de `packages/ui` (`core.js`, `alpine.js`, etc.), porque depende de `window.Alpine`. `packages/client`, los CSS y `theme.js` sí se pueden usar.
- `client-sin-ui`: `packages/client` no importa `packages/ui` ni lee `window`, `location` o `Alpine`. Lo que necesita del entorno (cliente de Supabase, `demo`, config, sesión, aviso de cambios) se lo inyecta cada app con `configureClient` de `packages/client/src/runtime.js`: las de Alpine desde `packages/ui/src/core.js`, `apps/web` desde su arranque.

## Sesión, demo y datos de Growthfy

- **Configuración:** la misma `/config.js` que las apps de Alpine (`configJs` en `tools/site.mjs`), cargada antes del bundle. Un build sirve para cualquier backend. En desarrollo la sirve un plugin de `vite.config.ts` con las variables de entorno o el `.env` de la raíz.
- **Demo:** `/web/?demo` corre todo en la base en memoria de `packages/client/src/demo/`, como `/?demo`. Sin backend configurado y sin `?demo`, la pantalla de entrada ofrece la demo.
- **`lib/client.ts`** llama a `configureClient` (base, `demo`, config, sesión y aviso de cambios). Se importa en `app/index.tsx` antes que nada. Después de una escritura (`emitChange`) se invalida toda la caché de TanStack Query.
- **`features/session`**: la consulta `['session']` lee la sesión guardada de Supabase y `current_context` (o la persona de la demo) con `packages/client/src/session`, y arma con `sessionView` (`session/model.js`) lo mismo que leen los dominios con `app()`: `me`, `tenant`, `settings`, `has`, `hasAny`, `memberTable`, `today` y `hoursOn`. `SessionGate` muestra el login hasta que hay sesión y pasa `has` a `<Can>` y `usePermission`. `UserMenu` muestra quién está adentro y permite salir.
- Para usar un dominio: `import { api } from '@growthfy/client/<id>/index.js'` dentro de `features/<id>/api/`. La función de la consulta llama a `api().<método>(tid())`.

## El shell

`app/layout/` arma el marco con las mismas clases que la app de Alpine (`sidebar`, `app-main`, `topbar`, `crumbs`, `page`, `app-tabbar`):

- **Menú:** `nav.ts` toma el catálogo de `packages/core/src/screens.js` y lo filtra con `navGroups`, la misma regla que el shell de Alpine (permisos, módulos encendidos en la agencia y pantallas de la demo). Una pantalla que está en `MIGRATED` abre su ruta de React; las demás llevan a la app de Alpine (`/#/<path>`, con `?demo` si corresponde). `WEB_ONLY` suma las pantallas que solo existen acá (Permisos).
- **Teléfono:** la barra inferior muestra los cuatro accesos de `tabItems` y «Más», que abre el menú. Elegir algo, tocar afuera o Escape lo cierran.
- **Pie del menú:** la persona, su rol y «Cerrar sesión» (en la demo, «Salir de la demo»).
- **Íconos:** `components/icon.tsx` usa el sprite de `packages/ui/src/icons.svg`, que Vite publica como archivo.
- En desarrollo (`npm run dev:web`) los links a Alpine no abren, porque Vite no sirve la app de Alpine. Para probarlos hay que usar el build (`node tools/build.mjs --demo`).

## Sumar una feature

1. `src/features/<id>/api/get-<algo>.ts`: el tipo de lo que devuelve, las claves con `createQueryKeys('<id>')`, la función que trae los datos, su `queryOptions()` y el hook (`useSuspenseQuery`). Ejemplo: `features/permissions/api/get-permissions.ts`.
2. Las escrituras van en un archivo por acción (`api/update-<algo>.ts`) con `useMutation`, y al terminar invalidan su clave (`queryClient.invalidateQueries({ queryKey: keys.lists() })`).
3. `src/features/<id>/components/`: los componentes leen los datos con el hook, no con `fetch`.
4. `src/features/<id>/index.ts`: lo que se ofrece al resto de la app.
5. `src/app/routes/<id>.tsx`: la ruta con `loader: ({ context }) => context.queryClient.ensureQueryData(...)`, sumada al árbol de `src/app/router.ts`. Si reemplaza una pantalla de Alpine, su id va en `MIGRATED` (`app/layout/nav.ts`) con la misma ruta (`/gastos`); si es nueva, en `WEB_ONLY`. Como el router está registrado (`Register` en `router.ts`), un `<Link to>` a una ruta que no existe no compila.
6. Lo que se calcula va en una función pura, en `packages/core/` si es regla de negocio, y se prueba con `node --test`.
7. `npm run typecheck`, `npm run lint:arch`, `npm test` y `node tools/inventario.mjs`.

Textos y aspecto siguen `docs/STYLE-GUIDE.md`: se usan las clases de `packages/ui` (`page-head`, `card`, `btn`, `empty-state`, `stack-*`, `row`).

## Comandos

```bash
npm run dev:web                 # Vite en http://127.0.0.1:5173/web/ con recarga en caliente
npm run build:web               # solo apps/web, en apps/web/dist/
npm run typecheck               # tsc sobre apps/web, packages/react y tests/*.test.ts
node tools/build.mjs --demo     # el sitio completo: arma apps/web en dist/web/
```

`tools/server.mjs` no sirve `/web/`: en desarrollo se usa Vite. En producción, Vercel, Cloudflare Pages o Netlify sirven `dist/web/` con la misma CSP que el resto, y como Vite no deja scripts en línea no hace falta tocarla.

## Estado de la migración (épica #38, pausada el 14/12/2026)

Cada fase es un PR apilado sobre el anterior: #37 → #39 → #40 → #41 → fase 5.

| Fase | PR | Estado |
|---|---|---|
| 0 y 1. Base de React y TanStack, TypeScript | #37 | Hecha |
| 2. `packages/client` sin Alpine (`configureClient`) | #39 | Hecha |
| 3. Sesión, login y `?demo` en `apps/web` | #40 | Hecha |
| 4. Shell (menú, barra superior, barra del teléfono) con el catálogo `packages/core/src/screens.js` | #41 | Hecha |
| 5. Piloto: Gastos en React | rama `t3/web-gastos`, PR en borrador | A medias |
| 6. Migrar el resto de las pantallas, de a una | | Sin empezar |
| 7. Portal y backoffice | | Sin empezar |
| 8. Cierre: borrar Alpine y sacar `unsafe-eval` de la CSP | | Sin empezar |

**Lo que tiene la fase 5:**

- Formateadores en `packages/core/src/format.js` (`createFormat`), que usan los helpers de Alpine y `lib/format.ts`.
- La lógica de Gastos en `packages/client/src/expenses/model.js` (totales, filtros, meses, borrador, bloqueo por factura), usada por las dos pantallas.
- `billing.css` pasó a `packages/ui`.
- `isDenied` y `CURRENCIES` están en `packages/core`.
- La sesión llega a las features con `lib/session-context.ts`.
- Componentes `Dialog`, `ConfirmDialog` y `Money`.
- `features/expenses`: lista por mes, totales, búsqueda y filtros, y panel para cargar, editar y eliminar, con validación y la confirmación antes de descartar cambios.
- La ruta `/gastos` está en `MIGRATED`.
- `npm test` está en verde.

**Lo que le falta para cerrar la fase 5:**

1. En el teléfono la página queda sin margen lateral. Hay que revisar `.page` dentro de `.app-main` en apps/web, contra la vista de Alpine a 390 px.
2. Probar a mano el panel en la demo: cargar, editar, eliminar, un gasto bloqueado por factura, una persona sin `gastos:manage` y otra moneda con su tipo de cambio.
3. Vitest y Testing Library, con tests de componentes del panel (validación, descartar cambios) y de la lista (filtros, mes vacío). Todavía no se instalaron.
4. Avisos (toasts): hoy el resultado se muestra como un `alert` arriba de la lista. Y los atajos de teclado (`/`, `c`, `[`, `]`, Ctrl+Enter).
5. Documentar en este archivo los componentes compartidos (`Dialog`, `ConfirmDialog`, `Money`) y el patrón de una pantalla migrada.

**Cómo seguir:**

1. Mergear en orden #37, #39, #40 y #41. Antes de cada uno, cambiarle la base a la rama de destino.
2. Desde `t3/web-gastos`, cerrar los puntos de arriba, pasar el PR de borrador a listo y mergearlo.
3. Para cada pantalla de la fase 6, seguir el mismo camino:
   - Llevar la lógica que comparte con Alpine a `packages/client/src/<id>/model.js` o a `packages/core`, y hacer que Alpine la use.
   - Armar `features/<id>/` (api, components, index).
   - Sumar la ruta en `app/routes/`.
   - Anotar el id en `MIGRATED`.
   - Comparar las dos versiones en el navegador a 1280 y 390 px.

## Lo que falta (a propósito)

- **Lo que el login de Alpine tiene y este no:** crear una agencia, recuperar la contraseña, aceptar una invitación y elegir persona en la demo. Mientras tanto se hacen en la app principal (`/`).
- **Migrar pantallas**: de a una, cuando haga falta. **El shell no tiene todavía** la paleta ⌘K, los contadores del menú, las notificaciones, el cronómetro ni el selector de tema.
- **Tests de componentes** con DOM (Vitest y Testing Library): por ahora se prueba la lógica pura y se revisa en el navegador.
