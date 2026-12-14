---
name: nueva-pantalla
description: Suma una pantalla a la app de Growthfy completa, con su ruta, su carpeta en features, su API real y demo con la misma interfaz, su permiso, sus tests y el inventario al día. Usar cuando hay que crear una pantalla o un módulo nuevo, o partir uno que creció demasiado.
---

# Nueva pantalla

Esta skill hace UNA cosa: que una pantalla nueva entre completa y en su lugar. No decide qué pantalla hacer (eso es `analizar-antes-de-codear`) ni cómo se ve (eso es `ui-para-gente-que-no-lee` y `docs/STYLE-GUIDE.md`). Decide qué archivos lleva, quién habla con la base y cómo se verifica. Es para las pantallas de Alpine de `apps/app`; una feature de React en `apps/web` sigue `docs/REACT.md`. Toma de [bulletproof-react](https://github.com/alan2207/bulletproof-react) (MIT) dos ideas, una pantalla que no importa de otra y cada llamada a la API declarada aparte, y las baja a cómo ya trabaja este repo.

## Postura

Una pantalla de Growthfy son dos mitades que viajan juntas: la vista en `apps/app/features/<id>/` y su acceso a datos en `packages/client/src/<id>/`. La pantalla no sabe si del otro lado está Supabase o la demo: llama a `api()` y listo. Si falta una mitad, o la demo responde distinto que la base, la pantalla anda en `?demo` y se rompe en producción, o al revés. La referencia de cómo se escribe es `docs/MODULES.md`; esta skill es la lista para no olvidarse nada.

## Reglas duras

1. **Antes de escribir, leé lo que ya está:** `docs/MODULES.md`, las tablas y RPC en `docs/DATA-MODEL.md` (son el contrato: los nombres van tal cual) y una pantalla de referencia (`apps/app/features/projects/`). Los cálculos se usan de `packages/core/src/agency.js`; no se reimplementan en la pantalla.
2. **Los archivos de una pantalla, todos o ninguno:**
   - la entrada en `packages/core/src/screens.js` (`id` en inglés, `path` en español, `label`, `icon`, `group`, `order`, `permission`);
   - `apps/app/features/<id>/<id>.js` (componente y `register({...})`) y `<id>.html` (la vista);
   - `<id>.css` si tiene estilos propios, enlazado en `apps/app/index.html` como los demás;
   - `packages/client/src/<id>/real.js`, `demo.js` e `index.js`, y `model.js` si la pantalla y la demo comparten reglas o textos;
   - sus tests `apps/app/features/<id>/*.test.mjs` para la lógica pura de la pantalla.
3. **La pantalla no habla con la base.** Nada de `db.from` ni `db.rpc` en `apps/app/features/`: todo pasa por `api()` de `packages/client/src/<id>/index.js`. Lo vigila `tests/client-contract.test.mjs`.
4. **Cada llamada es una función con nombre, en las dos mitades.** Lo que agrega `realApi` lo agrega `demoApi` con el mismo nombre, la misma forma de respuesta y los mismos errores (`fail`, `deny`, `requirePerm` de `packages/client/src/demo/db.js`, con los códigos que usan las migraciones). Una regla que usan las dos va una sola vez en `model.js`, no copiada.
5. **El permiso sale del catálogo.** Usá códigos que ya existen en `packages/core/src/rbac.js` (que es el mismo catálogo que `public.rbac_permission`). Un permiso nuevo es un cambio de base: va por `nueva-migracion`, con `rbac.js` y `tests/rbac.test.mjs` en el mismo commit. En la pantalla, `app().has(...)` solo muestra u oculta; la que decide es la base.
6. **Una pantalla no importa de otra.** Para abrir otra se usa `if (await app().go(id)) instanceOf(id)?.metodo(...)`. Lo que necesitan dos pantallas sube a `apps/app/js/` o a un paquete; no se agrega una excepción en `.dependency-cruiser.cjs`. Si la pantalla expone métodos para las demás (`openAlgo(id)`), van a la tabla «Comunicación entre módulos» de `docs/MODULES.md`.
7. **El ciclo de vida es el de todas:** carga al abrirse (`maybeLoad` con `$store.app.page`), recarga con `gf:context`, atiende `gf:data-changed` y `gf:refresh` con su carga silenciosa (sin esqueletos si ya hay datos), descarta respuestas viejas con un contador y avisa con `emitChange(tabla, id)` después de escribir. Fechas de negocio con `app().today`, plata en centavos y horas en minutos.
8. **Los tests prueban lo que ve la persona, no cómo está hecho.** Lo que calcula la pantalla se saca a una función pura (en `model.js` o en `packages/core/`) y se prueba con entradas y salida, no espiando variables internas. El contrato entre real y demo ya lo cubre `tests/client-contract.test.mjs`; no se duplica.
9. **Se prueba en la demo con más de una persona y en móvil:** `node tests/browser-check.mjs '#/<path>'` sin errores de consola, con la dueña (`m1`) y con alguien con menos permisos (`m3`), y con `WIDTH=375`. El detalle de qué tocar está en `probar-antes-de-entregar`.
10. **Se cierra con todo verde:** `npm test` (incluye arquitectura, contrato y smoke) y `node tools/inventario.mjs`, porque la pantalla nueva cambia el inventario. Lo que cambió en la documentación va en el mismo commit (`sincronizar-docs`).

## Orden de trabajo

1. `model.js` con las reglas y textos compartidos, si hay.
2. `demo.js` con los datos de `packages/client/src/demo/` y los mismos errores que la base.
3. `real.js` contra las tablas y RPC de `docs/DATA-MODEL.md`, filtrando por la agencia.
4. `index.js` con `api()`.
5. La entrada en `screens.js` (y su contador en `apps/app/js/routes.js` si lleva), el componente y la vista, y el CSS si hace falta.
6. Tests, prueba en el navegador, `npm test` e inventario.

Empezar por la demo deja ver la pantalla andando sin tocar la base; si la base todavía no tiene lo que la pantalla pide, la pantalla lo maneja con `isMissing` (`packages/core/src/errors.js`) y la migración va aparte.

## Errores típicos del agente

| Lo que hace | Qué hacer |
|---|---|
| Llama a `db.from` desde la pantalla «porque es una consulta sola» | Una función en `realApi` y su par en `demoApi` |
| Hace `real.js` y deja `demo.js` para después | Las dos mitades en el mismo commit, con la misma interfaz |
| La demo devuelve otra forma de datos o falla con otro mensaje | Misma forma y mismos errores que la base |
| Inventa un código de permiso en `screens.js` | Uno del catálogo, o una migración con `rbac.js` |
| Importa una función de la carpeta de otra pantalla | Subirla a `apps/app/js/` o a un paquete |
| Calcula margen o consumo en el componente | La función de `packages/core/src/agency.js` |
| Escribe tests que leen variables internas del componente | Sacar la lógica a una función pura y probar su salida |
| Prueba solo como dueña y en escritorio | `m3` y 375 px también |
| Olvida el CSS en `apps/app/index.html` o el inventario | Revisar la lista de la regla 2 y correr `node tools/inventario.mjs` |
