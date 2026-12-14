# apps/api

La API de Growthfy: la base (migraciones, rollbacks, tests SQL, RLS y RPC) y las Edge Functions, todo en `supabase/`. Se despliega; no se importa desde otro lado.

- [`supabase/README.md`](supabase/README.md): tabla de migraciones, orden de despliegue y cómo se corren los tests SQL.
- [`supabase/functions/README.md`](supabase/functions/README.md): las Edge Functions, sus secretos y cómo se despliegan.

El CLI de Supabase busca la carpeta `supabase/` en el directorio donde corre, así que se ejecuta desde `apps/api/` (o con `--workdir apps/api` desde la raíz del repo). Los scripts de `package.json` ya lo hacen:

```bash
npm run db:test -w @growthfy/api                                     # migraciones, rollbacks y tests SQL en Postgres embebido
npm run functions:serve -w @growthfy/api -- mcp --no-verify-jwt
npm run functions:deploy -w @growthfy/api -- fx-sync --project-ref <ref> --use-api --no-verify-jwt
```

Las Edge Functions no importan de `packages/`: usan la copia generada en `supabase/functions/_shared/` (`node tools/sync-shared.mjs`).
