// strategy: reglas, textos y datos que comparten las pantallas (apps/app/features/strategy/ y apps/web/src/features/strategy/) y la demo. Sin red.
import { LABELS } from '../runtime.js';
import { SECTIONS, EXTRA_SECTIONS, SECTION_FIELDS, STRATEGY_LIST_FIELDS, STRATEGY_TEXT_FIELDS, LIMITS, strategyError, validHex, httpsUrl, lines, contrastRatio, inkOn, wcagLevel } from '../../../core/src/strategy.js';
import { LOCALE_LABEL } from '../../../core/src/creative.js';
import { esc } from '../../../core/src/text.js';

export const VIEW = ['clientes:view', 'contenidos:view'], EDIT = ['clientes:manage', 'contenidos:manage'];

export const NO_EDIT = 'No tenés permiso para editar la estrategia.';

export const STATUSES = ['draft', 'in_review', 'approved'];

export const CHANNELS = Object.keys(LABELS.contentChannel), FORMATS = Object.keys(LABELS.contentFormat);

export const isList = k => STRATEGY_LIST_FIELDS.includes(k);

/** Elementos de las listas que no son objetos (la base: «Hay elementos inválidos en …»). */
export function elementsError(f) {
  for (const k of STRATEGY_LIST_FIELDS) if (Array.isArray(f[k]) && f[k].some(x => !x || typeof x !== 'object' || Array.isArray(x))) return `Hay elementos inválidos en «${k}».`;
  return '';
}

/** Lo que la base valida además de strategyError en los canales: canales y formatos de content_item, frecuencia de 0 a 100. */
export function channelsError(f) {
  for (const ch of f.channels || []) {
    if (!ch.channel) continue;
    if (!CHANNELS.includes(ch.channel)) return `El canal «${ch.channel}» no es válido.`;
    if (ch.formats != null && !Array.isArray(ch.formats)) return `Los formatos de «${ch.channel}» tienen que ser una lista.`;
    for (const x of ch.formats || []) if (!FORMATS.includes(x)) return `El formato «${x}» no es válido.`;
    const fr = ch.frequency_per_week;
    if (fr != null && !(typeof fr === 'number' && fr >= 0 && fr <= 100)) return `La frecuencia de «${ch.channel}» tiene que ser un número de 0 a 100 por semana.`;
  }
  return '';
}

/** Validación completa de save_strategy (los mismos textos que la base). */
export const fullError = f => elementsError(f) || strategyError(f) || channelsError(f);

export const txt = v => String(v ?? '').trim();

/** JSON con las claves ordenadas: para comparar contenido sin depender del orden de las claves (como jsonb). */
export const canon = v => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x));

// ---------------------------------------------------------------- el editor (lo usan las dos pantallas; los tests en apps/app/features/strategy/strategy.test.mjs)
/** La migración que crea el módulo: si falta, se avisa en vez de mostrar el error crudo. */
export const MIGRATION = '20261106000100_strategy';

/** @type {Record<string, string>} */
export const STATUS_LABEL = { none: 'Sin estrategia', draft: 'Borrador', in_review: 'Enviada al cliente', approved: 'Aprobada' };
/** @type {Record<string, string>} */
export const STATUS_CLASS = { none: 'muted', draft: 'muted', in_review: 'warn', approved: 'ok' };
/** @type {Record<string, string>} */
export const STATUS_ICON = { none: 'minus', draft: 'pencil', in_review: 'send', approved: 'check' };
/** @type {{ key: string, label: string }[]} */
export const ALL_SECTIONS = [...SECTIONS, ...EXTRA_SECTIONS];
/** @param {any} s */
export const statusOf = s => s?.status || 'none';

/** A qué estados se puede pasar desde el actual (los botones del editor), con su texto y su ícono. */
/** @type {Record<string, string[]>} */
export const STATUS_ACTIONS = { draft: ['in_review', 'approved'], in_review: ['approved', 'draft'], approved: ['draft'] };
/** @type {Record<string, string>} */
export const ACTION_LABEL = { in_review: 'Enviar al cliente', approved: 'Marcar aprobada', draft: 'Volver a borrador' };
/** @type {Record<string, string>} */
export const ACTION_ICON = { in_review: 'send', approved: 'check', draft: 'pencil' };

