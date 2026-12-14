// Configuración pública y cabeceras de seguridad de Growthfy. Las usan tools/server.mjs (desarrollo / VPS) y tools/build.mjs (sitio estático
// para Vercel); la CSP es la misma en los dos. Sin dependencias.
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/** Carpetas que se publican, con la misma ruta que en el repo (así los imports relativos resuelven igual en disco, en el servidor y en dist/). Todo lo demás (tools/, apps/api, supabase/, tests/, docs/, .env…) nunca se sirve. */
export const PUBLIC_DIRS = ['apps', 'packages'];
/** Paquetes que carga el navegador. Los de servidor (packages/mcp, que tools/sync-shared.mjs copia a las Edge Functions) nunca se publican. */
export const BROWSER_PACKAGES = ['core', 'connectors', 'ui', 'client'];
const pkgs = BROWSER_PACKAGES.join('|');
/** Qué se publica dentro de esas carpetas: de cada app solo js/, ui/ y assets/, más las pantallas de apps/app/features/ (sin sus tests); de cada paquete solo src/. Nunca package.json, README, tests ni el HTML de entrada (que sale en la raíz). */
export const isPublicPath = rel => { const p = rel.split(path.sep).join('/'); return /^apps\/(app|portal|admin)\/(js|ui|assets)\//.test(p) || /^apps\/app\/features\/[a-z-]+\/[a-z-]+\.(js|html|css)$/.test(p) || new RegExp(`^packages/(${pkgs})/src/`).test(p); };
/** Carpetas por las que se baja para llegar a lo público (para que el build no cree carpetas vacías de apps/api, etc.). */
export const isPublicDir = rel => { const p = rel.split(path.sep).join('/'); return /^(apps|packages)$/.test(p) || /^apps\/(app|portal|admin)(\/|$)/.test(p) || new RegExp(`^packages/(${pkgs})(/|$)`).test(p); };
/** Páginas HTML de entrada: URL pública → archivo del repo. apps/portal/portal.html: vista pública para clientes (link privado con token); /admin (o apps/admin/admin.html): backoffice del producto (solo cuentas de app_developer); apps/app/privacidad.html: política de privacidad pública (la piden Meta y Google). */
export const ENTRY_PAGES = {
  '/index.html': 'apps/app/index.html',
  '/portal.html': 'apps/portal/portal.html',
  '/admin.html': 'apps/admin/admin.html',
  '/privacidad.html': 'apps/app/privacidad.html',
};

// Claves públicas que el navegador puede ver. Nunca agregar secretos acá: la service_role queda en Supabase.
export const CONFIG_KEYS = {
  SUPABASE_URL: '',
  SUPABASE_ANON_KEY: '',
  APP_NAME: 'Growthfy',
  LOCALE: 'es-AR',
  CURRENCY: 'ARS',
  REPORT_CURRENCY: 'USD',
  TIMEZONE: 'America/Argentina/Buenos_Aires',
};

/** Lee .env (clave=valor) sin pisar variables ya definidas. */
export function loadEnvFile(file = path.join(ROOT, '.env')) {
  if (!existsSync(file)) return;
  for (const raw of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || !line.includes('=')) continue;
    const i = line.indexOf('='), key = line.slice(0, i).trim(), value = line.slice(i + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!(key in process.env)) process.env[key] = value;
  }
}

export function configJs(env = process.env) {
  const config = Object.fromEntries(Object.entries(CONFIG_KEYS).map(([k, d]) => [k, env[k] ?? d]));
  return `window.APP_CONFIG = ${JSON.stringify(config)};\n`;
}

/** La clave pública nunca puede ser la secreta. */
export function looksSecret(key = '') { return key.includes('service_role') || key.startsWith('sb_secret_'); }

/** Las páginas HTML que se sirven (la CSP cubre a todas: sus scripts en línea se autorizan por hash). */
export function publicHtml() {
  return Object.values(ENTRY_PAGES).map(f => readFileSync(path.join(ROOT, f), 'utf8'));
}

export function inlineScriptHashes(html) {
  const out = [];
  for (const m of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)) {
    if (m[1].trim()) out.push(`'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
  }
  return out;
}

/**
 * CSP: solo lo que la app carga (ella misma, jsDelivr para Alpine/Basecoat/supabase-js, Google Fonts y Supabase).
 * 'unsafe-eval' lo necesita Alpine (evalúa las expresiones de las vistas). Los scripts en línea (el del tema en apps/app/index.html) se autorizan por su hash, de todas las páginas públicas.
 */
export function csp(pages = publicHtml()) {
  const hashes = [...new Set([pages].flat().flatMap(inlineScriptHashes))];
  return [
    "default-src 'self'",
    `script-src ${["'self'", "'unsafe-eval'", ...hashes, 'https://cdn.jsdelivr.net'].join(' ')}`,
    "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https:",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://cdn.jsdelivr.net",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ');
}

export function securityHeaders(pages) {
  return {
    'Content-Security-Policy': csp(pages),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'DENY',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  };
}
