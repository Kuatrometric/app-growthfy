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
| `useShortcuts(onKey, enabled)`, `shortcutBlocked(e)`, `isSubmitShortcut(e)` | Atajos de teclado de una pantalla. `shortcutBlocked` frena una tecla con modificador, con un diálogo abierto o mientras se escribe en un campo; `isSubmitShortcut` es Cmd/Ctrl+Enter |
| `useStoredState(key, fallback, parse, format)`, `readStored`, `writeStored` | Estado que sobrevive a recargar, en `localStorage`. `parse` descarta lo guardado que ya no sirve; sin almacenamiento (modo privado) vale solo para esa visita |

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
- **`features/session`**: la consulta `['session']` lee la sesión guardada de Supabase y `current_context` (o la persona de la demo) con `packages/client/src/session`, y arma con `sessionView` (`session/model.js`) lo mismo que leen los dominios con `app()`: `me`, `tenant`, `settings`, `has`, `hasAny`, `memberTable`, `today` y `hoursOn`. `SessionGate` muestra el login hasta que hay sesión, pasa `has` a `<Can>` y `usePermission` y deja la sesión en `lib/session-context.ts`, de donde la lee cualquier feature con `useCurrentSession()`.
- **Persona de la demo:** `?demo=m3` entra como esa persona (`DEMO_PERSONAS` en `packages/client/src/demo/db.js`). Las dos apps la pasan al saltar de una a otra, así no se pierde la elegida.
- Para usar un dominio: `import { api } from '@growthfy/client/<id>/index.js'` dentro de `features/<id>/api/`. La función de la consulta llama a `api().<método>(tid())`.

## El shell

`app/layout/` arma el marco con las mismas clases que la app de Alpine (`sidebar`, `app-main`, `topbar`, `crumbs`, `page`, `app-tabbar`):