/** Los textos largos del editor: cuántas líneas, la ayuda y el ejemplo. */
export const TEXTS = [
  { key: 'summary', rows: 4, hint: 'Qué vende, a quién y cuál es su diferencial, en pocas líneas.', ph: 'Escribí qué hace la empresa, a quién le vende y en qué se diferencia…' },
  { key: 'objectives', rows: 4, hint: 'Objetivos del período y los KPIs con los que se mide.', ph: 'Escribí los objetivos del período y cómo se miden…' },
  { key: 'audience', rows: 4, hint: 'A quién le habla la marca: segmentos, buyer personas, qué les importa.', ph: 'Escribí a quién le habla la marca…' },
  { key: 'value_proposition', rows: 3, hint: 'Por qué elegirla y los mensajes que se repiten en todas las piezas.', ph: 'Escribí por qué eligen a esta marca y qué mensajes se repiten…' },
  { key: 'tone_of_voice', rows: 4, hint: 'Cómo habla: personalidad, registro, emojis, palabras que sí y que no. Sumá un ejemplo.', ph: 'Escribí cómo habla la marca y sumá un ejemplo…' },
  { key: 'visual_style', rows: 3, hint: 'Fotografía, ilustración, composición, filtros y lo que hay que evitar.', ph: 'Escribí cómo se ven las piezas: fotos, colores, composición…' },
].map(t => ({ ...t, label: SECTIONS.find(s => s.key === t.key)?.label ?? t.key }));

/** Fila nueva de cada lista del editor. @type {Record<string, () => Record<string, any>>} */
export const NEW_ROW = {
  brand_colors: () => ({ name: '', hex: '#15803D', usage: '' }), typography: () => ({ name: '', usage: '', url: '' }), assets: () => ({ label: '', url: '' }),
  content_pillars: () => ({ name: '', description: '', share_pct: '' }), channels: () => ({ channel: 'instagram', frequency_per_week: '', formats: [], notes: '' }),
  competitors: () => ({ name: '', url: '', notes: '' }),
};

/** Filtros de la lista, vacíos. */
export const EMPTY_FILTERS = () => ({ q: '', status: '', owner: '', content: false, churned: false });

/** Markdown simple (párrafos y listas con «- »), igual que el de Propuestas. Devuelve bloques para pintar como texto: nunca HTML. */
/** @param {string | null | undefined} text @returns {({ type: 'p', text: string } | { type: 'ul', items: string[] })[]} */
export function textBlocks(text) {
  /** @type {({ type: 'p', text: string } | { type: 'ul', items: string[] })[]} */
  const out = []; /** @type {string[]} */ let para = []; /** @type {{ type: 'ul', items: string[] } | null} */ let list = null;
  const flush = () => { if (para.length) out.push({ type: 'p', text: para.join(' ') }); para = []; };
  for (const raw of String(text || '').replace(/\r/g, '').split('\n')) {
    const line = raw.trim(), m = line.match(/^[-*•]\s+(.*)$/);
    if (m) { flush(); if (!list) out.push(list = { type: 'ul', items: [] }); list.items.push(m[1] ?? ''); continue; }
    list = null;
    if (!line) { flush(); continue; }
    para.push(line);
  }
  flush();
  return out;
}
/** @param {string | null | undefined} t */
const blocksHtml = t => textBlocks(t).map(b => (b.type === 'p' ? '<p>' + esc(b.text) + '</p>' : '<ul>' + b.items.map(i => '<li>' + esc(i) + '</li>').join('') + '</ul>')).join('');

