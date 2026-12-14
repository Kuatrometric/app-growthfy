// docs/INVENTARIO.md sale del código (tools/inventario.mjs). Si alguien suma una pantalla, una migración o una función y no lo
// regenera, este test falla: así el mapa que leen los agentes no puede quedar viejo sin que se note.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { collect, render, problems, OUT } from '../tools/inventario.mjs';

const data = await collect();

test('docs/INVENTARIO.md coincide con lo que genera el código', () => {
  assert.equal(readFileSync(OUT, 'utf8'), render(data), 'docs/INVENTARIO.md está desactualizado. Corré: node tools/inventario.mjs');
});

test('sin problemas de consistencia: pantallas con controlador y vista, migraciones con rollback y versiones únicas', () => {
  assert.deepEqual(problems(data), []);
});

test('el inventario ve lo que hay: pantallas, migraciones, funciones, permisos y librerías', () => {
  assert.ok(data.screens.some(s => s.id === 'home'));
  assert.ok(data.migrations.length > 0 && data.migrations[0].file.endsWith('_baseline.sql'));
  assert.ok(data.functions.some(f => f.name === 'mcp'));
  assert.ok(data.permissions.some(p => p.code === 'crm:view'));
  assert.ok(data.cdn.some(c => c.pkg === 'alpinejs'));
});

test('problems() detecta una migración sin rollback, un rollback huérfano y versiones repetidas', () => {
  const fake = {
    screens: [{ id: 'x', module: 'apps/app/features/x/x.js', view: 'apps/app/features/x/x.html', hasModule: false, hasView: true }],
    migrations: [
      { file: '20990101000100_a.sql', base: '20990101000100_a', version: '20990101000100', rollback: false },
      { file: '20990101000100_b.sql', base: '20990101000100_b', version: '20990101000100', rollback: true },
    ],
    orphanRollbacks: ['20990101000200_c_drop.sql'],
  };
  const out = problems(fake);
  assert.equal(out.length, 4, out.join('\n'));
});
