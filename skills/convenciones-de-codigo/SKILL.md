---
name: convenciones-de-codigo
description: Fija en qué idioma va cada cosa en Growthfy, dónde va cada archivo, qué reutilizar, qué no silenciar y qué entra en cada commit. Usar cuando empieza un cambio de código, antes de crear un archivo, una dependencia o un servicio, o al proponer una CI.
---

# Convenciones de código

Esta skill hace UNA cosa: que el código nuevo se parezca al que ya está en Growthfy y caiga en el lugar correcto. Adaptada de `unllamas/skills` a las convenciones que ya tiene este repo.

## Postura

Growthfy no tiene build ni dependencias en el navegador: HTML, Alpine y Basecoat por CDN, y la lógica de negocio en Postgres. Cada atajo que lo contradice (un paquete de npm, un cálculo repetido en una pantalla, una regla silenciada en un test) hace que el próximo cambio cueste más. Un agente tiende a crear antes que buscar y a seguir las convenciones de otros proyectos; acá primero se mira cómo lo resolvió el código vecino.

## Reglas duras

1. **Idioma, como ya está en el repo:**
   - En inglés: identificadores de código (variables, funciones, columnas, `kind: 'retainer'`), nombres de archivos de código y el tipo y ámbito de los commits.
   - En español rioplatense, con voseo: comentarios, documentación, skills, textos de la interfaz, mensajes de error de la base y la descripción de los commits.
   - Son contratos y se quedan como están: rutas (`#/clientes`), códigos de permiso (`clientes:view`), nombres de tablas y RPC, y eventos de webhooks. Se cambian solo con migración y plan.
2. **Sin build y sin dependencias nuevas en el navegador.** Una librería nueva va por CDN con versión fija y con SRI si se carga con `<script>`; se acuerda antes. El servidor y los scripts usan solo Node.
3. **Antes de crear, buscá lo que existe:** cálculos en `packages/core/src/agency.js`, formatos y helpers en `packages/ui/src/core.js`, componentes en las capas compartidas de `packages/ui/src/` (`docs/STYLE-GUIDE.md` §11), y credenciales e integraciones en `docs/INVENTARIO.md`.
4. **Cada módulo se queda en sus archivos** (`docs/MODULES.md`): su entrada en `packages/core/src/screens.js` y la carpeta `apps/app/features/<id>/` (js, vista, css y tests). Lo compartido (`packages/ui/src/core.js`, `apps/app/js/shell.js`, `packages/core/src/*`, `packages/client/src/demo/*`, las capas de `ui/`) se cambia como un cambio aparte y explícito.
5. **Los límites de carpetas los vigila `npm test`** (`.dependency-cruiser.cjs`, `npm run lint:arch`): `packages/core` es puro; los paquetes no importan de `apps/`; una app no importa de otra; una pantalla no importa de otra; las Edge Functions usan `_shared/`. Si algo lo necesitan dos, sube a un paquete. dependency-cruiser es la única dependencia de desarrollo y no llega al navegador.
6. **La demo tiene la misma interfaz que la base.** `demoApi` devuelve lo mismo y falla con los mismos códigos y textos que `realApi` (`fail`, `deny` de `packages/client/src/demo/db.js`).
7. **Dinero en centavos y horas en minutos**, enteros, hasta el momento de mostrarlos.
8. **Ninguna regla se silencia sin motivo.** Las excepciones de `tests/style.test.mjs` y `tests/visual.test.mjs` llevan su motivo escrito; no se agregan para que pase un cambio.
9. **Si cambia un script en línea de una página** (el del tema en `apps/app/index.html`), se regenera `vercel.json` con `node tools/build.mjs --write-vercel`; si no, la CSP lo bloquea.
10. **Antes de proponer un servicio, una Edge Function, un cron o una CI, decí cuánto cuesta** y de qué cupo (invocaciones, minutos, almacenamiento, llamadas a la IA).
11. **En el commit, solo los archivos de la tarea** (`git add <rutas>`, nunca `git add -A`). Si cambia un proceso, su documento y su skill van en el mismo commit. Antes de dar algo por terminado: `npm test` y `node tools/inventario.mjs`, más los tests SQL si tocaste la base.

## Errores típicos del agente

| Lo que hace | Qué hacer |
|---|---|
| Traduce comentarios al inglés | Comentarios en español, como el resto |
| Renombra una ruta o un permiso «para que quede prolijo» | Son contratos: no se tocan sin migración |
| Agrega un paquete de npm para el navegador | CDN con versión fija y SRI, acordado antes |
| Calcula el margen en la pantalla | Usar `packages/core/src/agency.js` |
| Arma un botón o un aviso con clases sueltas | El componente compartido de `packages/ui/src/` |
| La demo devuelve otra forma de datos | La misma interfaz y los mismos errores |
| Suma una excepción al test visual para que pase | Arreglar el estilo |
| `git add -A` | `git add` de las rutas de la tarea |
