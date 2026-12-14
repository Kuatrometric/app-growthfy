---
name: revisar-cambio-de-interfaz
description: Revisa en solo lectura un diff de interfaz de Growthfy y reporta lo que rompió o dejó a medias, citando la guía de estilo, con gravedad y veredicto. Usar cuando hay un cambio de interfaz para commitear, se integra lo que hizo un subagente o piden «revisá esto».
---

# Revisar un cambio de interfaz

Esta skill hace UNA cosa: responder **«¿este cambio empeoró algo?»**, no «¿qué está mal en toda la app?». Adaptada de `unllamas/skills` a Basecoat, Alpine y la vara visual de Growthfy. Para criticar una pantalla entera, ver `ui-para-gente-que-no-lee`.

## Postura

Un cambio de interfaz se rompe más por lo que se borra o se olvida que por lo que se agrega: un `aria-label` que desaparece, un estado vacío que nadie hizo, la versión de la demo que quedó distinta. `docs/STYLE-GUIDE.md` §10 dice cómo se revisa acá: **cada criterio pasa o no pasa, y quien revisa cita el número (V1…V28) en vez de opinar.** Lo que la guía ya decidió no es un defecto.

## Reglas duras

1. **Solo lectura.** No arregla, reporta. No cambia de rama ni usa `git stash`.
2. **Solo el diff y su radio de impacto.** Archivos generados (`docs/INVENTARIO.md`, `vercel.json`) quedan afuera.
3. **Cada hallazgo con su línea** (`apps/app/features/tasks/tasks.html:120`), su gravedad, su estado y la regla que rompe (V-número o sección de la guía). Un defecto que no rompe ninguna regla es, como mucho, «Baja».
4. **Lo que no se pudo mirar se marca «Sin verificar»**, no «se ve bien».
5. **Siempre hay veredicto**: `Bloquear` si queda algo de gravedad `Alta`, `Aprobar` si no.
6. **`npm test` primero.** `tests/style.test.mjs` y `tests/visual.test.mjs` ya vigilan las reglas marcadas con 🧪; la revisión se concentra en lo que los tests no ven.

## Flujo

### 1. Alcance

Sin un objetivo dado: `git diff $(git merge-base origin/main HEAD)` más lo no commiteado. Si no hay nada, preguntá qué revisar.

### 2. Radio de impacto

Un cambio en `packages/ui/src/components.css`, `packages/ui/src/patterns.css` o `packages/ui/src/core.js` toca todas las pantallas que usan ese componente o helper: buscá quién lo usa y revisá hasta cinco, diciendo cuántas quedaron sin revisar. Capturas con `WIDTH=390 node tests/browser-check.mjs '#/<ruta>' --shot <archivo>.png` y a 1280, en claro y oscuro.

### 3. Lo que se borró

En cada `-` del diff, buscá señales que desaparecen sin reemplazo: `aria-label`, `aria-invalid`/`aria-describedby`, `<label>`, `role="alert"`, el uso de un componente compartido reemplazado por clases sueltas, `if (this.busy) return` en un guardar, `x-cloak`.

### 4. ¿Hace lo que dice?

- **Estados**: vacío (los tres tipos), cargando, error, sin permiso, un solo elemento, 390 px y oscuro.
- **Demo y sesión**: lo nuevo funciona en `?demo` y con Supabase (`demoApi` y `realApi`).
- **Pantallas hermanas** con la misma forma, y el portal si el dato también se ve ahí.
- **Textos** contra el glosario de §1.

### 5. Chequeos rápidos en el diff

| Si aparece | Hallazgo |
|---|---|
| `<div @click` o `<span @click` | `<button>` o link (§5) |
| Color en hex o `color-mix` propio sobre un fondo de estado | Tokens `--X-soft` / `--X-on-soft` (V20) |
| `font-size`, `gap`, `padding` o radio fuera de los tokens | Medidas con nombre (§11) |
| `height` o `padding` sobre un componente compartido en `apps/app/features/*/*.css` | Variante en `components.css` o `patterns.css` (§11) |
| Texto suelto dentro de `.alert > section` | Estructura `svg.i + section > p` (V24) |
| Dos botones primarios visibles | Una sola primaria (V25) |
| Cifra de KPI en verde o naranja | Color del texto, rojo solo si es un problema (V26) |
| «…» recortando un dato clave | V13 |
| «retainer», «pass-through», «sin responsable» en pantalla | Glosario (§1) |
| `transition: all` o duraciones fuera de `--dur-*` | §9 |

## Formato del reporte

| Gravedad | Regla | Estado | Dónde | Qué pasa |
|---|---|---|---|---|

- **Gravedad**: `Alta` (impide una tarea, esconde algo a un lector de pantalla o rompe permisos), `Media` (más difícil o inconsistente), `Baja` (detalle).
- **Estado**: `Nuevo`, `Regresión` o `Previo` (tres como máximo, al final).

Cerrá con el veredicto y lo que se revisó.

## Errores típicos del agente

| Lo que hace | Qué hacer |
|---|---|
| Opina «se ve apretado» | Citar la regla, o marcarlo «Baja» |
| Marca como defecto algo que la guía decidió | Leer §10 antes |
| Revisa toda la app | Solo el diff y su radio |
| Arregla mientras revisa | Reportar |
| Revisa solo la demo | Demo y versión con sesión |
| «Se ve bien» sin captura | Captura, o «Sin verificar» |
