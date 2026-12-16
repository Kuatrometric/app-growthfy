// Guía de estilo (docs/STYLE-GUIDE.md): glosario de textos visibles. Mira solo lo que se muestra al usuario:
// texto de las vistas HTML (nodos de texto, title, aria-label, placeholder y literales de x-text) y los literales de texto de los módulos JS.
// Para dejar pasar un caso a propósito: `lint-allow` en un comentario de la misma línea (// lint-allow o <!-- lint-allow -->).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const list = (dir, ext) => readdirSync(path.join(ROOT, dir)).filter(f => f.endsWith(ext)).map(f => path.join(dir, f));
// Archivos de las pantallas (apps/app/features/<id>/), sin los tests.
const features = ext => readdirSync(path.join(ROOT, 'apps/app/features')).sort().flatMap(id => list(`apps/app/features/${id}`, ext));
const HTML = [...features('.html'), 'apps/portal/portal.html', 'apps/app/index.html', 'apps/admin/admin.html'];
const JS = [...features('.js'), ...list('apps/portal/js', '.js'), ...list('apps/admin/js', '.js'), ...list('packages/core/src', '.js').filter(f => !f.endsWith('rbac.js')), ...list('packages/connectors/src', '.js'), 'packages/ui/src/core.js', 'apps/app/js/shell.js', 'apps/app/js/alerts.js', 'packages/client/src/alerts/model.js'];

// regla → patrón (texto visible)
const RULES = [
  ['pass-through → «Pagado por cuenta del cliente»', /pass-?through/i],
  ['retainer → «mensual» / «proyecto mensual»', /\bretainers?\b/i],
  ['«Sin responsable» → «Sin asignar»', /sin responsable/i],
  ['«Consola dev» → «Consola de desarrollo»', /consola dev\b(?!elop)/i],
];

/** Textos visibles de una vista HTML: nodos de texto + atributos de texto + literales de cadena de las expresiones x-text/:title/:aria-label. */
function htmlTexts(src) {
  const out = [];
  src.split('\n').forEach((line, i) => {
    if (/lint-allow/.test(line)) return;
    const clean = line.replace(/<!--.*?-->/g, '');
    for (const m of clean.matchAll(/>([^<>{}]{2,})</g)) out.push([i + 1, m[1]]);
    for (const m of clean.matchAll(/\s(?:title|aria-label|placeholder|alt)="([^"]+)"/g)) out.push([i + 1, m[1]]);
    for (const m of clean.matchAll(/\s(?::|x-)(?:text|title|aria-label|placeholder|html)="([^"]+)"/g)) for (const s of m[1].matchAll(/'([^']{2,})'|`([^`]{2,})`/g)) out.push([i + 1, s[1] || s[2]]);
  });
  return out;
}
/** Literales de cadena con texto en JS (sin comentarios): lo que se muestra o termina en una vista. */
function jsTexts(src) {
  const out = [];
  src.split('\n').forEach((line, i) => {
    if (/lint-allow/.test(line)) return;
    const code = line.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, '');
    if (/^\s*\*/.test(line)) return;
    for (const m of code.matchAll(/'((?:[^'\\]|\\.){4,})'|"((?:[^"\\]|\\.){4,})"|`((?:[^`\\]|\\.){4,})`/g)) {
      const s = m[1] || m[2] || m[3];
      if (/\s/.test(s) || /^[A-ZÁÉÍÓÚ]/.test(s)) out.push([i + 1, s]);   // con espacios o capitalizado: es texto, no un identificador
    }
  });
  return out;
}

test('glosario: ningún texto visible usa palabras prohibidas', () => {
  const bad = [];
  const scan = (file, texts) => { for (const [line, text] of texts) for (const [rule, re] of RULES) if (re.test(text)) bad.push(`${file}:${line} ${rule} — «${text.trim().slice(0, 70)}»`); };
  for (const f of HTML) scan(f, htmlTexts(readFileSync(path.join(ROOT, f), 'utf8')));
  for (const f of JS) scan(f, jsTexts(readFileSync(path.join(ROOT, f), 'utf8')));
  assert.equal(bad.length, 0, `Hay ${bad.length} textos fuera del glosario (docs/STYLE-GUIDE.md):\n` + bad.slice(0, 60).join('\n'));
});

// Geist Mono solo para código, claves, hosts, colores hex y comandos (docs/STYLE-GUIDE.md): las cifras usan .tnum.
test('monoespaciada: contadores, montos, horas y porcentajes van con .tnum', () => {
  const bad = [];
  for (const f of HTML) readFileSync(path.join(ROOT, f), 'utf8').split('\n').forEach((line, i) => {
    if (/lint-allow/.test(line)) return;
    for (const m of line.matchAll(/<[^>]*\bclass="([^"]*\bmono\b[^"]*)"[^>]*>/g)) {
      const tag = m[0];
      // contadores de segmentados, montos y cifras de horas / porcentajes
      if (/\bmuted mono\b|\bmoney\b|\bnum\b/.test(m[1]) || /fmtHours|fmtCents|pctText|hText\(|' %'|\.length"/.test(tag)) bad.push(`${f}:${i + 1} ${tag.slice(0, 90)}`);
    }
  });
  assert.equal(bad.length, 0, 'Cifras en monoespaciada (usar .tnum):\n' + bad.join('\n'));
});
