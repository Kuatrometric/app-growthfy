// Inventario de Growthfy generado desde el código: pantallas, lógica pura, migraciones, Edge Functions, tests, permisos y librerías externas.
// Es el mapa que leen los agentes antes de afirmar algo sobre el proyecto (AGENTS.md). Como sale del código, no se desactualiza a mano:
// `npm test` falla (tests/inventario.test.mjs) si docs/INVENTARIO.md no coincide con lo que genera este script.
//
//   node tools/inventario.mjs           → reescribe docs/INVENTARIO.md
//   node tools/inventario.mjs --check   → sale con 1 si docs/INVENTARIO.md está desactualizado o si hay problemas de consistencia
//
// Sin dependencias y sin fechas en la salida: el mismo código produce siempre el mismo archivo.
import { readFileSync, readdirSync, existsSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const OUT = path.join(ROOT, 'docs', 'INVENTARIO.md');

const read = rel => readFileSync(path.join(ROOT, rel), 'utf8');
const exists = rel => existsSync(path.join(ROOT, rel));
const list = (rel, filter = () => true) => (exists(rel) ? readdirSync(path.join(ROOT, rel)).filter(filter).sort() : []);
const isDir = rel => exists(rel) && statSync(path.join(ROOT, rel)).isDirectory();
const cell = s => String(s ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
const yes = ok => (ok ? '✓' : '—');

/** Primera línea de comentario del archivo (`//` o `--`), sin el prefijo «Growthfy · », recortada a una frase corta. */
function summary(rel, marker) {
  const lines = read(rel).split('\n').slice(0, 25);
  const line = lines.find(l => l.trim().startsWith(marker));
  if (!line) return '';
  let s = line.trim().slice(marker.length).trim().replace(/^Growthfy\s*·\s*/i, '');
  if (s.length > 140) s = s.slice(0, s.lastIndexOf(' ', 137)) + '…';
  return s;
}

const DOCS = ['README.md', 'apps/api/supabase/README.md', 'apps/api/supabase/functions/README.md', ...list('docs', f => f.endsWith('.md') && f !== 'INVENTARIO.md').map(f => 'docs/' + f)];

export async function collect() {
  const { routes } = await import(pathToFileURL(path.join(ROOT, 'apps/app/js/routes.js')).href);
  const { CATALOG } = await import(pathToFileURL(path.join(ROOT, 'packages/core/src/rbac.js')).href);

  const screens = routes.map(r => ({
    ...r,
    module: `apps/app/features/${r.id}/${r.id}.js`, view: `apps/app/features/${r.id}/${r.id}.html`,
    hasModule: exists(`apps/app/features/${r.id}/${r.id}.js`), hasView: exists(`apps/app/features/${r.id}/${r.id}.html`),
  }));

  const migrations = list('apps/api/supabase/migrations', f => f.endsWith('.sql')).map(f => {
    const base = f.replace(/\.sql$/, '');
    return {
      file: f, base, version: base.split('_')[0], name: base.slice(base.indexOf('_') + 1),
      rollback: exists(`apps/api/supabase/rollback/${base}_drop.sql`),
      inSupabaseReadme: read('apps/api/supabase/README.md').includes(base),
      summary: summary(`apps/api/supabase/migrations/${f}`, '--'),
    };
  });
  const migrationBases = new Set(migrations.map(m => m.base));
  const orphanRollbacks = list('apps/api/supabase/rollback', f => f.endsWith('.sql')).filter(f => !migrationBases.has(f.replace(/_drop\.sql$/, '')));

  const fnReadme = read('apps/api/supabase/functions/README.md');
  const functions = list('apps/api/supabase/functions', f => isDir('apps/api/supabase/functions/' + f) && f !== '_shared').map(name => {
    const files = list('apps/api/supabase/functions/' + name, f => !f.startsWith('.'));
    // Lo que la función importa de apps/api/supabase/functions/_shared/ (la copia generada por tools/sync-shared.mjs) y los archivos propios que repiten
    // el nombre de uno de packages/ (no son copias: son otro archivo, p. ej. notify.js).
    const shared = [...new Set(files.filter(f => /\.(js|ts)$/.test(f)).flatMap(f => [...read(`apps/api/supabase/functions/${name}/${f}`).matchAll(/from '\.\.\/_shared\/([\w-]+\.js)'/g)].map(m => m[1])))].sort();
    const copies = files.filter(f => f.endsWith('.js') && (exists('packages/core/src/' + f) || exists('packages/connectors/src/' + f) || exists('packages/mcp/src/' + f))).map(f => ({ file: f }));
    return { name, files, shared, copies, inReadme: fnReadme.includes('`' + name + '`') || fnReadme.includes(name + '/'), summary: summary(`apps/api/supabase/functions/${name}/index.ts`, '//') };
  });

  const pkgFiles = (pkg, ext = '.js') => list(`packages/${pkg}/src`, f => f.endsWith(ext)).map(f => ({ file: `packages/${pkg}/src/${f}`, summary: summary(`packages/${pkg}/src/${f}`, '//') }));
  const dataFiles = pkgFiles('core'), connectorFiles = pkgFiles('connectors'), mcpFiles = pkgFiles('mcp'), reactFiles = pkgFiles('react', '.ts');
  // apps/web (React y TanStack, con build de Vite): sus features y las librerías de npm que carga el navegador (docs/REACT.md).
  const webPkg = exists('apps/web/package.json') ? JSON.parse(read('apps/web/package.json')) : { dependencies: {}, devDependencies: {} };
  const web = {
    features: list('apps/web/src/features', f => isDir(`apps/web/src/features/${f}`)),
    npm: [...Object.entries(webPkg.dependencies || {}).map(([pkg, version]) => ({ pkg, version, dev: false })),
      ...Object.entries(webPkg.devDependencies || {}).map(([pkg, version]) => ({ pkg, version, dev: true }))].filter(x => !x.pkg.startsWith('@growthfy/')),
  };
  const sharedFiles = list('apps/api/supabase/functions/_shared', f => f.endsWith('.js'));

  const tests = {
    node: list('tests', f => /\.test\.(mjs|ts)$/.test(f)),
    features: list('apps/app/features', f => statSync(path.join(ROOT, 'apps/app/features', f)).isDirectory()).flatMap(id => list(`apps/app/features/${id}`, f => f.endsWith('.test.mjs')).map(f => `${id}/${f}`)),
    browser: list('tests', f => f.endsWith('-browser.js')),
    sql: list('apps/api/supabase/tests', f => f.endsWith('.test.sql')),
    local: list('apps/api/supabase/tests/local', f => f.endsWith('.mjs')),
  };

  // Librerías por CDN: en las páginas (con o sin SRI) y en los módulos JS (import dinámico, sin SRI posible).
  const cdn = new Map();
  const addCdn = (url, where, sri) => {
    const m = url.match(/cdn\.jsdelivr\.net\/npm\/((?:@[^/@]+\/)?[^/@]+)@([^/]+)/);
    if (!m) return;
    const key = `${m[1]}@${m[2]}`;
    const prev = cdn.get(key) || { pkg: m[1], version: m[2], where: new Set(), sri: new Set() };
    prev.where.add(where); prev.sri.add(sri ? 'sí' : 'no');
    cdn.set(key, prev);
  };
  for (const page of ['apps/app/index.html', 'apps/app/privacidad.html', 'apps/portal/portal.html', 'apps/admin/admin.html']) {
    for (const [tag] of read(page).matchAll(/<(?:script|link)\b[^>]*>/gi)) {
      const url = tag.match(/(?:src|href)="([^"]+)"/)?.[1];
      if (url) addCdn(url, page, /\bintegrity=/.test(tag));
    }
  }
  const walk = rel => list(rel).flatMap(f => (isDir(`${rel}/${f}`) ? walk(`${rel}/${f}`) : f.endsWith('.js') ? [`${rel}/${f}`] : []));
  for (const file of ['apps/app/js', 'apps/portal/js', 'apps/admin/js', 'packages/ui/src', 'packages/client/src'].flatMap(walk)) for (const [url] of read(file).matchAll(/https:\/\/cdn\.jsdelivr\.net\/npm\/[^'"`\s)]+/g)) addCdn(url, file, false);

  const docs = DOCS.filter(exists).map(rel => ({ file: rel, title: (read(rel).match(/^#\s+(.+)$/m) || [])[1] || '' }));
  const skills = list('skills', f => exists(`skills/${f}/SKILL.md`));

  return { screens, migrations, orphanRollbacks, functions, dataFiles, connectorFiles, mcpFiles, reactFiles, web, sharedFiles, tests, cdn: [...cdn.values()], permissions: CATALOG, docs, skills };
}

/** Problemas de consistencia que hacen fallar `--check` (y npm test). Lo que solo falta documentar no es un problema: va como hueco. */
export function problems(d) {
  const out = [];
  for (const s of d.screens) {
    if (!s.hasModule) out.push(`La pantalla «${s.id}» no tiene ${s.module}`);
    if (!s.hasView) out.push(`La pantalla «${s.id}» no tiene ${s.view}`);
  }
  for (const m of d.migrations) {
    if (!/^\d{14}_[a-z0-9_]+\.sql$/.test(m.file)) out.push(`Nombre de migración fuera del formato AAAAMMDDNNNNNN_nombre.sql: ${m.file}`);
    if (!m.rollback) out.push(`La migración ${m.file} no tiene apps/api/supabase/rollback/${m.base}_drop.sql`);
  }
  for (const f of d.orphanRollbacks) out.push(`El rollback ${f} no tiene migración`);
  const versions = d.migrations.map(m => m.version);
  for (const v of new Set(versions)) if (versions.filter(x => x === v).length > 1) out.push(`Dos migraciones con la misma versión ${v}`);
  return out;
}

export function render(d) {
  const L = [];
  const p = (...lines) => L.push(...lines);
  const flags = s => [s.demoOnly && 'solo demo', s.devOnly && 'solo desarrollo', s.hidden && 'oculta en el menú', s.menu === false && `dentro de «${s.parent}»`, s.alwaysOn && 'siempre activa'].filter(Boolean).join(', ');
  const perm = s => (s.permission === null || s.permission === undefined ? '—' : Array.isArray(s.permission) ? s.permission.map(x => '`' + x + '`').join(' o ') : '`' + s.permission + '`');

  p('# Inventario de Growthfy (generado desde el código)', '',
    '> **No se edita a mano.** Lo genera `node tools/inventario.mjs` leyendo el código, y `npm test` falla si quedó viejo.',
    '> Es un mapa para ubicarse: la verdad está en los archivos que cita. Las reglas para usarlo están en [AGENTS.md](../AGENTS.md).', '');

  const issues = problems(d);
  p('## Consistencia', '');
  if (issues.length) p(...issues.map(i => '- ✗ ' + i)); else p('- ✓ Cada pantalla tiene su controlador y su vista, y cada migración su rollback, sin versiones repetidas.');
  p('');

  const noReadme = d.migrations.filter(m => !m.inSupabaseReadme);
  const noFnReadme = d.functions.filter(f => !f.inReadme);
  p('## Huecos de documentación', '',
    'Lo que existe en el código y la documentación de referencia todavía no menciona. Se cierra actualizando el documento, no el código.', '');
  p(`- Migraciones que no figuran en la tabla de \`apps/api/supabase/README.md\`: **${noReadme.length} de ${d.migrations.length}**${noReadme.length ? ': ' + noReadme.map(m => '`' + m.base + '`').join(', ') : ''}.`);
  p(`- Edge Functions que no figuran en \`apps/api/supabase/functions/README.md\`: **${noFnReadme.length} de ${d.functions.length}**${noFnReadme.length ? ': ' + noFnReadme.map(f => '`' + f.name + '`').join(', ') : ''}.`);
  p('');

  p(`## Pantallas (${d.screens.length}, \`packages/core/src/screens.js\`)`, '', '| id | Ruta | Nombre | Grupo | Permiso para verla | Notas |', '|---|---|---|---|---|---|');
  for (const s of d.screens) p(`| \`${s.id}\` | ${s.path ? '`#/' + s.path + '`' : '—'} | ${cell(s.label)} | ${typeof s.group === 'function' ? 'según permisos' : cell(s.group)} | ${perm(s)} | ${cell(flags(s))} |`);
  p('', 'Cada pantalla es una carpeta `apps/app/features/<id>/`: `<id>.js` (realApi + demoApi + componente), `<id>.html` (la vista), y si los tiene `<id>.css` y sus tests `*.test.mjs`. Páginas aparte: `apps/portal/portal.html` (`apps/portal/js/`), `apps/admin/admin.html` (`apps/admin/js/`), `apps/app/privacidad.html`.', '');

  p(`## Lógica pura (${d.dataFiles.length}, \`packages/core/src/\`)`, '', '| Archivo | Qué dice su encabezado |', '|---|---|');
  for (const f of d.dataFiles) p(`| \`${f.file}\` | ${cell(f.summary) || '—'} |`);
  p('');

  p(`## Conectores (${d.connectorFiles.length}, \`packages/connectors/src/\`)`, '', '| Archivo | Qué dice su encabezado |', '|---|---|');
  for (const f of d.connectorFiles) p(`| \`${f.file}\` | ${cell(f.summary) || '—'} |`);
  p('');

  p(`## Servidor MCP (${d.mcpFiles.length}, \`packages/mcp/src/\`)`, '', '| Archivo | Qué dice su encabezado |', '|---|---|');
  for (const f of d.mcpFiles) p(`| \`${f.file}\` | ${cell(f.summary) || '—'} |`);
  p('', `Las Edge Functions no importan de \`packages/\`: usan la copia generada en \`apps/api/supabase/functions/_shared/\` (${d.sharedFiles.length} archivos, \`node tools/sync-shared.mjs\`; \`npm test\` falla si quedó vieja).`, '');

  p(`## React y TanStack (\`apps/web/\` y \`packages/react/\`)`, '',
    `\`apps/web\` se arma con Vite y se publica en \`/web/\`. Features (${d.web.features.length}, \`apps/web/src/features/\`): ${d.web.features.map(f => '`' + f + '`').join(', ') || '—'}. Cómo se suma una: \`docs/REACT.md\`.`, '',
    '| Archivo de `packages/react/src/` (TypeScript, agnóstico del proyecto) | Qué dice su encabezado |', '|---|---|');
  for (const f of d.reactFiles) p(`| \`${f.file}\` | ${cell(f.summary) || '—'} |`);
  p('', '| Librería de npm (`apps/web/package.json`) | Versión | Uso |', '|---|---|---|');
  for (const x of d.web.npm) p(`| \`${x.pkg}\` | ${x.version} | ${x.dev ? 'build' : 'navegador'} |`);
  p('');

  p(`## Migraciones (${d.migrations.length}, \`apps/api/supabase/migrations/\`)`, '',
    `Se aplican en orden de nombre. Última versión: \`${d.migrations.at(-1)?.version ?? '—'}\`; una migración nueva va **después** de esa.`, '',
    '| Versión | Nombre | Rollback | En `apps/api/supabase/README.md` | Qué dice su encabezado |', '|---|---|---|---|---|');
  for (const m of d.migrations) p(`| ${m.version} | \`${m.name}\` | ${yes(m.rollback)} | ${yes(m.inSupabaseReadme)} | ${cell(m.summary) || '—'} |`);
  p('');

  p(`## Edge Functions (${d.functions.length}, \`apps/api/supabase/functions/\`)`, '', '| Función | Archivos | Usa de `_shared/` | Mismo nombre que un archivo de `packages/` | En su README | Qué dice su encabezado |', '|---|---|---|---|---|---|');
  for (const f of d.functions) p(`| \`${f.name}\` | ${f.files.map(x => '`' + x + '`').join(', ')} | ${f.shared.length ? f.shared.map(x => '`' + x + '`').join(', ') : '—'} | ${f.copies.length ? f.copies.map(c => c.file + ' (otro archivo)').join(', ') : '—'} | ${yes(f.inReadme)} | ${cell(f.summary) || '—'} |`);
  p('');

  p('## Tests', '',
    `- Node: **${d.tests.node.length}** archivos transversales \`tests/*.test.{mjs,ts}\` y **${d.tests.features.length}** junto a su pantalla \`apps/app/features/<id>/*.test.mjs\`, más \`tests/smoke.mjs\` (los corre \`npm test\`).`,
    `- Navegador: **${d.tests.browser.length}** recorridos \`tests/*-browser.js\` (${d.tests.browser.map(f => '`' + f + '`').join(', ')}).`,
    `- SQL: **${d.tests.sql.length}** archivos \`apps/api/supabase/tests/*.test.sql\` sobre Postgres embebido (\`cd apps/api/supabase/tests/local && npm install && npm test\`).`,
    `- De punta a punta con Postgres local: ${d.tests.local.map(f => '`' + f + '`').join(', ')}.`, '');

  p(`## Permisos (${d.permissions.length}, \`packages/core/src/rbac.js\` → \`CATALOG\`, igual a \`public.rbac_permission\`)`, '', '| Código | Qué permite |', '|---|---|');
  for (const c of d.permissions) p(`| \`${c.code}\` | ${cell(c.label)} |`);
  p('');

  p('## Librerías externas (CDN)', '', '| Paquete | Versión | Dónde | Con SRI |', '|---|---|---|---|');
  for (const c of d.cdn.sort((a, b) => a.pkg.localeCompare(b.pkg))) p(`| \`${c.pkg}\` | ${c.version} | ${[...c.where].sort().map(w => '`' + w + '`').join(', ')} | ${[...c.sri].sort().join(' / ')} |`);
  p('');

  p('## Documentación de referencia', '', '| Archivo | Título |', '|---|---|');
  for (const doc of d.docs) p(`| \`${doc.file}\` | ${cell(doc.title)} |`);
  p('');

  p(`## Skills (${d.skills.length}, \`skills/\`)`, '', d.skills.map(s => '`' + s + '`').join(', ') || '—', '');
  return L.join('\n');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const data = await collect();
  const text = render(data);
  if (process.argv.includes('--check')) {
    const current = exists('docs/INVENTARIO.md') ? read('docs/INVENTARIO.md') : '';
    const issues = problems(data);
    issues.forEach(i => console.error('✗ ' + i));
    if (current !== text) console.error('docs/INVENTARIO.md está desactualizado. Corré: node tools/inventario.mjs');
    process.exit(current === text && !issues.length ? 0 : 1);
  }
  writeFileSync(OUT, text);
  console.log(`docs/INVENTARIO.md listo (${data.screens.length} pantallas, ${data.migrations.length} migraciones, ${data.functions.length} funciones)`);
}
