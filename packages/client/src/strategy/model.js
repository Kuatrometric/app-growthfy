// strategy: reglas, textos y datos que comparten la pantalla (apps/app/features/strategy/) y la demo. Sin red.
import { LABELS } from '../../../ui/src/core.js';
import { STRATEGY_LIST_FIELDS, strategyError } from '../../../core/src/strategy.js';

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
