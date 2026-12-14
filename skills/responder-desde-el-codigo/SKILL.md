---
name: responder-desde-el-codigo
description: Responde cualquier pregunta sobre Growthfy verificando en el código, citando archivo y línea y separando lo verificado de lo que dice la documentación. Usar cuando preguntan cómo funciona algo, qué hay, cuántos son, si existe o se hace un análisis del proyecto.
---

# Responder desde el código

Esta skill hace UNA cosa: que cada afirmación sobre Growthfy salga del código y no de un resumen. No implementa ni corrige documentación (eso es `sincronizar-docs`). Decide de dónde sale cada dato de una respuesta y cómo se muestra que está verificado.

## Postura

En Growthfy el código manda. La documentación (`README.md`, `docs/*.md`, `apps/api/supabase/README.md`) es una versión comprimida que se escribió en un momento y se queda atrás: ya pasó con 23 migraciones y una Edge Function que no figuraban, y con un primer análisis que dijo 75 migraciones y 22 pantallas cuando había 82 y 21. Una respuesta armada desde la documentación, o desde un conteo hecho a ojo, repite ese error con seguridad.

El inventario (`docs/INVENTARIO.md`) sale del código y un test lo mantiene al día. Sirve para ubicarse rápido. Para afirmar algo, se abre el archivo que el inventario cita.

## Reglas duras

1. **Primero el inventario, después el archivo.** Ubicá el tema en `docs/INVENTARIO.md` y abrí el archivo que lo define. Si sospechás que el inventario está viejo, corré `node tools/inventario.mjs --check`.
2. **Cada afirmación con su fuente.** Archivo y línea (`packages/core/src/rbac.js:42`) o el comando que la produjo. Si no la verificaste, decí «según `docs/X.md`, sin verificar en el código».
3. **Los números se cuentan con un comando**, no a ojo ni con un listado truncado. `ls apps/api/supabase/migrations | wc -l` o el inventario, y se dice cuál.
4. **Si la documentación dice otra cosa, se dice.** «`docs/X.md` dice A; el código hace B (`archivo:línea`)». No elijas en silencio ni corrijas el código para que coincida con el documento.
5. **La regla vive en más de un lugar: miralos todos.** Una regla de negocio de Growthfy suele estar en el navegador (`packages/core/`), en la demo (`packages/client/src/demo/`) y en la base (migraciones, RLS, RPC). La que decide es la base. Si las copias no coinciden, es un hallazgo.
6. **La última migración gana.** Una función SQL se redefine en migraciones posteriores (y la anterior queda como `*_pre_*`). Para saber qué hace hoy, buscá la última definición: `grep -l "FUNCTION public.<nombre>" apps/api/supabase/migrations/* | tail -1`.
7. **Lo que no encontraste, no existe en tu respuesta.** Ni una pantalla, ni un campo, ni un permiso inventado. «No lo encontré en el código» es una respuesta válida.

## Dónde vive la verdad

| Tema | Fuente que decide | Copias que deben coincidir |
|---|---|---|
| Pantallas, rutas, permisos para verlas | `packages/core/src/screens.js` | `apps/app/features/<id>/<id>.html`, `apps/app/features/<id>/<id>.js` |
| Permisos y roles | Migraciones (`private.has_perm`, `rbac_permission`) | `packages/core/src/rbac.js` (lo verifica `tests/rbac.test.mjs`) |
| Tablas, columnas, RLS | La última migración que toca la tabla | `docs/DATA-MODEL.md` |
| Métricas (MRR, margen, utilización) | `agency_metrics`, `agency_reports` (SQL) | `packages/core/src/agency.js`, la demo |
| Alertas | `current_alerts` (SQL) | `packages/core/src/alerts.js` |
| Integraciones externas | `apps/api/supabase/functions/<nombre>/` | `packages/connectors/src/<nombre>.js` (la Edge Function usa la copia generada en `apps/api/supabase/functions/_shared/`) |
| Formatos, textos y componentes | `docs/STYLE-GUIDE.md` + `tests/style.test.mjs` y `tests/visual.test.mjs` | `packages/ui/src/core.js`, `packages/ui/src/` |
| Seguridad del sitio (CSP) | `tools/site.mjs` | `vercel.json` (lo verifica `tests/csp.test.mjs`) |

## Formato

```
Respuesta: <la conclusión en una o dos frases>

Verificado:
- <afirmación> — `archivo:línea` | `comando`
Según la documentación, sin verificar:
- <afirmación> — `docs/X.md`
La documentación no coincide:
- `docs/X.md` dice A; el código hace B — `archivo:línea`
```

Si no hay diferencias con la documentación, la última sección se omite.

## Errores típicos del agente

| Lo que hace | Qué hacer |
|---|---|
| Resume el README como si fuera el proyecto | Verificar cada punto en el código |
| Cuenta archivos mirando un listado cortado | Contar con un comando o con el inventario |
| Lee una función SQL en la migración que la creó | Buscar la última migración que la redefine |
| Mira solo `packages/core/` para una regla de negocio | Mirar también la base, que es la que decide |
| Corrige el código para que coincida con un doc | Avisar la diferencia; el doc se corrige |
| «Existe el campo X» sin abrir la vista | Encontrarlo en `apps/app/features/<id>/<id>.html` o decir que no está |
