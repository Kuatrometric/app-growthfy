// node --test tests/  — el sitio que arma tools/build.mjs (dist/): cada import y cada archivo que piden las páginas existe en dist/,
// y el portal y el backoffice no cargan archivos de otra app (apps/app, apps/admin, apps/portal).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
execFileSync(process.execPath, [path.join(ROOT, 'tools/build.mjs'), '--demo'], { cwd: ROOT, stdio: 'pipe' });

const walk = dir => readdirSync(dir).flatMap(f => { const p = path.join(dir, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const url = file => '/' + path.relative(DIST, file).split(path.sep).join('/');
const fileOf = u => path.join(DIST, u.split(/[?#]/)[0]);

/** Las referencias a otros archivos de un .js (import estático y dinámico con texto fijo) y de un .html (src, href), como URLs absolutas del sitio. */
function refs(file) {
  const src = readFileSync(file, 'utf8'), base = url(file), out = [];
  const add = (spec, from) => {
    if (/^(https?:|data:|blob:|mailto:|#|\/\/)/.test(spec) || !/^[./]/.test(spec)) return;
    if (spec === '/' || spec === '/admin' || spec === '/config.js') return;   // rutas de la app, no archivos
    out.push({ from, spec, url: spec.startsWith('/') ? spec : path.posix.join(path.posix.dirname(base), spec) });
  };
  if (file.endsWith('.js')) {
    for (const m of src.matchAll(/(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)(['"])([^'"\n]+)\1/g)) if (/\.js([?#]|$)/.test(m[2])) add(m[2], base);
  } else if (file.endsWith('.html')) {
    for (const m of src.matchAll(/\b(?:src|href)="([^"]+)"/g)) if (/\.(js|css|svg|webmanifest)([?#]|$)/.test(m[1])) add(m[1], base);
  } else if (file.endsWith('.css')) {
    for (const m of src.matchAll(/@import\s+(?:url\()?['"]?([^'")\s]+)/g)) add(m[1], base);
  }
  return out;
}

test('dist/: cada import y cada archivo que piden las páginas y los módulos existe', () => {
  const files = walk(DIST).filter(f => /\.(js|html|css)$/.test(f) && !/dist\/_/.test(f));
  assert.ok(files.length > 100, 'dist/ tiene que tener los archivos del sitio');
  const missing = files.flatMap(refs).filter(r => !existsSync(fileOf(r.url))).map(r => `${r.from} → ${r.spec}`);
  assert.deepEqual(missing, []);
});

/** Todo lo que carga una página, siguiendo sus imports y sus archivos (el cargador de pantallas de la app no entra: es de la app). */
function closure(page) {
  const seen = new Set(), todo = [path.join(DIST, page)];
  while (todo.length) {
    const f = todo.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    if (/\.(js|html|css)$/.test(f)) for (const r of refs(f)) if (existsSync(fileOf(r.url))) todo.push(fileOf(r.url));
  }
  return [...seen].map(url);
}

test('el portal no carga archivos de apps/app ni de apps/admin; el backoffice no carga de apps/app ni de apps/portal', () => {
  const portal = closure('portal.html'), admin = closure('admin.html');
  assert.ok(portal.some(u => u.startsWith('/apps/portal/js/')) && admin.some(u => u.startsWith('/apps/admin/js/')));
  assert.deepEqual(portal.filter(u => u.startsWith('/apps/app/') || u.startsWith('/apps/admin/')), []);
  assert.deepEqual(admin.filter(u => u.startsWith('/apps/app/') || u.startsWith('/apps/portal/')), []);
});

test('ninguna página publica paquetes de servidor ni apps/api', () => {
  assert.equal(existsSync(path.join(DIST, 'packages/mcp')), false);
  assert.equal(existsSync(path.join(DIST, 'apps/api')), false);
});
