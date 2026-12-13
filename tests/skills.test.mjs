// Las skills de skills/ siguen el molde de AGENTS.md («Escribir una skill»), están en la tabla de AGENTS.md y los agentes las encuentran
// por los symlinks .claude/skills y .agents/skills. Versión en Node, sin dependencias, del chequeo de unllamas/skills (revisar-skills.py).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, lstatSync, readlinkSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKILLS = path.join(ROOT, 'skills');
const names = readdirSync(SKILLS).filter(f => existsSync(path.join(SKILLS, f, 'SKILL.md'))).sort();
const agents = readFileSync(path.join(ROOT, 'AGENTS.md'), 'utf8');

/** Frontmatter simple (`clave: valor` en una línea), suficiente para name y description. */
function frontmatter(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) return null;
  return Object.fromEntries(m[1].split('\n').map(l => l.match(/^([a-z_]+):\s*(.*)$/)).filter(Boolean).map(([, k, v]) => [k, v.trim().replace(/^(['"])(.*)\1$/, '$2')]));
}

test('hay skills', () => assert.ok(names.length >= 3, names.join(', ')));

for (const name of names) {
  const text = readFileSync(path.join(SKILLS, name, 'SKILL.md'), 'utf8');
  test(`skill ${name}: frontmatter, description y esqueleto`, () => {
    const fm = frontmatter(text);
    assert.ok(fm, 'falta el frontmatter');
    assert.equal(fm.name, name, 'name tiene que ser igual a la carpeta');
    assert.match(name, /^[a-z0-9]+(-[a-z0-9]+)*$/, 'la carpeta va en kebab-case');
    const d = fm.description || '';
    assert.ok(d.length <= 300, `description de ${d.length} caracteres (máximo 300)`);
    const parts = d.split(/(?<=\.) (?=Usar )/);
    assert.ok(parts.length === 2 && parts[1].startsWith('Usar cuando '), 'la description sigue el molde «qué hace. Usar cuando…»');
    const others = names.filter(n => n !== name && d.includes(n));
    assert.deepEqual(others, [], 'la description no nombra otras skills (van en el cuerpo)');
    const sections = [...text.replace(/```[\s\S]*?```/g, '').matchAll(/^## (.+)$/gm)].map(m => m[1].trim());
    assert.deepEqual(sections.slice(0, 2), ['Postura', 'Reglas duras'], 'esqueleto: ' + sections.join(' > '));
    assert.equal(sections.at(-1), 'Errores típicos del agente', 'esqueleto: ' + sections.join(' > '));
    assert.match(text, /^Esta skill hace UNA cosa: /m, 'falta la línea «Esta skill hace UNA cosa: …»');
  });

  test(`skill ${name}: los nombres de skills que cita existen`, () => {
    // Una skill citada entre comillas invertidas que ya no existe deja al agente buscando algo que no está.
    const cited = [...text.matchAll(/`([a-z]+(?:-[a-z]+)+)`/g)].map(m => m[1]);
    const looksLikeSkill = n => /^(responder|sincronizar|nueva|convenciones|ramas|ui|escribir|revisar|mostrar|probar|analizar|arreglar|cerrar|cuidar|diagnosticar|hablar|traspasar|releases|estresar|iterar|orquestar|instrumentar|seo)-/.test(n);
    const missing = [...new Set(cited.filter(n => looksLikeSkill(n) && !names.includes(n)))];
    assert.deepEqual(missing, []);
  });

  test(`skill ${name}: figura en la tabla de AGENTS.md`, () => {
    assert.ok(agents.includes('| `' + name + '` |'), `falta la fila de ${name} en AGENTS.md → Skills`);
  });
}

test('la tabla de AGENTS.md no nombra skills que no existen', () => {
  const listed = [...agents.matchAll(/^\| `([a-z0-9-]+)` \|/gm)].map(m => m[1]);
  assert.deepEqual(listed.filter(n => !names.includes(n)), []);
});

test('CLAUDE.md solo importa AGENTS.md', () => {
  assert.equal(readFileSync(path.join(ROOT, 'CLAUDE.md'), 'utf8').trim(), '@AGENTS.md');
});

for (const link of ['.claude/skills', '.agents/skills']) {
  test(`${link} es un symlink a skills/`, () => {
    const p = path.join(ROOT, link);
    assert.ok(existsSync(p) && lstatSync(p).isSymbolicLink(), `${link} no es un symlink`);
    assert.equal(path.resolve(path.dirname(p), readlinkSync(p)), SKILLS);
  });
}
