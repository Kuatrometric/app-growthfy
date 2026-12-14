---
name: escribir-copy
description: Escribe el texto que ve quien usa Growthfy, corto, concreto, en voseo y con el glosario de la guía de estilo. Usar cuando se escribe o revisa un texto de interfaz, un error, un aviso, un email, una plantilla de WhatsApp o un texto del portal.
---

# Escribir copy

Esta skill hace UNA cosa: que el texto de la interfaz diga algo concreto en la menor cantidad de palabras. Adaptada de `unllamas/skills`. **En Growthfy manda `docs/STYLE-GUIDE.md` §1** (lenguaje y glosario), que `tests/style.test.mjs` vigila en parte. Para cómo le habla el agente a la persona con la que trabaja, ver `hablar-claro`.

## Postura

Quien usa Growthfy es una agencia en medio del día: quiere cargar horas, facturar o aprobar una pieza. Cada palabra de más compite con eso. El error típico de un modelo es explicar, matizar y resumir lo que ya estaba claro, o traer palabras de otro producto en vez de las de este.

## Reglas duras

1. **El glosario de la guía, sin sinónimos.** «Mensual», no «retainer»; «Sin asignar», no «sin responsable»; «Pagado por cuenta del cliente», no «pass-through»; «Configuración» para la pantalla de `#/agencia`. Si una palabra nueva hace falta, se suma al glosario.
2. **Español rioplatense con voseo**, corto y concreto. En escritorio no se dice «tocá»: «hacé clic» o «elegí».
3. **Una idea por texto.** El título dice qué es; el botón, qué pasa al hacer clic; la descripción, lo que el título no pudo. El subtítulo de una pantalla, en un renglón y hasta 80 caracteres (V28).
4. **Verbos de la guía en los botones.** «Guardar» (editar), «Crear <cosa>» (alta), «Cancelar» (cierra sin guardar), «Cerrar» (solo lectura), «Imprimir / PDF». Nunca «Aceptar» ni «OK».
5. **Los errores dicen qué pasó y qué hacer.** Los de la base ya vienen escritos así («No tenés permiso…»); el texto de la pantalla no los tapa con «Algo salió mal».
6. **Formatos de la guía (§2)**: «2 nov», «12,5 h», «US$ 1.500/mes + US$ 900 única vez», «39,4 %». Para un plazo, la cuenta hecha («Quedan 3 días») junto a la fecha.
7. **Nada de jerga interna en pantalla**: ni nombres de tablas, ni ids, ni `tenant`, ni nombres de permisos. Las palabras de la agencia: cliente, proyecto, pieza, factura.
8. **Señalar no es acusar.** «Factura vencida hace 12 días», no «cliente moroso».
9. **El mismo texto en todos lados.** Si la demo, el portal y la pantalla con sesión muestran lo mismo, el texto sale de un solo lugar (`LABELS` y `PACE_TEXT` en `packages/ui/src/core.js`, `SEV_LABELS` en `apps/app/js/alerts.js`, los modelos de `packages/core/src/`).

### Detalles que delatan descuido

- Concordancia: «1 tarea», «2 tareas». Sin barras de género: «la persona a cargo».
- Los links dicen adónde llevan; nunca «acá» ni un «ver más» suelto.
- Sin «¡Ups!», «Algo salió mal» ni «exitosamente».
- Los estados vacíos orientan y son de tres tipos distintos (nunca hubo, filtro, sin permiso).

## Errores típicos del agente

| Escribe | Mejor |
|---|---|
| «Retainer de Acme» | «Proyecto mensual de Acme» |
| «Tocá para editar» (escritorio) | «Hacé clic para editar», o nada si el botón ya lo dice |
| Botón «Aceptar» | «Guardar» o «Crear cliente» |
| «Error 42501» | «No tenés permiso para editar fees. Pedíselo a quien administra la agencia.» |
| «2026-11-02» | «2 nov» |
| Un texto nuevo para algo que ya tiene etiqueta | Usar la de `packages/ui/src/core.js` |
