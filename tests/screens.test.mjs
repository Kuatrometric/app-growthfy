// El catálogo de pantallas y el menú (packages/core/src/screens.js): lo usan el shell de Alpine y el de React, así que la regla se prueba una vez.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCREENS, navGroups, tabItems, screenByPath, TAB_PRIORITY, webHref } from '../packages/core/src/screens.js';
import { routes } from '../apps/app/js/routes.js';

const only = (...codes) => code => codes.includes(code);
const labels = groups => groups.map(g => g.label + ': ' + g.items.map(i => i.id).join(','));

test('cada pantalla tiene id, label, icon y group; los paths no se repiten', () => {
  const paths = SCREENS.filter(s => s.path).map(s => s.path);
  assert.equal(new Set(paths).size, paths.length);
  for (const s of SCREENS) for (const k of ['id', 'label', 'icon', 'group']) assert.ok(s[k], `${s.id} sin ${k}`);
  assert.equal(screenByPath('gastos').id, 'expenses');
});

test('la app de Alpine usa el mismo catálogo, más sus contadores', () => {
  assert.deepEqual(routes.map(r => r.id), SCREENS.map(s => s.id));
  assert.equal(typeof routes.find(r => r.id === 'crm').badge, 'function');
  assert.equal(routes.find(r => r.id === 'import').dataName, 'importPage');
});

test('navGroups: solo lo que la persona puede abrir, sin lo oculto, lo de desarrollo ni lo que va fuera del menú', () => {
  const g = navGroups(SCREENS, { has: only('gastos:view', 'clientes:view') });
  const ids = g.flatMap(x => x.items.map(i => i.id));
  assert.ok(ids.includes('expenses') && ids.includes('clients') && ids.includes('home'));
  for (const no of ['crm', 'strategy', 'assistant', 'dev', 'invoices']) assert.ok(!ids.includes(no), no);
  assert.ok(navGroups(SCREENS, { has: () => true, isDev: true }).some(x => x.items.some(i => i.id === 'dev')));
});

test('navGroups: Reportes va a Finanzas con finanzas:view y a Clientes sin él', () => {
  assert.match(labels(navGroups(SCREENS, { has: only('finanzas:view') })).join('|'), /Finanzas: [^|]*reports/);
  assert.match(labels(navGroups(SCREENS, { has: only('reportes:view') })).join('|'), /Clientes: [^|]*reports/);
});

test('navGroups: respeta los módulos apagados y deja «Próximamente» al final', () => {
  const off = navGroups(SCREENS, { has: () => true, isOn: s => s.id !== 'expenses' });
  assert.ok(!off.flatMap(x => x.items).some(i => i.id === 'expenses'));
  const soon = navGroups([{ id: 'x', label: 'X', icon: 'i', group: 'A', soon: true }, { id: 'y', label: 'Y', icon: 'i', group: 'B' }], { has: () => false });
  assert.deepEqual(soon.map(x => x.label), ['B', 'Próximamente']);
});

test('tabItems: cuatro accesos, primero los de todos los días y después los que siguen en el menú', () => {
  assert.deepEqual(tabItems(navGroups(SCREENS, { has: () => true })).map(i => i.id), TAB_PRIORITY.slice(0, 4));
  const real = SCREENS.filter(s => !s.demoOnly);   // Bots solo existe en la demo
  assert.deepEqual(tabItems(navGroups(real, { has: only('gastos:view') })).map(i => i.id), ['home', 'expenses']);
});

test('webHref: la dirección de una pantalla que ya vive en apps/web, con la persona de la demo', () => {
  const gastos = SCREENS.find(s => s.id === 'expenses');
  assert.equal(gastos.web, true, 'Gastos ya está en React');
  assert.equal(webHref(gastos), '/web/#/gastos');
  assert.equal(webHref(gastos, { demo: true }), '/web/?demo#/gastos');
  assert.equal(webHref(gastos, { demo: true, persona: 'm3' }), '/web/?demo=m3#/gastos');
  assert.equal(webHref(gastos, { persona: 'm3' }), '/web/#/gastos', 'fuera de la demo no se pasa la persona');
  assert.equal(webHref({ path: 'importar' }, { demo: true, params: { kind: 'time', x: '', y: null } }), '/web/?demo#/importar?kind=time', 'los parámetros vacíos no van');
  for (const s of SCREENS.filter(x => x.web)) assert.ok(s.path, `${s.id} necesita path para tener ruta en React`);
});
