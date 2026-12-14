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

Versiones exactas en `apps/web/package.json` (y en `docs/INVENTARIO.md`): React 19, TanStack Query 5, TanStack Router 1 y Vite 8. No se usan rangos `^`: una versión nueva entra con un PR.

- **TanStack Query** guarda en caché lo que viene del backend. Se encarga de cargar, reintentar, invalidar y de que dos pantallas pidan lo mismo una sola vez.
- **TanStack Router** maneja las rutas. Usa historial por hash (`#/permisos`), igual que la app de Alpine, así anda en cualquier hosting estático sin reescrituras. Cada ruta puede precargar sus datos con `loader` antes de pintarse.
- **JavaScript, no TypeScript**, como el resto del repo. `packages/react` no usa JSX (`createElement`), así que corre en Node y se prueba con `node --test` sin compilar. `apps/web` sí usa `.jsx`.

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
  vite.config.js        base /web/
  src/
    main.jsx            estilos de packages/ui, tema y montaje
    app/                composición: proveedores (index.jsx), árbol de rutas (router.js), routes/ y app.css
    features/<id>/      una carpeta por dominio
      api/              una llamada por archivo: clave, función y queryOptions
      components/       los componentes de la feature
      index.js          lo único que se importa desde afuera
    components/         piezas de interfaz que usan varias features
    lib/                instancias compartidas (query-client.js)
```

Las dependencias van en una sola dirección, `lib/` y `components/` → `features/` → `app/`, y `.dependency-cruiser.cjs` lo hace cumplir:

- `web-capas`: `features/`, `components/` y `lib/` nunca importan de `app/`.
- `web-features-separadas`: una feature no importa de otra. Lo compartido va a `components/`, `lib/` o un paquete.
- `web-features-por-index`: desde afuera, una feature se usa por su `index.js`.
- `web-sin-alpine`: `apps/web` no importa `packages/client` ni el núcleo de `packages/ui` (`core.js`, `alpine.js`, etc.), porque dependen de `window.Alpine` y `window.supabase`. Los CSS y `theme.js` sí se pueden usar.

## Sumar una feature

1. `src/features/<id>/api/get-<algo>.js`: las claves con `createQueryKeys('<id>')`, la función que trae los datos, su `queryOptions()` y el hook (`useSuspenseQuery`). Ejemplo: `features/permissions/api/get-permissions.js`.
2. Las escrituras van en un archivo por acción (`api/update-<algo>.js`) con `useMutation`, y al terminar invalidan su clave (`queryClient.invalidateQueries({ queryKey: keys.lists() })`).
3. `src/features/<id>/components/`: los componentes leen los datos con el hook, no con `fetch`.
4. `src/features/<id>/index.js`: lo que se ofrece al resto de la app.
5. `src/app/routes/<id>.jsx`: la ruta con `loader: ({ context }) => context.queryClient.ensureQueryData(...)`, sumada al árbol de `src/app/router.js` y, si va en el menú, al `nav` de `routes/root.jsx`.
6. Lo que se calcula va en una función pura, en `packages/core/` si es regla de negocio, y se prueba con `node --test`.
7. `npm run lint:arch`, `npm test` y `node tools/inventario.mjs`.

Textos y aspecto siguen `docs/STYLE-GUIDE.md`: se usan las clases de `packages/ui` (`page-head`, `card`, `btn`, `empty-state`, `stack-*`, `row`).

## Comandos

```bash
npm run dev:web                 # Vite en http://127.0.0.1:5173/web/ con recarga en caliente
npm run build:web               # solo apps/web, en apps/web/dist/
node tools/build.mjs --demo     # el sitio completo: arma apps/web en dist/web/
```

`tools/server.mjs` no sirve `/web/`: en desarrollo se usa Vite. En producción, Vercel, Cloudflare Pages o Netlify sirven `dist/web/` con la misma CSP que el resto, y como Vite no deja scripts en línea no hace falta tocarla.

## Lo que falta (a propósito)

- **Datos de Growthfy.** `packages/client` todavía lee la sesión del store de Alpine (`app()` en `packages/ui/src/core.js`) y el cliente de Supabase de `window.supabase`. Para que `apps/web` use la misma API real y demo, esa dependencia tiene que pasar a inyectarse. Hasta entonces la única feature (`permissions`) lee el catálogo de `@growthfy/core`.
- **Sesión y permisos reales.** `apps/web/src/app/index.jsx` pasa `has = () => false` hasta que haya login.
- **Menú y shell compartidos** con la app de Alpine, y **migrar pantallas**: de a una, cuando haga falta.
- **Tests de componentes** con DOM (Vitest y Testing Library): por ahora se prueba la lógica pura y se revisa en el navegador.