- **Menú:** `nav.ts` toma el catálogo de `packages/core/src/screens.js` y lo filtra con `navGroups`, la misma regla que el shell de Alpine (permisos, módulos encendidos en la agencia y pantallas de la demo). Una pantalla con la bandera `web` en el catálogo abre su ruta de React (`MIGRATED` se arma con esas); las demás llevan a la app de Alpine (`/#/<path>`, con `?demo=<persona>` si corresponde). `WEB_ONLY` suma las pantallas que solo existen acá (Permisos).
- **Teléfono:** la barra inferior muestra los cuatro accesos de `tabItems` y «Más», que abre el menú. Elegir algo, tocar afuera o Escape lo cierran.
- **Menú de la persona** (`app/layout/user-menu.tsx`, pie del menú lateral): el tema (claro, oscuro o sistema, `lib/theme.ts`, la misma clave `theme` de localStorage que Alpine, el portal y el backoffice), «Demo: ver como» (cambia la persona, la deja en `?demo=<id>` y vuelve a leer todo), «Notificaciones» (el panel de avisos por email y WhatsApp de la persona, `features/notifications`), «Reportar un error», la consola de desarrollo si la cuenta lo es y «Cerrar sesión» (en la demo, «Salir de la demo»).
- **Campana de alertas** (`features/alerts`, en la barra superior): la misma de Alpine (agrupada por cliente, número rojo solo con lo crítico sin leer, leída, posponer, silenciar y «Mis alertas»). Los datos viven en `lib/alerts.ts` porque los usa también Inicio; las reglas compartidas, en `packages/client/src/alerts/model.js`. Una alerta de una pantalla de React abre su ruta con la entidad en el parámetro; una de Alpine lleva a `#/<pantalla>?open=<id>`, que el shell de Alpine abre con el método del módulo (`openParam` en `packages/core/src/deeplink.js`).
- **Inicio** (`features/home`, `#/inicio`; `#/` lleva ahí): KPIs, gráficos, mi semana, primeros pasos, datos de ejemplo, tareas, alertas, cobranzas y proyectos mensuales. La lógica compartida con Alpine vive en `packages/client/src/home/model.js` y los estilos en `packages/ui/src/home.css`. Los gráficos son los de `packages/ui/src/charts.js` envueltos en `components/chart.tsx` (charts.js no depende de Alpine; la regla de arquitectura solo prohíbe `core.js`, `alpine.js` y `scroll-fade.js`). Para hacer algo en una pantalla que sigue en Alpine, `screenLink(id, persona, { open, act, args })` arma `#/<pantalla>?open=<id>` o `#/<pantalla>?do=<acción>` (solo las de `ACTIONS` en `packages/core/src/deeplink.js`, p. ej. `#/horas?do=startTimer`); Equipo en React abre «Invitar» con `?invite=1`.
- **Reportes** (`features/reports`, `#/reportes`; `?tab=<pestaña>` y `?client=<id>` para KPIs): las cinco pestañas (Ingresos y MRR, Clientes, Equipo, Comercial, KPIs de performance) con sus CSV y la carga de KPIs. Las reglas puras viven en `packages/client/src/reports/model.js`, los gráficos propios (`stackColumns`, `hatchMonths`) en `packages/ui/src/charts.js` y los estilos en `packages/ui/src/reports.css`. La ficha del cliente abre los KPIs con `?tab=kpis&client=<id>`.
- **Clientes** (`features/clients`, `#/clientes`; `?open=<id>` abre la ficha, con `?tab=<pestaña>` si viene, y `?do=openCreate` un cliente nuevo): la lista con fee y saldo, y la ficha con sus diez pestañas (resumen con el portal, datos, estrategia, contactos, accesos, onboarding, historial, proyectos, rentabilidad y facturación). Las pestañas quedan montadas (`hidden`) para no perder un formulario a medio llenar. Las reglas puras viven en `packages/client/src/clients/model.js` y los estilos en `packages/ui/src/clients.css`. Proyectos y Facturación siguen en Alpine: la ficha llega con `screenLink(id, persona, { open })` o `{ act: 'openCreate', args: { client_id } }`. La pestaña Estrategia abre el editor con `#/estrategia?client=<id>&from=clients`.
- **Estrategia** (`features/strategy`, `#/estrategia`; `?client=<id>` abre el editor de ese cliente y queda en la dirección mientras está abierto, `?from=clients` hace que «volver» lleve a la ficha en la pestaña Estrategia, `?status=none` arranca la lista filtrada): la lista con KPIs que filtran, y el editor con sus 17 secciones, índice con la completitud, cambios de estado (con el chequeo del link del portal), historial con restaurar, «Investigar marca con IA», el catálogo de productos, públicos y activos creativos, y el PDF (`gf-printing-web-strat`). Con cambios sin guardar, la ruta pregunta antes de irse (`useBlocker`). Lo puro vive en `packages/client/src/strategy/model.js` (también lo usa la pantalla de Alpine) y los estilos en `packages/ui/src/strategy.css`. Contenidos (Alpine) la abre con `go('strategy', { client })`.
- **Registro de errores:** `packages/ui/src/devlog.js`, el mismo de Alpine. Junta los errores de JavaScript y los avisos de error (`lib/toast.ts`), los adjunta a «Reportar un error» y, con sesión, los manda a la consola de desarrollo.
- **Íconos:** `components/icon.tsx` usa el sprite de `packages/ui/src/icons.svg`, que Vite publica como archivo.
- **Avisos:** `toast(categoría, título, detalle)` de `lib/toast.ts`, desde cualquier lado (un `onSuccess`, un atajo). Los pinta `components/toaster.tsx` con el markup de Basecoat y las mismas duraciones que Alpine: 10 s un error, 5 s el resto, en pausa con el mouse encima.
- **Del lado de Alpine:** una pantalla con `web: true` en `packages/core/src/screens.js` lleva a `/web/#/<path>` desde el menú, la barra del teléfono, ⌘K y `go()`, y si se abre por URL (`/#/gastos`), `openPage` redirige (`apps/app/js/shell.js`).

## Componentes compartidos (`src/components/`)

| Componente | Para qué |
|---|---|
| `ModulePage({ id, className })` | El marco de una pantalla migrada: `<div data-module="<id>">` con la `section.page` adentro. `data-module` no puede ir en la página: `shell.css` lo vuelve `display: contents` y la página perdería su padding |
| `PageHeader({ title, description })` | La cabecera (`page-head`) con las acciones como hijos |
| `Dialog({ open, onRequestClose, className, labelledBy, side, role })` | `<dialog>` nativo controlado por React. Escape y el clic en el fondo piden cerrar con `onRequestClose`, así quien lo usa decide (por ejemplo, preguntar antes de perder cambios). Con `className="drawer"` y `side="right"` es un panel lateral |
| `ConfirmDialog({ id, open, title, confirm, cancel, destructive, busy, onConfirm, onCancel })` | Confirmación con dos botones (`alert-dialog` de Basecoat, `role="alertdialog"`) |
| `Money({ text })` | Cifra de KPI con la moneda más chica (`.money` y `.cur`) |
| `Icon({ name })` | Ícono del sprite |
| `Menu({ label, icon, items, align, variant, id, disabled, kbd })` | Menú desplegable con el marcado de Basecoat (`.dropdown-menu`). Se cierra con Escape, con un clic afuera o al elegir, y las flechas recorren las opciones. Con `id`, un atajo lo abre con `document.getElementById(id).click()` |
| `Toaster` | Los avisos de `lib/toast.ts`. Va una vez, en `app/index.tsx` |

## Pantalla migrada: el patrón (Gastos)

`features/expenses/` es el modelo para la fase 6:

