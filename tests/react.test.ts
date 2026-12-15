// node --test tests/  — packages/react, la base de React y TanStack (docs/REACT.md). Corre en Node sin DOM ni compilar: el paquete no usa JSX y Node borra los tipos (type stripping).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToString } from 'react-dom/server';
import { createRootRouteWithContext, createRoute } from '@tanstack/react-router';
import {
  createQueryClient, createQueryKeys, isPermanentError, retryTransient, QUERY_DEFAULTS,
  createAppRouter, resolveHistory, HISTORIES, allows, AppProvider, Can, shortcutBlocked, isSubmitShortcut, routeSearch, parseRouteSearch, readStored, writeStored, type AppRouterContext,
} from '../packages/react/src/index.ts';

test('createQueryKeys arma claves jerárquicas para invalidar de lo general a lo particular', () => {
  const k = createQueryKeys('clients');
  assert.deepEqual(k.all, ['clients']);
  assert.deepEqual(k.lists(), ['clients', 'list']);
  assert.deepEqual(k.list({ q: 'acme' }), ['clients', 'list', { q: 'acme' }]);
  assert.deepEqual(k.detail('c1'), ['clients', 'detail', 'c1']);
  assert.deepEqual(k.list().slice(0, 2), k.lists(), 'un listado cuelga de lists()');
  assert.throws(() => createQueryKeys(''), TypeError);
});

test('createQueryClient usa los valores por defecto y deja pisar campo por campo', () => {
  const qc = createQueryClient({ defaultOptions: { queries: { staleTime: 0 } } });
  const d = qc.getDefaultOptions();
  assert.equal(d.queries?.staleTime, 0);
  assert.equal(d.queries?.gcTime, QUERY_DEFAULTS.queries.gcTime);
  assert.equal(d.queries?.refetchOnWindowFocus, false);
  assert.equal(d.mutations?.retry, false);
});

test('solo se reintentan los errores que pueden ser pasajeros, y hasta dos veces', () => {
  assert.equal(isPermanentError({ status: 403 }), true);
  assert.equal(isPermanentError({ statusCode: 404 }), true);
  assert.equal(isPermanentError({ retryable: false }), true);
  assert.equal(isPermanentError({ status: 503 }), false);
  assert.equal(isPermanentError(new TypeError('Failed to fetch')), false);
  assert.equal(retryTransient(0, { status: 500 }), true);
  assert.equal(retryTransient(2, { status: 500 }), false);
  assert.equal(retryTransient(0, { status: 401 }), false);
});

test('el historial se elige por nombre o se pasa armado', () => {
  assert.equal(resolveHistory('memory').location.pathname, '/');
  const custom = resolveHistory('memory');
  assert.equal(resolveHistory(custom), custom);
  assert.throws(() => resolveHistory('pushstate' as never), /hash, browser o memory/);
});

test('createAppRouter pone el QueryClient en el contexto y los loaders precargan con él', async () => {
  const queryClient = createQueryClient();
  const root = createRootRouteWithContext<AppRouterContext>()({});
  const items = createRoute({
    getParentRoute: () => root, path: '/items',
    loader: ({ context }) => context.queryClient.ensureQueryData({ queryKey: ['items'], queryFn: async () => ['a', 'b'] }),
  });
  const router = createAppRouter({ routeTree: root.addChildren([items]), queryClient, history: HISTORIES.memory(['/items']) });
  await router.load();
  assert.equal(router.state.location.pathname, '/items');
  assert.equal(router.options.context.queryClient, queryClient);
  assert.deepEqual(queryClient.getQueryData(['items']), ['a', 'b']);
  queryClient.clear();   // si no, el timer de limpieza de la caché (gcTime) deja vivo el proceso de Node
  assert.throws(() => createAppRouter({ queryClient } as never), /routeTree/);
});

test('allows: null siempre, un código o una lista donde alcanza con uno', () => {
  const has = (code: string) => code === 'clientes:view';
  assert.equal(allows(has, null), true);
  assert.equal(allows(has, []), true);
  assert.equal(allows(has, 'clientes:view'), true);
  assert.equal(allows(has, 'clientes:manage'), false);
  assert.equal(allows(has, ['clientes:manage', 'clientes:view']), true);
});

test('AppProvider inyecta los permisos: Can muestra o pone el reemplazo', () => {
  const page = h(AppProvider, { queryClient: createQueryClient(), has: code => code === 'ver' },
    h(Can, { permission: 'ver' }, h('span', null, 'visible')),
    h(Can, { permission: 'editar', fallback: h('span', null, 'sin permiso') }, h('button', null, 'Editar')));
  const html = renderToString(page);
  assert.match(html, /visible/);
  assert.match(html, /sin permiso/);
  assert.doesNotMatch(html, /Editar/);
  assert.throws(() => renderToString(h(AppProvider, {} as never, null)), /queryClient/);
});

test('shortcutBlocked deja pasar una tecla suelta y frena modificadores, diálogos abiertos y campos de texto', () => {
  const none = () => false;
  assert.equal(shortcutBlocked({ key: '/' }, none), false);
  assert.equal(shortcutBlocked({ key: 'c', metaKey: true }, none), true);
  assert.equal(shortcutBlocked({ key: 'c', ctrlKey: true }, none), true);
  assert.equal(shortcutBlocked({ key: 'c', altKey: true }, none), true);
  assert.equal(shortcutBlocked({ key: '[' }, () => true), true, 'con un diálogo abierto');
  const input = { closest: (s: string) => (s.includes('input') ? {} : null) };
  assert.equal(shortcutBlocked({ key: 'c', target: input }, none), true, 'escribiendo en un campo');
  assert.equal(shortcutBlocked({ key: 'c', target: { closest: () => null } }, none), false);
  assert.equal(isSubmitShortcut({ key: 'Enter', metaKey: true }), true);
  assert.equal(isSubmitShortcut({ key: 'Enter', ctrlKey: true }), true);
  assert.equal(isSubmitShortcut({ key: 'Enter' }), false);
});

test('routeSearch corta la búsqueda de la página que el historial por hash le pega a la de la ruta', () => {
  assert.equal(routeSearch('?kind=time?demo'), '?kind=time');
  assert.equal(routeSearch('?kind=time?demo=m3&x=1'), '?kind=time');
  assert.equal(routeSearch('?kind=time'), '?kind=time');
  assert.equal(routeSearch(''), '');
  assert.deepEqual({ ...parseRouteSearch('?kind=time?demo') }, { kind: 'time' });
});

test('readStored y writeStored: leen y validan lo guardado, y no rompen sin almacenamiento', () => {
  const mem = new Map<string, string>();
  const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } };
  const span = (raw: string) => ([4, 6, 8].includes(Number(raw)) ? Number(raw) : undefined);
  assert.equal(readStored('span', 6, span, storage), 6, 'sin nada guardado, el valor por defecto');
  writeStored('span', '8', storage);
  assert.equal(readStored('span', 6, span, storage), 8);
  writeStored('span', '5', storage);
  assert.equal(readStored('span', 6, span, storage), 6, 'lo que no pasa la validación se descarta');
  const broken = { getItem: () => { throw new Error('bloqueado'); }, setItem: () => { throw new Error('bloqueado'); } };
  assert.equal(readStored('span', 6, span, broken), 6);
  assert.doesNotThrow(() => writeStored('span', '4', broken));
  assert.equal(readStored('span', 6, span, null), 6);
});
