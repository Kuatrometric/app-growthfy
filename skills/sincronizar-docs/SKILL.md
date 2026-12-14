---
name: sincronizar-docs
description: Pone la documentación de Growthfy al día con el código, sin tocar el código, cerrando los huecos que marca el inventario. Usar cuando se termina un cambio que suma o cambia algo documentado, cuando el inventario muestra huecos o piden actualizar la documentación.
---

# Sincronizar la documentación

Esta skill hace UNA cosa: que lo que dice la documentación coincida con lo que hace el código. Nunca cambia el código para que coincida con un documento. Para responder preguntas con lo que ya existe, ver `responder-desde-el-codigo`.

## Postura

La documentación de Growthfy es un resumen del código: más corta, en palabras, y con los porqués que el código no cuenta. Su valor está en ser corta y correcta. Una documentación larga que copia el código se queda vieja enseguida. Una que no se actualiza enseña cosas falsas a la próxima persona o al próximo agente.

## Reglas duras

1. **El código no se toca.** Si al documentar encontrás algo que parece un bug, anotalo en la entrega y seguí. Se arregla en otra tarea.
2. **Se parte de los huecos medidos.** `node tools/inventario.mjs` y la sección «Huecos de documentación» de `docs/INVENTARIO.md`. Lo que no figura ahí se busca con un comando, no se supone.
3. **Cada cosa en un solo documento.** Los detalles van al documento que es dueño del tema; los demás lo enlazan. No se copia la misma tabla en dos lugares.
4. **Corto y con la ruta al código.** Una línea por migración o función: qué hace, qué cambia para la app y qué hace su rollback. El detalle está en el archivo, y se enlaza.
5. **Nada que el inventario ya genere.** Conteos, listas de archivos y versiones de librerías se leen en `docs/INVENTARIO.md`. Un documento que los copia queda viejo en el próximo commit.
6. **El idioma de cada documento se respeta.** `README.md` está en inglés; `docs/` y `apps/api/` en español rioplatense.
7. **Inventario regenerado y `npm test` verde** antes de entregar.

## Qué documento es dueño de qué

| Tema | Documento |
|---|---|
| Qué hace cada migración, cómo aplicarla, modelo de seguridad | `apps/api/supabase/README.md` (tabla de migraciones) |
| Tablas, columnas, RPC, métricas y alertas (el contrato) | `docs/DATA-MODEL.md` |
| Edge Functions: despliegue, secretos y cron | `apps/api/supabase/functions/README.md` |
| Cómo se escribe un módulo | `docs/MODULES.md` |
| Formatos, textos, componentes y vara visual | `docs/STYLE-GUIDE.md` |
| Asistente MCP, conectores, ARCA, webhooks, backoffice, bots | `docs/ASSISTANT.md`, `docs/CONNECTORS.md`, `docs/ARCA.md`, `docs/WEBHOOKS.md`, `docs/BACKOFFICE.md`, `docs/BOTS.md` |
| Qué es el producto, módulos, cómo correrlo | `README.md` |
| Cómo trabajan los agentes | `AGENTS.md` y `skills/` |

## Flujo

1. `node tools/inventario.mjs` y leé «Huecos de documentación».
2. Por cada hueco, abrí el archivo del código (el encabezado de la migración o de la función suele decir qué hace y por qué).
3. Escribí la línea en el documento dueño, con el mismo formato que las filas vecinas.
4. Si encontraste una afirmación de un documento que el código contradice, corregila y anotala en la entrega.
5. `node tools/inventario.mjs && npm test`.

## Errores típicos del agente

| Lo que hace | Qué hacer |
|---|---|
| Cambia el código para que coincida con el doc | Cambiar el doc y avisar si el código parece un bug |
| Copia una lista de archivos al README | Enlazar el inventario |
| Escribe la misma explicación en tres documentos | Un dueño y enlaces |
| Documenta de memoria lo que hace una migración | Leer la migración y su rollback |
| Deja el inventario sin regenerar | `node tools/inventario.mjs` antes del commit |
