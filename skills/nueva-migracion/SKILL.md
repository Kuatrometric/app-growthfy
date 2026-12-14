---
name: nueva-migracion
description: Crea un cambio de base de Growthfy completo, con migración numerada después de la última, rollback, test SQL, la copia en el navegador y la demo, y su documentación. Usar cuando hay que tocar tablas, columnas, RLS, permisos, RPC o funciones SQL.
---

# Nueva migración

Esta skill hace UNA cosa: que un cambio en la base entre completo y en orden. No decide qué cambiar (eso es `analizar-antes-de-codear`). Decide qué archivos lleva un cambio de base y cómo se verifica.

## Postura

En Growthfy la base decide: permisos, RLS, cálculos y validaciones viven en Postgres, y el navegador y la demo los replican. Una migración sola es un cambio a medias: sin rollback no se puede volver atrás, sin test SQL nadie sabe si la RLS aísla a las agencias, y sin la copia en `packages/core/` (el navegador) y en la demo la pantalla muestra otra cosa que la base.

## Reglas duras

1. **La versión va después de la última.** Mirá la última en `docs/INVENTARIO.md` o con `ls apps/api/supabase/migrations | tail -1`. Las versiones son `AAAAMMDD` + seis dígitos que suben de a 100 (`20261224001400`). Si la fecha de hoy es anterior a la de la última, usá la fecha de la última y el siguiente número. **No uses `supabase migration new`**: pone la hora actual y puede quedar antes de las que ya existen.
2. **Cuatro archivos o ninguno:**
   - `apps/api/supabase/migrations/<versión>_<nombre>.sql`
   - `apps/api/supabase/rollback/<versión>_<nombre>_drop.sql`
   - `apps/api/supabase/tests/<NN>_<nombre>.test.sql` (el `NN` siguiente al último)
   - la fila en la tabla de `apps/api/supabase/README.md`
3. **Las migraciones ya aplicadas no se editan.** Un cambio a algo existente es una migración nueva que lo redefine. La versión anterior de una función que se reemplaza queda como `<nombre>_pre_<tema>` sin acceso desde la API, como hacen las migraciones vecinas.
4. **El encabezado explica el porqué.** Las primeras líneas son comentarios `--` con qué pidió la persona, qué cambia y qué no; el inventario muestra la primera línea.
5. **Una transacción.** `BEGIN;` … `NOTIFY pgrst, 'reload schema';` `COMMIT;`, como el resto.
6. **Funciones seguras.** `SET search_path = ''` y nombres calificados (`public.`, `private.`). `SECURITY DEFINER` solo si hace falta, validando sesión, agencia y permiso adentro. `REVOKE ALL … FROM PUBLIC, anon` y después el `GRANT EXECUTE … TO authenticated` explícito. Nada nuevo para `anon` sin decirlo en la entrega.
7. **El rollback deja la base como estaba** y se puede correr dos veces (`IF EXISTS`). Si borra datos, la fila del README lo dice en negrita.
8. **El test prueba el aislamiento y los permisos**, no solo el caso feliz: otra agencia no ve ni toca (`t.as_m('b1')`), una persona sin permiso recibe el error, y los mensajes de error son los que muestra la app. Helpers en `apps/api/supabase/tests/_setup.sql` (`t.as_m`, `t.eq`, `t.fails`, `t.id`).
9. **Las copias del navegador y de la demo cambian en el mismo commit.** Si la regla tiene su par en `packages/core/src/` (incluido `rbac.js`) o `packages/client/src/demo/`, se actualiza y se prueba con `tests/*.test.mjs`. Si la pantalla llama a una RPC nueva, maneja «falta la migración» con `isMissing` (`packages/core/src/errors.js`).
10. **Se corre todo antes de entregar:** `cd apps/api/supabase/tests/local && npm install && npm test` (aplica, revierte y vuelve a aplicar todas las migraciones y corre los tests SQL), `npm test`, y `node tools/inventario.mjs`.
11. **Aplicar en producción no es parte de la tarea**, salvo pedido explícito. La entrega dice qué migración falta aplicar y si hay que desplegar alguna Edge Function.

## Errores típicos del agente

| Lo que hace | Qué hacer |
|---|---|
| `supabase migration new` con la hora de hoy | Versión siguiente a la última del repo |
| Edita una migración ya mergeada | Migración nueva que redefine |
| Migración sin rollback ni test | Los cuatro archivos juntos |
| Test SQL solo con el caso feliz | Otra agencia, sin permiso y mensajes de error |
| Cambia la regla en SQL y no en `packages/core/` ni en la demo | Las copias en el mismo commit |
| Función `SECURITY DEFINER` sin validar adentro | INVOKER, o validar sesión, agencia y permiso |
| «Lo apliqué en producción» sin pedido | Decir qué falta aplicar |
