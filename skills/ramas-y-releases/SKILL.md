---
name: ramas-y-releases
description: Lleva cada cambio de Growthfy por una rama propia y un PR a main, en Conventional Commits y sin mergear ni publicar sin pedido. Usar cuando hay que crear una rama, commitear, abrir o mergear un PR o publicar.
---

# Ramas y releases

Esta skill hace UNA cosa: que cada cambio entre a `main` por la puerta correcta. Adaptada de `unllamas/skills`: Growthfy trabaja solo con `main`, sin `dev` ni back merge. Para qué significa «terminado», ver `cerrar-el-ciclo`.

## Postura

`main` es la rama que se publica (Vercel arma `dist/` con `node tools/build.mjs`). Lo que entra ahí es lo que ve la gente, y un cambio de base que entra sin su migración aplicada rompe la app con sesión. Para el agente, el punto crítico es el merge: puede equivocarse de alcance y no sabe qué espera cada persona. **El merge lo decide una persona.**

## Reglas duras

1. **Nunca se pushea directo a `main`.** Todo entra por PR, con squash: el título del PR es el commit que queda (`fix(security): … (#20)`).
2. **La rama sale de `origin/main` al día:** `git fetch origin && git switch -c <tipo>/<tema> origin/main`. En un worktree de T3 Code, la rama del worktree es la de la tarea.
3. **La tarea termina en un PR, sin esperar que te lo pidan.** Lo siguiente que se pida en la misma conversación va a la misma rama y al mismo PR.
4. **No se mergea sin un pedido explícito**, y solo lo que se nombró. Que la CI esté en verde no es permiso.
5. **Nunca `--admin`, auto-merge, `--no-verify` ni force push** a `main`.
6. **Antes de mergear, la CI entera en verde** (`.github/workflows/ci.yml`: tests de Node, build, tests SQL con rollbacks, publicación e imágenes simuladas) y la rama al día con `main`.
7. **Un PR con migraciones lo dice en el cuerpo**: qué migraciones y Edge Functions hay que aplicar o desplegar, y en qué orden. Mergear no las aplica en Supabase.

## Mensajes de commit y títulos de PR

[Conventional Commits](https://www.conventionalcommits.org/es/v1.0.0/): `<tipo>(<ámbito>): <descripción>`.

- **Tipo y ámbito en inglés; descripción y cuerpo en español**, en minúscula y sin punto final: `feat(demo): invitar a agendar por WhatsApp después de diez clics`.
- **El ámbito es el área**: el módulo (`tasks`, `invoices`), `demo`, `meta`, `creative-studio`, `security`, `docs`, `ci`. Se omite si cruza todo.
- **Tipos**: `feat`, `fix`, `docs` (documentación, skills, `AGENTS.md`), `refactor`, `perf`, `test`, `build`, `ci`, `style` (formato del código) y `chore`.
- **Lo que rompe un contrato** (una ruta, un permiso, un campo del MCP o de un webhook) lleva `!` y un pie `BREAKING CHANGE:`.
- Las ramas `pr-assets/*` solo guardan capturas de los PR: Vercel no las despliega (`vercel.json`).

## Trabajo de todos los días

```bash
git fetch origin
git switch -c feat/mi-cambio origin/main
# … commits …
git fetch origin && git rebase origin/main
git push -u origin feat/mi-cambio
gh pr create --base main --title "feat(tasks): …" --body-file <archivo>
```

Antes de abrir el PR, revisá tu propio diff con `git diff origin/main...HEAD`: solo lo de la tarea, sin secretos. Después del rebase, si cambiaron `AGENTS.md` o `skills/`, leelos: puede haber una regla nueva.

## Errores típicos del agente

| Lo que hace | Qué hacer |
|---|---|
| Mergea porque la CI está verde | Esperar el pedido explícito |
| Crea la rama desde un `main` local viejo | `git switch -c … origin/main` después de `fetch` |
| PR con migraciones sin decir qué aplicar | Listar migraciones y funciones en el cuerpo |
| Título de PR «Update files» | `fix(tasks): el panel no guardaba la revisión` |
| Descripción del commit en inglés | Tipo en inglés, descripción en español |
| Cierra con «espero a que termine la CI» | Seguirla y hacer el paso siguiente |
