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
      name: 'react-agnostico',
      comment: 'packages/react es la base de React y TanStack para cualquier proyecto: solo importa de sí mismo y de librerías de npm (nada de Growthfy).',
      severity: 'error',
      from: { path: '^packages/react/' },
      to: { pathNot: '^(packages/react/|node_modules/)' },
    },
    {
      name: 'client-sin-ui',
      comment: 'packages/client es la API de cualquier interfaz (Alpine o React): importa de sí mismo, de core, de connectors y de npm, nunca de packages/ui. Lo que necesita del entorno se lo inyecta la app con configureClient (runtime.js).',
      severity: 'error',
      from: { path: '^packages/client/' },
      to: { pathNot: '^(packages/(client|core|connectors)/|node_modules/)' },
    },
    {
      name: 'web-sin-alpine',
      comment: 'apps/web no carga el núcleo de Alpine de packages/ui (core.js, alpine.js) ni scroll-fade.js, que recorre el DOM que pinta Alpine. packages/client, los estilos, theme.js y los gráficos SVG (charts.js y motion.js, sin Alpine) sí.',
      severity: 'error',
      from: { path: '^apps/web/' },
      to: { path: '^packages/ui/src/(core|alpine|scroll-fade)\\.js$' },
    },
    {
      name: 'web-capas',
      comment: 'En apps/web las dependencias bajan: app/ compone features/, y features/, components/ y lib/ nunca importan de app/.',
      severity: 'error',
      from: { path: '^apps/web/src/(features|components|lib)/' },
      to: { path: '^apps/web/src/app/' },
    },
    {
      name: 'web-features-separadas',
      comment: 'Una feature de apps/web no importa de otra: lo compartido va a components/ o lib/, o a un paquete.',
      severity: 'error',
      from: { path: '^apps/web/src/features/([^/]+)/', pathNot: TESTS },
      to: { path: '^apps/web/src/features/', pathNot: '^apps/web/src/features/$1/' },
    },
    {
      name: 'web-features-por-index',
      comment: 'Desde afuera, una feature de apps/web se usa por su index.ts, nunca por sus carpetas internas.',
      severity: 'error',
      from: { path: '^apps/web/src/', pathNot: '^apps/web/src/features/' },
      to: { path: '^apps/web/src/features/[^/]+/.+', pathNot: '^apps/web/src/features/[^/]+/index\\.(js|ts)$' },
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
    exclude: { path: '(^|/)node_modules/|^dist/|^apps/web/dist/|^apps/api/supabase/tests/local/' },
    moduleSystems: ['es6'],
    // Los paquetes del monorepo se importan por nombre (@growthfy/react) y resuelven por su campo «exports».
    enhancedResolveOptions: { exportsFields: ['exports'], conditionNames: ['import', 'default'] },
  },
};