/** Error de cada sección del editor ({ summary: '…', brand_colors: '…' }), para mostrarlo al lado de la sección. */
/** @param {Record<string, any>} f @returns {Record<string, string>} */
export function sectionErrors(f) {
  /** @type {Record<string, string>} */
  const out = {};
  for (const { key } of ALL_SECTIONS) {
    const sub = Object.fromEntries((SECTION_FIELDS[/** @type {keyof typeof SECTION_FIELDS} */ (key)] || []).map(k => [k, f[k]]));
    const e = fullError(sub); if (e) out[key] = e;
  }
  return out;
}
/** @param {any} v */
const numOrNull = v => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
/** Formulario del editor → campos para save_strategy: textos recortados (vacío = null), filas vacías afuera, hex en mayúsculas. */
/** @param {Record<string, any>} form @returns {Record<string, any>} */
export function cleanForm(form) {
  /** @type {Record<string, any>} */
  const out = {};
  for (const k of STRATEGY_TEXT_FIELDS) out[k] = txt(form[k]) || null;
  /** @param {string} k @param {(x: any) => any} map @param {(x: any) => boolean} blank */
  const rows = (k, map, blank) => (form[k] || []).map(map).filter((/** @type {any} */ r) => !blank(r));
  out.brand_colors = rows('brand_colors', c => ({ name: txt(c.name), hex: txt(c.hex).toUpperCase(), usage: txt(c.usage) }), c => !c.name && !c.hex && !c.usage);
  out.typography = rows('typography', t => ({ name: txt(t.name), usage: txt(t.usage), url: txt(t.url) }), t => !t.name && !t.usage && !t.url);
  out.assets = rows('assets', a => ({ label: txt(a.label), url: txt(a.url) }), a => !a.label && !a.url);
  out.content_pillars = rows('content_pillars', p => ({ name: txt(p.name), description: txt(p.description), share_pct: Number(p.share_pct) || 0 }),
    p => !p.name && !p.description && !p.share_pct);
  out.channels = rows('channels', ch => ({ channel: ch.channel || '', frequency_per_week: numOrNull(ch.frequency_per_week), formats: [...(ch.formats || [])], notes: txt(ch.notes) }),
    ch => !ch.channel && ch.frequency_per_week == null && !ch.formats.length && !ch.notes);
  out.competitors = rows('competitors', c => ({ name: txt(c.name), url: txt(c.url), notes: txt(c.notes) }), c => !c.name && !c.url && !c.notes);
  out.source_url = txt(form.source_url) || null;
  out.locale_variant = txt(form.locale_variant) || 'es-AR';
  out.share_in_portal = form.share_in_portal !== false;
  return out;
}
let rk = 0;
/** Clave estable de una fila de las listas del editor (para las keys de la vista). */
export const rowKey = () => 'r' + (++rk);
/** @param {any} x */
const copy = x => (x == null ? x : JSON.parse(JSON.stringify(x)));
/** Fila de la base → formulario del editor (textos '' y una clave estable por fila para las listas). */
/** @param {any} s @returns {Record<string, any>} */
export function toForm(s) {
  /** @type {Record<string, any>} */
  const f = { share_in_portal: s?.share_in_portal !== false, source_url: s?.source_url ?? '', locale_variant: s?.locale_variant || 'es-AR' };
  for (const k of STRATEGY_TEXT_FIELDS) f[k] = s?.[k] ?? '';
  for (const k of STRATEGY_LIST_FIELDS) f[k] = (Array.isArray(s?.[k]) ? s[k] : []).map((/** @type {any} */ x) => ({ ...copy(x), _k: rowKey() }));
  for (const ch of f.channels) { ch.formats = Array.isArray(ch.formats) ? ch.formats : []; ch.frequency_per_week = ch.frequency_per_week ?? ''; }
  for (const c of f.brand_colors) c.hex = c.hex || '';
  return f;
}
/** @param {any[] | null | undefined} list */
export const pillarSum = list => (list || []).reduce((a, p) => a + (Number(p.share_pct) || 0), 0);
/** @param {string} hex @returns {number[] | null} */
export const hexToRgb = hex => (validHex(hex) ? [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) : null);
/** Contraste de texto blanco y negro sobre el color. */
/** @param {string} hex @returns {{ white: number, black: number, whiteLevel: string, blackLevel: string, ink: string } | null} */
export function contrastInfo(hex) {
  if (!validHex(hex)) return null;
  const white = /** @type {number} */ (contrastRatio(hex, '#FFFFFF')), black = /** @type {number} */ (contrastRatio(hex, '#111111'));
  return { white, black, whiteLevel: wcagLevel(white), blackLevel: wcagLevel(black), ink: inkOn(hex) };
}
/** Nombre de una tipografía como font-family seguro (sin comillas ni signos que rompan el estilo). */
/** @param {string | null | undefined} name */
export const fontStack = name => { const n = String(name || '').replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 60); return (n ? `"${n}", ` : '') + 'var(--font-sans, system-ui), sans-serif'; };

