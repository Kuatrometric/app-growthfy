// node --test tests/  — las Edge Functions no tienen copias a mano de packages/: usan apps/api/supabase/functions/_shared/, generado por tools/sync-shared.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from '../tools/site.mjs';
import { SHARED, SHARED_DIR, sharedProblems } from '../tools/sync-shared.mjs';

const ls = dir => readdirSync(path.join(ROOT, dir), { withFileTypes: true });
const packageFiles = pkg => ls(`packages/${pkg}/src`).filter(f => f.isFile() && f.name.endsWith('.js')).map(f => f.name);

test('apps/api/supabase/functions/_shared/ está al día (si falla: node tools/sync-shared.mjs)', () => {
  assert.deepEqual(sharedProblems(), []);
});

test('cada archivo de _shared/ trae el encabezado «generado, no editar»', () => {
  for (const [, file] of SHARED) assert.match(readFileSync(path.join(ROOT, SHARED_DIR, file), 'utf8'), /^\/\/ Generado por tools\/sync-shared\.mjs desde packages\/\S+\. No editar acá/);
});

test('ninguna Edge Function tiene una copia a mano de un archivo de packages/', () => {
  const names = new Set([...packageFiles('core'), ...packageFiles('connectors'), ...packageFiles('mcp')]);
  for (const fn of ls('apps/api/supabase/functions').filter(d => d.isDirectory() && d.name !== '_shared'))
    for (const f of ls(`apps/api/supabase/functions/${fn.name}`).filter(f => f.isFile() && f.name.endsWith('.js')))
      if (names.has(f.name)) {
        // notify.js de la función y packages/core/src/notify.js no son copias: son dos archivos distintos con el mismo nombre
        assert.ok(fn.name === 'notify' && f.name === 'notify.js', `${fn.name}/${f.name} repite un archivo de packages/: importalo desde ../_shared/ (tools/sync-shared.mjs)`);
      }
});

test('todos los imports relativos de las Edge Functions apuntan a un archivo que existe y ninguno sale de apps/api/supabase/functions/', () => {
  const files = [];
  const walk = dir => { for (const e of ls(dir)) e.isDirectory() ? walk(`${dir}/${e.name}`) : /\.(ts|js)$/.test(e.name) && files.push(`${dir}/${e.name}`); };
  walk('apps/api/supabase/functions');
  assert.ok(files.length > 10);
  for (const f of files) for (const m of readFileSync(path.join(ROOT, f), 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"](\.\.?\/[^'"]+)['"]/g)) {
    const target = path.resolve(ROOT, path.dirname(f), m[1]);
    assert.ok(existsSync(target), `${f} importa ${m[1]}, que no existe`);
    assert.ok(path.relative(path.join(ROOT, 'apps/api/supabase/functions'), target).startsWith('..') === false, `${f} importa ${m[1]}, fuera de apps/api/supabase/functions/`);
  }
});

// Hoy tres archivos de core usan una API del navegador, siempre dentro de una función (nunca al importar): bots.js y timer.js leen localStorage
// (demo y cronómetro) y creative.js arma un canvas para achicar imágenes. Están a la vista acá para que no se sumen más sin decidirlo.
const BROWSER_API = new Set(['bots.js', 'creative.js', 'timer.js']);

test('packages/core, packages/connectors y packages/mcp no tocan el DOM ni la red por su cuenta, y tienen package.json con exports', () => {
  for (const pkg of ['core', 'connectors', 'mcp']) {
    const manifest = JSON.parse(readFileSync(path.join(ROOT, `packages/${pkg}/package.json`), 'utf8'));
    assert.equal(manifest.name, `@growthfy/${pkg}`);
    assert.equal(manifest.type, 'module');
    assert.equal(manifest.private, true);
    assert.ok(manifest.exports && Object.keys(manifest.exports).length);
    for (const f of packageFiles(pkg)) {
      const src = readFileSync(path.join(ROOT, `packages/${pkg}/src/${f}`), 'utf8').replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '');
      if (!(pkg === 'core' && BROWSER_API.has(f))) assert.doesNotMatch(src, /\b(document|window|localStorage|sessionStorage)\b\s*[.\[]/, `${pkg}/${f} usa el DOM`);
      assert.doesNotMatch(src, /\bimport\s*\(\s*['"]https?:/, `${pkg}/${f} importa de la red`);
      // los imports son relativos y solo dentro de su paquete (el navegador no tiene import map)
      for (const m of src.matchAll(/from\s+['"]([^'"]+)['"]/g)) assert.ok(m[1].startsWith('./') && existsSync(path.join(ROOT, `packages/${pkg}/src`, m[1])), `${pkg}/${f} importa ${m[1]}`);
    }
  }
});
