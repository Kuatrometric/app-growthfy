// Reglas de arquitectura (.dependency-cruiser.cjs, fase 8 de #2). `npm run lint:arch` las corre sobre el repo; acá se prueba que cada
// regla de verdad falla ante una violación (un repo de juguete con una por regla) y se cubre lo que dependency-cruiser no lee: los
// imports de las Edge Functions en TypeScript (Deno), que solo pueden ir a _shared/, nunca a packages/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readdirSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, 'node_modules/.bin/depcruise');
const CONFIG = path.join(ROOT, '.dependency-cruiser.cjs');
const cruise = cwd => spawnSync(BIN, ['apps', 'packages', '--config', CONFIG, '--output-type', 'err'], { cwd, encoding: 'utf8' });

test('el repo cumple las reglas de arquitectura', { skip: !existsSync(BIN) && 'falta npm install' }, () => {
  const r = cruise(ROOT);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('cada regla falla ante una violación a propósito', { skip: !existsSync(BIN) && 'falta npm install' }, () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'gf-arch-'));
  const put = (f, s) => { mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); writeFileSync(path.join(dir, f), s); };
  try {
    put('package.json', '{"type":"module"}');
    put('packages/core/src/a.js', "import '../../ui/src/x.js';\nexport const a = 1;\n");                 // core-es-puro
    put('packages/ui/src/x.js', "import '../../../apps/app/js/shell.js';\nexport const x = 1;\n");      // paquetes-sin-apps
    put('packages/ui/src/c1.js', "import './c2.js';\nexport const c1 = 1;\n");                          // sin-ciclos-en-paquetes
    put('packages/ui/src/c2.js', "import './c1.js';\nexport const c2 = 1;\n");
    put('apps/app/js/shell.js', 'export const s = 1;\n');
    put('apps/portal/js/main.js', "import '../../app/js/shell.js';\n");                                  // apps-separadas
    put('apps/app/features/a/a.js', "import '../b/b.js';\n");                                            // pantallas-separadas
    put('apps/app/features/b/b.js', "import './no-existe.js';\n");                                       // sin-modulos-inexistentes
    put('apps/app/features/b/b.test.mjs', "import '../a/a.js';\n");                                      // un test sí puede cruzar
    put('apps/api/supabase/functions/f/crypto.js', "import '../../../../../packages/core/src/a.js';\n"); // edge-functions-con-shared
    put('packages/react/src/q.ts', "import '../../core/src/a.js';\nexport const q: number = 1;\n");     // react-agnostico
    put('packages/client/src/x.js', "import '../../ui/src/x.js';\nexport const x = 1;\n");               // client-sin-ui
    put('packages/ui/src/core.js', 'export const core = 1;\n');
    put('apps/web/src/main.tsx', "import '../../../packages/ui/src/core.js';\n");                      // web-sin-alpine
    put('apps/web/src/lib/q.ts', "import '../app/index.tsx';\n");                                       // web-capas
    put('apps/web/src/app/index.tsx', "import '../features/a/api/get.ts';\n");                          // web-features-por-index
    put('apps/web/src/features/a/api/get.ts', "import '../../b/index.ts';\n");                          // web-features-separadas
    put('apps/web/src/features/b/index.ts', 'export const b: number = 1;\n');
    const r = cruise(dir), out = r.stdout + r.stderr;
    assert.notEqual(r.status, 0, 'tiene que fallar');
    for (const rule of ['core-es-puro', 'paquetes-sin-apps', 'apps-separadas', 'pantallas-separadas', 'edge-functions-con-shared', 'sin-ciclos-en-paquetes', 'sin-modulos-inexistentes',
      'react-agnostico', 'client-sin-ui', 'web-sin-alpine', 'web-capas', 'web-features-separadas', 'web-features-por-index'])
      assert.match(out, new RegExp(`\\b${rule}\\b`), `${rule} no se disparó:\n${out}`);
    assert.doesNotMatch(out, /b\.test\.mjs/, 'los tests pueden cruzar pantallas');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('packages/client no lee el entorno del navegador: lo recibe con configureClient', () => {
  const CLIENT = path.join(ROOT, 'packages/client/src');
  const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.js$/.test(e.name) ? [path.join(d, e.name)] : []));
  const bad = [];
  for (const f of walk(CLIENT)) {
    read(f).split('\n').forEach((line, i) => {
      const code = /^\s*\*/.test(line) ? '' : line.replace(/\/\*.*?\*\//g, '').replace(/\/\/.*$/, '');   // sin comentarios
      if (/\b(window|location|Alpine)\b/.test(code)) bad.push(`${path.relative(ROOT, f)}:${i + 1}: ${line.trim()}`);
    });
  }
  assert.deepEqual(bad, [], 'usá runtime.js (configureClient) en vez de leer el navegador');
});

test('las Edge Functions (TypeScript) importan _shared/, nunca packages/ ni otra app', () => {
  const FN = path.join(ROOT, 'apps/api/supabase/functions');
  const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.(ts|js)$/.test(e.name) ? [path.join(d, e.name)] : []));
  const bad = [];
  for (const f of walk(FN)) {
    for (const m of read(f).matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
      const spec = m[1];
      if (!spec.startsWith('.')) continue;   // https:, npm:, jsr: (Deno)
      const target = path.relative(ROOT, path.resolve(path.dirname(f), spec)).split(path.sep).join('/');
      if (!target.startsWith('apps/api/supabase/functions/')) bad.push(`${path.relative(ROOT, f)} → ${spec}`);
    }
  }
  assert.deepEqual(bad, []);
});

function read(f) { return readFileSync(f, 'utf8'); }
