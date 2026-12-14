---
name: ui-para-gente-que-no-lee
description: Aplica criterio visual para gente apurada en las pantallas de Growthfy, con lo clickeable distinguible, sin saltos ni scroll horizontal, dentro de la guía de estilo. Usar cuando se diseña, construye o revisa una pantalla o un componente, o llega feedback visual.
---

# UI para gente que no lee

Esta skill hace UNA cosa: que alguien que entra apurado entienda qué es cada cosa y qué puede hacer. Adaptada de `unllamas/skills`. **En Growthfy manda `docs/STYLE-GUIDE.md`**: esta skill solo suma criterio donde la guía no decide, y si una regla de acá choca con la guía, gana la guía. Para tablas, cifras y gráficos, ver `mostrar-datos`. Para el texto, `escribir-copy`.

## Postura

La persona no lee: escanea. Busca dónde hacer clic, y si dos cosas se ven iguales asume que hacen lo mismo. Growthfy ya resolvió buena parte de esto una vez (componentes compartidos, vara visual V1…V28, tests que la vigilan); el error típico de un agente es resolverlo de nuevo, a su manera, dentro de un módulo.

## Reglas duras

1. **Primero la guía y el componente compartido.** Antes de diseñar, buscá en `docs/STYLE-GUIDE.md` §4, §6 y §11 el componente que ya existe (page-head, KPI, toolbar de filtros, drawer, estados vacíos, avisos, toasts). Un módulo no cambia la forma ni el tamaño de un componente compartido.
2. **Lo interactivo se ve interactivo sin hover; lo informativo no.** Un KPI que filtra es un `button` con `aria-pressed` y se ve como botón; uno que no hace nada se ve estático (§4). Lo que lleva a otra pantalla tiene chevron.
3. **La marca es monocroma** (§8): la acción principal, los links, el foco y lo elegido van en tinta, no en color. El color queda para los estados y los gráficos. Una sola acción primaria rellena por pantalla (V25).
4. **Un estado nunca va solo por color**: lleva ícono o palabra (`.state`, V22).
5. **Tamaños de control con el token**: `--control-h` (32 px en escritorio, 40 px en pantallas táctiles, V10). Campos de 16 px en táctil, para que iOS no haga zoom.
6. **Cero saltos de layout.** Los esqueletos ocupan el lugar del contenido; lo que no está disponible se muestra deshabilitado con su motivo, en vez de desaparecer.
7. **Nunca scroll horizontal en la página.** Solo las tiras explícitas (chips, pestañas), y con el fundido del borde (V12).
8. **Ningún dato clave recortado con «…»** (V13): persona, cifra, monto, título de pieza o proyecto, a 1280 y a 390 px.
9. **Un nivel de contenedor.** Sin tarjetas dentro de tarjetas; adentro se agrupa con separadores o títulos.
10. **Paneles por encima.** Un detalle se abre en el drawer (§4: pie con secundarias a la izquierda, «Cancelar» y la primaria a la derecha) y no corre el contenido ni pierde el scroll.
11. **Lo que se comparte vive en la URL**: la pantalla, la pestaña y la entidad (`#/<pantalla>/<uuid>`, `packages/core/src/deeplink.js`).
12. **Light y dark son dos entregas.** Todo ajuste se revisa en los dos temas.
13. **Movimiento según §9**, con sus tokens (`--dur-1/2/3`). Se anima lo que llega o cambia, nunca lo que solo se vuelve a mostrar, y se respeta «reducir movimiento».
14. **Formularios:** el botón principal no queda gris por datos que faltan; al guardar se valida, el campo con error se marca (`aria-invalid`) con el texto de qué poner, y el foco va al primero (`focusFirstError` en `packages/ui/src/core.js`). Solo se deshabilita mientras guarda, con «Guardando…».

## Lo que no hacemos

Tarjetas dentro de tarjetas, etiquetitas sobre los títulos, gradientes y brillos, íconos en cuadraditos de colores, variantes de un componente por módulo (`.xx-warn`), botones genéricos («Saber más») y títulos vagos.

## Errores típicos del agente

| Lo que hace | Qué hacer |
|---|---|
| Arma un aviso o un botón con clases propias del módulo | Usar el componente compartido de `packages/ui/src/` |
| Pinta la acción principal con un color de marca | Tinta, como dice §8 |
| Botones de 44 px «porque es mobile first» | `--control-h` (V10) |
| Trunca un monto con «…» para que entre | Reubicar o achicar, sin recortar (V13) |
| Estado distinguido solo por color | Ícono o palabra al lado |
| Ajuste solo en light | Los dos temas |
| Opción que desaparece si no hay datos | Deshabilitada con motivo |