/** Un tono por pilar, el mismo que usa el portal (apps/portal/ui/portal.css → .pt-pillars). */
export const PILLAR_HUES = [155, 262, 40, 300, 200, 85, 10, 230];
/** @param {number} i */
export const pillarHue = i => PILLAR_HUES[i % PILLAR_HUES.length] ?? 155;
/**
 * Documento de solo lectura (para una versión del historial y para el PDF) como HTML con todo escapado: los textos van por esc() y los colores
 * solo si son un hex válido. `internal` incluye las notas internas; `skipEmpty` saltea las secciones vacías.
 * @param {any} d @param {{ internal?: boolean, skipEmpty?: boolean, fmtNum?: (n: number) => string }} [opts]
 */
export function docHtml(d, { internal = true, skipEmpty = false, fmtNum = n => String(Math.round(n * 10) / 10) } = {}) {
  if (!d) return '';
  /** @type {string[]} */
  const out = [];
  const CH = /** @type {Record<string, string>} */ (LABELS.contentChannel), FM = /** @type {Record<string, string>} */ (LABELS.contentFormat);
  /** @param {string} c */ const ch = c => CH[c] || c;
  /** @param {string} x */ const fm = x => FM[x] || x;
  /** @param {string} u @param {string} [label] */
  const link = (u, label) => (httpsUrl(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(label || u)}</a>` : esc(label || ''));
  /** @param {string} key @param {string} label @param {string} body */
  const sec = (key, label, body) => { if (!body && skipEmpty) return; out.push(`<section class="sd-sec" data-sec="${key}"><h3>${esc(label)}</h3>${body || '<p class="sd-empty">Sin completar.</p>'}</section>`); };
  for (const { key, label } of ALL_SECTIONS) {
    if (key === 'notes' && !internal) continue;
    if (['summary', 'objectives', 'audience', 'value_proposition', 'tone_of_voice', 'visual_style', 'hashtags', 'notes'].includes(key)) { sec(key, label, blocksHtml(d[key])); continue; }
    if (key === 'brand_colors') {
      const list = (d.brand_colors || []).filter((/** @type {any} */ c) => validHex(c.hex));
      sec(key, label, list.length ? '<div class="sd-colors">' + list.map((/** @type {any} */ c) => {
        const ci = /** @type {NonNullable<ReturnType<typeof contrastInfo>>} */ (contrastInfo(c.hex)), rgb = (hexToRgb(c.hex) || []).join(' ');
        return `<div class="sd-color"><span class="sd-sw" style="background:${c.hex};color:${ci.ink}">Aa</span><div><b>${esc(c.name)}</b><code>${esc(c.hex.toUpperCase())}</code>`
          + `<small>RGB ${rgb}</small>${c.usage ? `<small>${esc(c.usage)}</small>` : ''}<small>Texto ${ci.ink === '#FFFFFF' ? 'blanco' : 'negro'} · ${fmtNum(ci.ink === '#FFFFFF' ? ci.white : ci.black)}:1</small></div></div>`;
      }).join('') + '</div>' : '');
      continue;
    }
    if (key === 'brand_assets') {
      const t = (d.typography || []).map((/** @type {any} */ x) => `<li><b>${esc(x.name)}</b>${x.usage ? ' · ' + esc(x.usage) : ''}${x.url && httpsUrl(x.url) ? ' · ' + link(x.url, 'ver') : ''}</li>`).join('');
      const a = (d.assets || []).map((/** @type {any} */ x) => `<li>${link(x.url, x.label)}${httpsUrl(x.url) ? `<small class="sd-url">${esc(x.url)}</small>` : ''}</li>`).join('');
      sec(key, label, (t ? '<h4>Tipografías</h4><ul class="sd-list">' + t + '</ul>' : '') + (a ? '<h4>Archivos de marca</h4><ul class="sd-list">' + a + '</ul>' : ''));
      continue;
    }
    if (key === 'content_pillars') {
      const list = d.content_pillars || [];
      sec(key, label, list.length ? '<ul class="sd-pillars">' + list.map((/** @type {any} */ p, /** @type {number} */ i) => `<li style="--h:${pillarHue(i)}"><div><b>${esc(p.name)}</b>${p.description ? `<span>${esc(p.description)}</span>` : ''}</div>`
        + `<span class="sd-pct">${Number(p.share_pct) || 0} %</span><i style="width:${Math.max(0, Math.min(100, Number(p.share_pct) || 0))}%"></i></li>`).join('') + '</ul>' : '');
      continue;
    }
    if (key === 'channels') {
      const list = d.channels || [];
      sec(key, label, list.length ? '<table class="sd-table"><thead><tr><th>Canal</th><th>Por semana</th><th>Formatos</th><th>Notas</th></tr></thead><tbody>'
        + list.map((/** @type {any} */ c) => `<tr><td>${esc(ch(c.channel))}</td><td>${c.frequency_per_week ?? '—'}</td><td>${esc((c.formats || []).map(fm).join(', ') || '—')}</td><td>${esc(c.notes || '')}</td></tr>`).join('')
        + '</tbody></table>' : '');
      continue;
    }
    if (key === 'dos_donts') {
      const dos = lines(d.dos), donts = lines(d.donts);
      sec(key, label, dos.length || donts.length ? '<div class="sd-dd">' + (dos.length ? '<div><h4>Qué sí</h4><ul class="sd-do">' + dos.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' : '')
        + (donts.length ? '<div><h4>Qué no</h4><ul class="sd-dont">' + donts.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' : '') + '</div>' : '');
      continue;
    }
    if (key === 'competitors') {
      const list = d.competitors || [];
      sec(key, label, list.length ? '<ul class="sd-list">' + list.map((/** @type {any} */ c) => `<li><b>${link(c.url, c.name)}</b>${c.notes ? ' · ' + esc(c.notes) : ''}</li>`).join('') + '</ul>' : '');
    }
  }
  return out.join('');
}

/**
 * Lo que trae «Investigar marca con IA» volcado en el formulario: los textos solo si el campo está vacío (o `overwrite`), la paleta, las
 * tipografías y los pilares si la lista está vacía (o `overwrite`). Devuelve un formulario nuevo.
 * @param {Record<string, any>} form @param {any} r @param {boolean} overwrite @returns {Record<string, any>}
 */
export function applyResearch(form, r, overwrite) {
  const f = { ...form };
  /** @param {string} k @param {any} v */
  const setTxt = (k, v) => { if (v && (overwrite || !txt(f[k]))) f[k] = v; };
  for (const k of ['summary', 'value_proposition', 'tone_of_voice', 'visual_style', 'dos', 'donts', 'hashtags']) setTxt(k, r[k]);
  if (r.source_url) f.source_url = r.source_url;
  if (r.locale_variant && /** @type {Record<string, string>} */ (LOCALE_LABEL)[r.locale_variant]) f.locale_variant = r.locale_variant;
  if (Array.isArray(r.brand_colors) && r.brand_colors.length && (overwrite || !f.brand_colors.length)) {
    f.brand_colors = r.brand_colors.filter((/** @type {any} */ c) => validHex(c.hex)).slice(0, LIMITS.brand_colors)
      .map((/** @type {any} */ c) => ({ name: c.name || 'Color', hex: c.hex.toUpperCase(), usage: c.usage || '', _k: rowKey() }));
  }
  if (Array.isArray(r.typography) && r.typography.length && (overwrite || !f.typography.length)) {
    f.typography = r.typography.slice(0, LIMITS.typography)
      .map((/** @type {any} */ t) => ({ name: t.name || '', usage: t.usage || '', url: httpsUrl(t.url) ? t.url : '', _k: rowKey() }));
  }
  if (Array.isArray(r.content_pillars) && r.content_pillars.length && (overwrite || !f.content_pillars.length)) {
    f.content_pillars = r.content_pillars.slice(0, LIMITS.content_pillars)
      .map((/** @type {any} */ p) => ({ name: p.name || '', description: p.description || '', share_pct: Number(p.share_pct) || 0, _k: rowKey() }));
  }
  return f;
}
/** Públicos de una investigación (de marca o de un producto) como filas para guardar. @param {any} a @param {string} cid @param {string | null} productId */
export const audienceRow = (a, cid, productId) => ({
  client_id: cid, product_id: productId, name: txt(a.name), description: a.description || '',
  pain_points: Array.isArray(a.pain_points) ? a.pain_points : [], desired_outcomes: Array.isArray(a.desired_outcomes) ? a.desired_outcomes : [],
  objections: Array.isArray(a.objections) ? a.objections : [], approved: true,
});
/** Los productos (o públicos) detectados que todavía no están por nombre, hasta 6. @param {any[]} found @param {{ name: string }[]} existing */
export function newByName(found, existing) {
  const seen = new Set(existing.map(p => String(p.name || '').toLowerCase()));
  return (Array.isArray(found) ? found : []).slice(0, 6).filter(p => { const nm = txt(p?.name).toLowerCase(); if (!nm || seen.has(nm)) return false; seen.add(nm); return true; });
}
