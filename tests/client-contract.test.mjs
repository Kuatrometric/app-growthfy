// Contrato de packages/client: cada dominio (packages/client/src/<dominio>/) tiene real.js (Supabase) y demo.js (base en memoria)
// detrás de la misma interfaz. AGENTS.md: «demoApi devuelve y falla igual que realApi». Acá se vigila lo que se puede sin una base:
//  * las dos implementaciones exportan las mismas funciones;
//  * la demo solo falla con códigos de error que la base también usa (los de las migraciones), así la pantalla los maneja igual.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

globalThis.window ??= { APP_CONFIG: {} };
globalThis.location ??= { search: '?demo', hash: '', pathname: '/' };

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLIENT = path.join(ROOT, 'packages/client/src');
const MIGRATIONS = path.join(ROOT, 'apps/api/supabase/migrations');
/** Dominios que solo existen en la demo (la pantalla tiene demoOnly en packages/core/src/screens.js). */
const DEMO_ONLY = new Set(['bots']);

const domains = readdirSync(CLIENT, { withFileTypes: true }).filter(d => d.isDirectory() && d.name !== 'demo').map(d => d.name).sort();
const read = f => readFileSync(f, 'utf8');
const sqlCodes = new Set(readdirSync(MIGRATIONS).filter(f => f.endsWith('.sql')).flatMap(f => [...read(path.join(MIGRATIONS, f)).matchAll(/errcode\s*=\s*'([0-9A-Z]{5})'/gi)].map(m => m[1])));
// fail() sin código usa 23514 y deny() usa 42501 (packages/client/src/demo/db.js); la RLS y las restricciones de la base los dan sin errcode explícito.
const IMPLICIT = new Set(['23514', '42501', '23505', '23503']);

test('hay dominios en packages/client y cada uno tiene index.js con api()', async () => {
  assert.ok(domains.length > 0);
  for (const d of domains) {
    assert.ok(existsSync(path.join(CLIENT, d, 'index.js')), `${d}/index.js`);
    const mod = await import(pathToFileURL(path.join(CLIENT, d, 'index.js')).href);
    assert.equal(typeof mod.api, 'function', `${d}: api()`);
    // El portal la resuelve async: importa la demo solo en ?demo.
    assert.equal(typeof await mod.api(), 'object', `${d}: api() devuelve la implementación`);
  }
});

for (const d of domains) {
  test(`${d}: real y demo exportan las mismas funciones`, async () => {
    const load = async f => (existsSync(path.join(CLIENT, d, f)) ? import(pathToFileURL(path.join(CLIENT, d, f)).href) : {});
    const { realApi } = await load('real.js'), { demoApi } = await load('demo.js');
    assert.ok(demoApi, `${d}: falta demoApi`);
    if (DEMO_ONLY.has(d)) { assert.equal(realApi, undefined, `${d} es solo de la demo`); return; }
    assert.ok(realApi, `${d}: falta realApi`);
    // Las funciones que empiezan con _ son ayudas internas de una implementación (p. ej. this._refs de la demo), no parte de la interfaz.
    const keys = o => Object.keys(o).filter(k => typeof o[k] === 'function' && !k.startsWith('_')).sort();
    assert.deepEqual(keys(demoApi), keys(realApi), `${d}: las funciones de demo.js tienen que ser las de real.js`);
  });

  test(`${d}: la demo solo usa códigos de error que la base también usa`, () => {
    const src = ['demo.js', 'model.js'].map(f => path.join(CLIENT, d, f)).filter(existsSync).map(read).join('\n');
    const used = [...src.matchAll(/(?:fail\([^;]*?,\s*|code\s*[:=]\s*)'([0-9A-Z]{5})'/g)].map(m => m[1]);
    const unknown = [...new Set(used)].filter(c => !sqlCodes.has(c) && !IMPLICIT.has(c));
    assert.deepEqual(unknown, [], `${d}: códigos que la base nunca devuelve`);
  });
}

test('ninguna app llama a la base directo: todo pasa por packages/client (#8)', () => {
  const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []));
  const bad = ['app', 'portal', 'admin'].flatMap(a => walk(path.join(ROOT, 'apps', a)))
    .filter(f => /\bdb\.(rpc|from)\(/.test(read(f))).map(f => path.relative(ROOT, f));
  assert.deepEqual(bad, [], 'las llamadas a tablas y RPC van en packages/client/src/<dominio>/real.js');
});
