// Reglas de arquitectura de Growthfy (fase 8 de la épica #2). `npm run lint:arch` las verifica y `npm test` también.
// Qué es cada carpeta: AGENTS.md y docs/MODULES.md. Si una regla falla, lo compartido sube a un paquete: no se agrega una excepción.
// Las Edge Functions (.ts, Deno) no las lee dependency-cruiser sin TypeScript: su regla la vigila tests/architecture.test.mjs.
// Los tests pueden cruzar límites a propósito (p. ej. facturación prueba gastos, o un conector contra la copia de _shared).
const TESTS = '\\.test\\.mjs$';

module.exports = {
  forbidden: [
    {
      name: 'core-es-puro',
      comment: 'packages/core son reglas de negocio puras: solo importa de packages/core (sin DOM, red, otras apps ni paquetes).',
      severity: 'error',
      from: { path: '^packages/core/' },
      to: { pathNot: '^packages/core/' },
    },
    {
      name: 'paquetes-sin-apps',
      comment: 'Un paquete nunca importa de una app: lo que necesita, vive en un paquete.',
      severity: 'error',
      from: { path: '^packages/' },
      to: { path: '^apps/' },
    },
    {
      name: 'apps-separadas',
      comment: 'Una app nunca importa de otra (portal, admin, app y api): lo compartido va a packages/.',
      severity: 'error',
      from: { path: '^apps/([^/]+)/', pathNot: TESTS },
      to: { path: '^apps/', pathNot: '^apps/$1/' },
    },
    {
      name: 'pantallas-separadas',
      comment: 'Una pantalla (apps/app/features/<id>/) no importa de otra: lo compartido va a apps/app/js/ o a un paquete.',
      severity: 'error',
      from: { path: '^apps/app/features/([^/]+)/', pathNot: TESTS },
      to: { path: '^apps/app/features/', pathNot: '^apps/app/features/$1/' },
    },
    {
      name: 'edge-functions-con-shared',
      comment: 'Las Edge Functions importan la copia generada _shared/ (tools/sync-shared.mjs), nunca packages/ directo.',
      severity: 'error',
      from: { path: '^apps/api/supabase/functions/' },
      to: { path: '^packages/' },
    },
    {
      name: 'sin-ciclos-en-paquetes',
      comment: 'Sin dependencias circulares dentro de los paquetes.',
      severity: 'error',
      from: { path: '^packages/' },
      to: { circular: true },
    },
    {
      name: 'sin-modulos-inexistentes',
      comment: 'Un import relativo que no resuelve es un archivo movido o borrado.',
      severity: 'error',
      from: {},
      to: { couldNotResolve: true, pathNot: '^(https?:|npm:|jsr:|node:)' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '(^|/)node_modules/|^dist/|^apps/api/supabase/tests/local/' },
    moduleSystems: ['es6'],
  },
};