1. **La lógica que comparte con Alpine sale de la pantalla:** totales, filtros, meses, borrador, validación y textos en `packages/client/src/expenses/model.js`, y los formateadores en `packages/core/src/format.js` (`createFormat`, que React usa con `useFormat()` de `lib/format.ts`). Alpine importa lo mismo, así las dos pantallas no se separan mientras conviven.
2. **Una sola lectura** (`api/get-expenses.ts`, `useQuery` habilitado solo si la persona tiene el permiso de ver) y **una mutación por acción** (`api/save-expense.ts`). Después de escribir se llama a `emitChange`, que invalida la caché.
3. **Componentes por zona:** página, estadísticas, filtros, tabla y panel. El panel es un `Dialog` con un estado `draft` propio: pregunta antes de descartar cambios, valida con la misma función que la demo y muestra en solo lectura lo que no se puede editar.
4. **Los mismos atajos y avisos que en Alpine** (`useShortcuts`, `toast`), con las mismas teclas y los mismos textos.
5. **Tests de componentes** (`*.test.tsx`) contra la demo: lista, filtros, panel y permisos con varias personas.
   Si la pantalla recuerda preferencias (`useStoredState` de `packages/react`, con las mismas claves de `localStorage` que Alpine), el test limpia `localStorage` en `beforeEach`.
6. **Los estilos de la pantalla van a `packages/ui/src/<id>.css`** (como `billing.css` e `import.css`): la app de Alpine los enlaza en `apps/app/index.html` y la feature de React los importa (`import '@growthfy/ui/import.css'`). Una app no importa de otra.
7. **Se enciende con `web: true`** en el catálogo. Desde ese momento Alpine redirige.

## Abrir una pantalla con una acción

Lo que en Alpine era `instanceOf(id).metodo(arg)` (abrir el importador en un tipo, abrir un registro…), en React es un parámetro de la ruta:

- La ruta declara lo que acepta con `validateSearch` (`app/routes/import.tsx`: `#/importar?kind=clients`) y se lo pasa a la pantalla.
- Desde Alpine: `app().go('import', { kind: 'clients' })`. Si la pantalla tiene `web: true`, `go` navega a `webHref(pantalla, { params })` (`packages/core/src/screens.js`).
- Desde React: `screenHref(id, persona, params)` de `lib/screens.ts` da el href, dentro de esta app o en la de Alpine. `screenLink(id, persona, { open, act, args })` arma lo mismo para abrir una entidad o pedir una acción: en Alpine es `?open=` y `?do=`, y en React van igual como búsqueda de la ruta (`#/clientes?open=<id>`, `#/clientes?do=openCreate`).
- Al redirigir de Alpine a React, `openPage` pasa también la búsqueda de la ruta (`/#/conexiones?google=ok&id=…` → `/web/#/conexiones?google=ok&id=…`), así una vuelta de Google o Meta que llegue a la app de Alpine no se pierde.
- Desde las alertas de Alpine: `TARGETS` (`apps/app/js/alerts.js`) dice con `param` cómo viaja la entidad (`capacity` → `#/capacidad?member=<id>`, `member` → `#/equipo?person=<id>`, `proposal` → `#/propuestas?proposal=<id>`, `client` → `#/clientes?open=<id>`, `strategy` → `#/estrategia?client=<id>`). La campana y los links directos (`#/capacidad/<id>`) lo usan para llegar a la pantalla de React.
- Si la acción no debe repetirse al recargar (mostrar a una persona), la pantalla avisa cuando ya la mostró y la ruta la saca de la dirección con `navigate({ search: {}, replace: true })` (`app/routes/capacity.tsx`).
- `createAppRouter` limpia la búsqueda con `parseRouteSearch`: el historial por hash le pega la de la página (`?demo`) a la de la ruta.

## Tests de componentes

Vitest con happy-dom y Testing Library (`apps/web/vitest.config.ts`). Corren dentro de `npm test` y solos con `npm run test:web`.

- Van al lado del componente: `features/<id>/components/<algo>.test.tsx`.
- La URL del entorno lleva `?demo`: `lib/client.ts` conecta `packages/client` con la base en memoria, la misma de `/web/?demo`.
- `renderAs(ui, persona)` de `src/testing/render.tsx` pinta con QueryClient, permisos y la sesión de una persona de la demo: `m1` dirección, `m2` account manager, `m3` especialista, `m5` sin montos y `m6` finanzas.
- Se busca por rol y por texto visible (`getByRole('button', { name: 'Cargar gasto' })`), como lo encuentra una persona. Para escribir y hacer clic, `userEvent`.
- La lógica pura sigue en `node --test` (`tests/*.test.ts` y `*.test.mjs`).
- En desarrollo (`npm run dev:web`) los links a Alpine no abren, porque Vite no sirve la app de Alpine. Para probarlos hay que usar el build (`node tools/build.mjs --demo`).

