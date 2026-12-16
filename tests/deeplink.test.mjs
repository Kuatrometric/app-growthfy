// Links directos «#/<pantalla>/<uuid>» (los arman los avisos de Growthfy Watch): el parser, que el shell abra la entidad con el método del
// módulo y limpie el hash, y que cada ruta que arma la base exista como pantalla.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { routes } from '../apps/app/js/routes.js';
import { deepLink } from '../packages/core/src/deeplink.js';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const ID = '0b6c1c9e-1111-4222-8333-944455556666';

test('deepLink: solo «#/<pantalla>/<uuid>»', () => {
  assert.deepEqual(deepLink('#/tareas/' + ID), { path: 'tareas', id: ID });
  assert.deepEqual(deepLink('#/contenidos/' + ID.toUpperCase()), { path: 'contenidos', id: ID });
  assert.deepEqual(deepLink('#/facturacion/' + ID + '?x=1'), { path: 'facturacion', id: ID });
  for (const h of ['', '#/tareas', '#/tareas/', '#/tareas/123', '#/tareas/' + ID + '/otra', '#//' + ID, 'tareas']) assert.equal(deepLink(h), null, h);
});

test('el shell abre la entidad con el método del módulo (TARGETS de packages/client/src/alerts/model.js) y deja el hash en la pantalla', () => {
  const sh = read('apps/app/js/shell.js');
  assert.match(read('packages/client/src/alerts/model.js'), /export const TARGETS = \{/);
  assert.match(sh, /import \{ TARGETS \} from '\.\/alerts\.js';/);
  assert.match(sh, /this\.page = next;\s+if \(this\.view === 'app'\) this\.openPage\(\);/);
  assert.match(sh, /await this\.readyView\(id\).*location\.hash !== hash/);
  assert.match(sh, /history\.replaceState\(null, '', '#\/' \+ m\.path\)/);
  assert.match(sh, /instanceOf\(id\)\?\.\[target\.method\]\?\.\(link\.id\)/);
});

test('cada ruta que arman los webhooks es una pantalla de la app con su método para abrir la entidad', () => {
  const paths = new Map(routes.map(r => [r.path, r.id]));
  const sql = read('apps/api/supabase/migrations/20261207000100_webhooks.sql');
  const used = [...new Set([...sql.matchAll(/'#\/([a-z-]+)/g)].map(x => x[1]))].sort();
  assert.deepEqual(used, ['conexiones', 'contenidos', 'dev', 'facturacion', 'tareas']);
  for (const p of used) assert.ok(paths.has(p), 'no existe la pantalla #/' + p);
  const alerts = read('packages/client/src/alerts/model.js');
  for (const [p, method] of [['tareas', 'openTask'], ['contenidos', 'openItem'], ['facturacion', 'openInvoice']]) {
    assert.match(alerts, new RegExp(`module: '${paths.get(p)}', method: '${method}'`));
    assert.match(read(`apps/app/features/${paths.get(p)}/${paths.get(p)}.js`), new RegExp(`async ${method}\\(`));
  }
});

// El editor de Estrategia vive en «#/estrategia/<cliente>» (openStrategy lo escribe así). En producción el id es un UUID: si Estrategia no
// tuviera su método en TARGETS, el shell limpiaba el hash a «#/estrategia» sin abrir nada (al recargar o con un link pegado).
test('«#/estrategia/<uuid>» abre el editor de ese cliente: Estrategia tiene su método en TARGETS', () => {
  assert.deepEqual(deepLink('#/estrategia/' + ID), { path: 'estrategia', id: ID });
  assert.match(read('packages/client/src/alerts/model.js'), /strategy: \{ module: 'strategy', method: 'openStrategy'/);
  const st = read('apps/app/features/strategy/strategy.js');
  assert.match(st, /async openStrategy\(/);
  assert.match(st, /history\.replaceState\(null, '', '#\/estrategia\/' \+ encodeURIComponent\(client_id\)\)/);
  assert.match(st, /addEventListener\('hashchange'/, 'con la pantalla abierta, un hash nuevo (ids de la demo) también abre el editor');
});

test('openParam: «#/<pantalla>?open=<id>» (lo arma React para abrir una entidad en Alpine)', async () => {
  const { openParam } = await import('../packages/core/src/deeplink.js');
  assert.deepEqual(openParam('#/tareas?open=t12'), { path: 'tareas', id: 't12' });
  assert.deepEqual(openParam('#/bots?x=1&open=bot-ana'), { path: 'bots', id: 'bot-ana' });
  for (const h of ['', '#/tareas', '#/tareas?open=', '#/tareas?open=a%20b', '#/tareas/x?open=t1', '#/?open=t1']) assert.equal(openParam(h), null, h);
});

test('actionParam: «#/<pantalla>?do=<método>» solo con los métodos permitidos', async () => {
  const { actionParam } = await import('../packages/core/src/deeplink.js');
  assert.deepEqual(actionParam('#/proyectos?do=openCreate&client_id=c1', 'projects'), { path: 'proyectos', method: 'openCreate', args: { client_id: 'c1' } });
  assert.deepEqual(actionParam('#/horas?do=openTeam&range=last30', 'time'), { path: 'horas', method: 'openTeam', args: { range: 'last30' } });
  assert.equal(actionParam('#/proyectos?do=remove', 'projects'), null);
  assert.equal(actionParam('#/gastos?do=openCreate', 'expenses'), null);
  assert.equal(actionParam('#/proyectos', 'projects'), null);
});
