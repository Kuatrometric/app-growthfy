// La sesión que packages/client lee con app() fuera de Alpine (apps/web): mismas reglas que los getters del shell (apps/app/js/shell.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sessionView, moduleOn, todayIn } from '../packages/client/src/session/model.js';

const ctx = perms => ({ me: { id: 'm1', name: 'Ana', permissions: perms }, tenant: { id: 't1', name: 'Agencia' } });

test('has y hasAny usan los permisos de la persona (y desconocen los códigos que no existen)', () => {
  const s = sessionView(ctx(['clientes:view']));
  assert.equal(s.has('clientes:view'), true);
  assert.equal(s.has('clientes:manage'), false);
  assert.equal(s.hasAny('finanzas:view', 'clientes:view'), true);
  assert.equal(sessionView(ctx(['no:existe'])).has('no:existe'), false);
});

test('memberTable: tarifas solo con finanzas:view o equipo:manage', () => {
  assert.equal(sessionView(ctx(['clientes:view'])).memberTable, 'member_public');
  assert.equal(sessionView(ctx(['finanzas:view'])).memberTable, 'member');
  assert.equal(sessionView(ctx(['equipo:manage'])).memberTable, 'member');
});

test('hoursOn: Horas encendido salvo que la agencia lo apague', () => {
  assert.equal(sessionView(ctx([])).hoursOn, true);
  assert.equal(sessionView({ ...ctx([]), settings: { enabled_modules: ['clients'] } }).hoursOn, false);
  assert.equal(sessionView({ ...ctx([]), settings: { enabled_modules: ['time'] } }).hoursOn, true);
  assert.equal(moduleOn({ enabled_modules: [] }, 'home'), true);   // los que nunca se apagan
});

test('today sale en la zona de la agencia (la de settings gana a la de la config)', () => {
  assert.match(sessionView(ctx([]), { timezone: 'America/Argentina/Buenos_Aires' }).today, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(todayIn('Zona/Inexistente'), new Date().toISOString().slice(0, 10));
  const s = sessionView({ ...ctx([]), settings: { timezone: 'Pacific/Kiritimati' } }, { timezone: 'Pacific/Pago_Pago' });
  assert.equal(s.today, todayIn('Pacific/Kiritimati'));
});
