// Copia a apps/api/supabase/functions/_shared/ los archivos de packages/ que usan las Edge Functions.
// Deno (Supabase) empaqueta cada función con lo que está dentro de apps/api/supabase/functions/, así que no puede importar de packages/: la copia es
// GENERADA acá, con un encabezado «no editar», y un test de Node (tests/shared.test.mjs) falla si quedó vieja.
//
//   node tools/sync-shared.mjs           escribe la copia
//   node tools/sync-shared.mjs --check   no escribe: sale con error si la copia está vieja (lo mismo que el test)
//
// Las copias usan solo imports relativos entre ellas (./search-console.js, ./connections.js…): por eso se copian todas juntas a la misma carpeta.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SHARED_DIR = 'apps/api/supabase/functions/_shared';

/** Qué se copia: [paquete, archivo]. Agregar acá lo que necesite una Edge Function y después correr este script. */
export const SHARED = [
  ['connectors', 'connections.js'],
  ['connectors', 'ga4.js'],
  ['connectors', 'google-ads.js'],
  ['connectors', 'mcp-client.js'],
  ['connectors', 'meta-ads.js'],
  ['connectors', 'search-console.js'],
  ['core', 'arca.js'],
  ['mcp', 'handler.js'],
];

const header = source => `// Generado por tools/sync-shared.mjs desde ${source}. No editar acá: se edita el original y se corre \`node tools/sync-shared.mjs\`.\n`;

/** El contenido que tiene que tener cada archivo de _shared/, por nombre. */
export function expectedShared() {
  const out = new Map();
  for (const [pkg, file] of SHARED) {
    const source = `packages/${pkg}/src/${file}`;
    out.set(file, header(source) + readFileSync(path.join(ROOT, source), 'utf8'));
  }
  return out;
}

/** Diferencias entre _shared/ y lo esperado: [] si está al día. */
export function sharedProblems() {
  const problems = [];
  const expected = expectedShared();
  for (const [file, text] of expected) {
    const target = path.join(ROOT, SHARED_DIR, file);
    if (!existsSync(target)) problems.push(`falta ${SHARED_DIR}/${file}`);
    else if (readFileSync(target, 'utf8') !== text) problems.push(`${SHARED_DIR}/${file} está viejo`);
  }
  const dir = path.join(ROOT, SHARED_DIR);
  if (existsSync(dir)) for (const f of readdirSync(dir)) if (!expected.has(f)) problems.push(`${SHARED_DIR}/${f} no está en SHARED de tools/sync-shared.mjs`);
  return problems;
}

export function writeShared() {
  mkdirSync(path.join(ROOT, SHARED_DIR), { recursive: true });
  for (const [file, text] of expectedShared()) writeFileSync(path.join(ROOT, SHARED_DIR, file), text);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--check')) {
    const problems = sharedProblems();
    if (problems.length) { console.error(problems.join('\n') + '\nCorré: node tools/sync-shared.mjs'); process.exit(1); }
    console.log(`${SHARED_DIR}/ al día (${SHARED.length} archivos)`);
  } else {
    writeShared();
    console.log(`${SHARED_DIR}/ actualizado (${SHARED.length} archivos)`);
  }
}