## Sumar una feature

1. `src/features/<id>/api/get-<algo>.ts`: el tipo de lo que devuelve, las claves con `createQueryKeys('<id>')`, la función que trae los datos, su `queryOptions()` y el hook (`useSuspenseQuery`). Ejemplo: `features/permissions/api/get-permissions.ts`.
2. Las escrituras van en un archivo por acción (`api/update-<algo>.ts`) con `useMutation`, y al terminar invalidan su clave (`queryClient.invalidateQueries({ queryKey: keys.lists() })`).
3. `src/features/<id>/components/`: los componentes leen los datos con el hook, no con `fetch`.
4. `src/features/<id>/index.ts`: lo que se ofrece al resto de la app.
5. `src/app/routes/<id>.tsx`: la ruta con `loader: ({ context }) => context.queryClient.ensureQueryData(...)`, sumada al árbol de `src/app/router.ts`. Si reemplaza una pantalla de Alpine, se usa la misma ruta (`/gastos`) y se le pone `web: true` en `packages/core/src/screens.js`; si es nueva, va en `WEB_ONLY` (`app/layout/nav.ts`). Como el router está registrado (`Register` en `router.ts`), un `<Link to>` a una ruta que no existe no compila.
6. Lo que se calcula va en una función pura, en `packages/core/` si es regla de negocio, y se prueba con `node --test`.
7. Tests de componentes de la feature (ver «Tests de componentes»).
8. `npm run typecheck`, `npm run lint:arch`, `npm test` y `node tools/inventario.mjs`.

Textos y aspecto siguen `docs/STYLE-GUIDE.md`: se usan las clases de `packages/ui` (`page-head`, `card`, `btn`, `empty-state`, `stack-*`, `row`).

## Comandos

```bash
npm run dev:web                 # Vite en http://127.0.0.1:5173/web/ con recarga en caliente
npm run build:web               # solo apps/web, en apps/web/dist/
npm run typecheck               # tsc sobre apps/web, packages/react y tests/*.test.ts
npm run test:web                # tests de componentes (Vitest)
node tools/build.mjs --demo     # el sitio completo: arma apps/web en dist/web/
PAGE='/web/?demo' node tests/browser-check.mjs '#/gastos' --shot gastos.png   # React en Chrome headless (necesita build:web)
```

`tools/server.mjs` sirve `/web/` desde `apps/web/dist` (hay que correr antes `npm run build:web`). Así las dos apps conviven en el mismo origen, como en producción, y se prueba el salto entre ellas. Para trabajar en React con recarga en caliente se usa Vite. En producción, Vercel, Cloudflare Pages o Netlify sirven `dist/web/` con la misma CSP que el resto, y como Vite no deja scripts en línea no hace falta tocarla.

## Estado de la migración (épica #38)

| Fase | PR | Estado |
|---|---|---|
| 0 y 1. Base de React y TanStack, TypeScript | #37 | Hecha |
| 2. `packages/client` sin Alpine (`configureClient`) | #39 | Hecha |
| 3. Sesión, login y `?demo` en `apps/web` | #40 | Hecha |
| 4. Shell (menú, barra superior, barra del teléfono) con el catálogo `packages/core/src/screens.js` | #41 | Hecha |
| 5. Piloto: Gastos en React, con tests de componentes, avisos, atajos y la redirección desde Alpine | #42 | Hecha |
| 6. Migrar el resto de las pantallas, de a una | Importar datos (#44), Capacidad (#45), Conexiones (#46), Equipo (#47), Propuestas (#48), Oportunidades (#49), Configuración (#50), Consola de desarrollo (#51), Inicio (#55), Reportes (#56), Clientes (#57), Estrategia (rama `t3/web-strategy`) | En curso |
| 7. Portal y backoffice | | Sin empezar |
| 8. Cierre: borrar Alpine y sacar `unsafe-eval` de la CSP | | Sin empezar |

Para cada pantalla de la fase 6 se sigue «Pantalla migrada: el patrón», de la más chica a la más grande (líneas de js y html de `apps/app/features/<id>/`).

## Lo que falta (a propósito)

- **Lo que el login de Alpine tiene y este no:** crear una agencia, recuperar la contraseña y aceptar una invitación. Mientras tanto se hacen en la app principal (`/`). La persona de la demo se elige desde el menú de la persona.
- **Migrar pantallas**: de a una, cuando haga falta. **El shell no tiene todavía** la paleta ⌘K, los contadores del menú ni el cronómetro. «Conectar con IA» (`assistant`) no se migra: en Alpine no tiene entrada (ni en el menú ni en ⌘K, y nadie llama a `openAssistant`), porque las IA se suman desde Equipo → Invitar → IA.
