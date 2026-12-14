// Arma el sitio estático de Growthfy en dist/ para publicarlo en Vercel, Cloudflare Pages, Netlify o cualquier hosting de archivos.
//
//   SUPABASE_URL=… SUPABASE_ANON_KEY=… node tools/build.mjs     → dist/ (con config.js y _headers para Cloudflare Pages / Netlify)
//   node tools/build.mjs --demo                                   → dist/ sin Supabase (solo la demo: /?demo)
//   node tools/build.mjs --write-vercel                           → regenera vercel.json con las cabeceras (hay que commitearlo)
//
// apps/web (React y TanStack) es la única app con build propio: Vite la arma en dist/web/ (docs/REACT.md).
//
// Solo claves públicas: la service_role nunca va acá.
import { spawnSync } from 'node:child_process';
import { cpSync, rmSync, mkdirSync, writeFileSync, copyFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { ROOT, PUBLIC_DIRS, ENTRY_PAGES, isPublicPath, isPublicDir, loadEnvFile, configJs, securityHeaders, looksSecret } from './site.mjs';

const DIST = path.join(ROOT, 'dist');
const args = new Set(process.argv.slice(2));

function vercelConfig() {
  const hdrs = Object.entries(securityHeaders()).map(([key, value]) => ({ key, value }));
  const revalidate = [{ key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' }];
  return {
    $schema: 'https://openapi.vercel.sh/vercel.json',
    framework: null,   // sin framework: si no, Vercel toma tools/server.mjs como servidor y no publica dist/
    buildCommand: 'node tools/build.mjs',
    outputDirectory: 'dist',
    cleanUrls: false,
    // las ramas pr-assets/* solo guardan capturas de las PR: Vercel no las despliega (el resto sigue igual)
    git: { deploymentEnabled: { 'pr-assets/**': false } },
    rewrites: [{ source: '/admin', destination: '/admin.html' }, { source: '/web', destination: '/web/index.html' }],
    headers: [
      { source: '/(.*)', headers: hdrs },
      { source: '/config.js', headers: [{ key: 'Cache-Control', value: 'no-store' }] },
      ...['/index.html', '/apps/:path*', '/packages/:path*', '/web/index.html'].map(source => ({ source, headers: revalidate })),
      // Vite pone el hash del contenido en el nombre: esos archivos no cambian nunca.
      { source: '/web/assets/(.*)', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
    ],
  };
}

if (args.has('--write-vercel')) {
  writeFileSync(path.join(ROOT, 'vercel.json'), JSON.stringify(vercelConfig(), null, 2) + '\n');
  console.log('vercel.json actualizado');
  process.exit(0);
}

loadEnvFile();
const demoOnly = args.has('--demo');
if (!demoOnly && (!process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY)) {
  console.error('Faltan SUPABASE_URL y SUPABASE_ANON_KEY (variables de entorno del hosting). Para publicar solo la demo: node tools/build.mjs --demo');
  process.exit(1);
}
if (looksSecret(process.env.SUPABASE_ANON_KEY)) {
  console.error('SUPABASE_ANON_KEY parece una clave secreta: usá la clave pública (anon / publishable).');
  process.exit(1);
}

rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST);
for (const [url, file] of Object.entries(ENTRY_PAGES)) copyFileSync(path.join(ROOT, file), path.join(DIST, url));   // las páginas salen en la raíz: /, /portal.html, /admin, /privacidad.html
for (const d of PUBLIC_DIRS) cpSync(path.join(ROOT, d), path.join(DIST, d), { recursive: true, filter: src => !/\.map$|\.DS_Store$/.test(src) && (statSync(src).isDirectory() ? isPublicDir(path.relative(ROOT, src)) : isPublicPath(path.relative(ROOT, src))) });
buildWeb();
writeFileSync(path.join(DIST, 'config.js'), configJs(demoOnly ? { ...process.env, SUPABASE_URL: '', SUPABASE_ANON_KEY: '' } : process.env));
const hdr = '/*\n' + Object.entries(securityHeaders()).map(([k, v]) => `  ${k}: ${v}\n`).join('') + '/config.js\n  Cache-Control: no-store\n';
writeFileSync(path.join(DIST, '_headers'), hdr);
writeFileSync(path.join(DIST, '_redirects'), '/admin /admin.html 200\n/web /web/index.html 200\n');   // Cloudflare Pages / Netlify: el backoffice se abre en /admin
/** apps/web con Vite, en dist/web/. Sin `npm install` no hay Vite: se avisa y el resto del sitio sale igual. */
function buildWeb() {
  const vite = path.join(ROOT, 'node_modules/vite/bin/vite.js');
  try { statSync(vite); } catch { console.warn('apps/web no se armó: falta npm install (Vite).'); return; }
  const r = spawnSync(process.execPath, [vite, 'build', '--logLevel', 'warn', '--outDir', path.join(DIST, 'web'), '--emptyOutDir'], { cwd: path.join(ROOT, 'apps/web'), stdio: 'inherit' });
  if (r.status !== 0) { console.error('Falló el build de apps/web.'); process.exit(r.status || 1); }
}
const count = d => readdirSync(d).reduce((n, f) => n + (statSync(path.join(d, f)).isDirectory() ? count(path.join(d, f)) : 1), 0);
console.log(`dist/ listo: ${count(DIST)} archivos${demoOnly ? ' (solo demo)' : ', config para ' + process.env.SUPABASE_URL}`);
