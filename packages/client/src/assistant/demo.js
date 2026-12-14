// assistant: implementación de la demo (?demo) sobre la base en memoria. Devuelve y falla igual que ./real.js.
import { AUDIT_LIMIT } from './model.js';
import { EXPIRY_OPTIONS, LABEL_MAX, MAX_ACTIVE_TOKENS, activeCount } from '../../../core/src/assistant.js';
import { clone, delay, demoHas, demoMeId, fail, minutesAgo, requirePerm, table, uid } from '../demo/db.js';

// ---------------------------------------------------------------- demo (tablas en memoria de este módulo; no hay servidor MCP real)
const inDays = d => new Date(Date.now() + d * 864e5).toISOString();

let dm = null;

const demoState = () => dm ||= {
  tokens: [
    { id: 'at1', member_id: 'm1', kind: 'personal', label: 'Grok del equipo', token_prefix: 'gf_pat_k3R', scopes: ['read'], expires_at: inDays(61), revoked_at: null, last_used_at: minutesAgo(42), use_count: 38, created_at: minutesAgo(60 * 24 * 29) },
    { id: 'at2', member_id: 'm1', kind: 'personal', label: 'Claude de Sofía', token_prefix: 'gf_pat_x9T', scopes: ['read'], expires_at: inDays(-12), revoked_at: null, last_used_at: minutesAgo(60 * 24 * 20), use_count: 112, created_at: minutesAgo(60 * 24 * 102) },
    { id: 'at3', member_id: 'm1', kind: 'personal', label: 'ChatGPT de prueba', token_prefix: 'gf_pat_Qw2', scopes: ['read'], expires_at: inDays(40), revoked_at: minutesAgo(60 * 24 * 3), last_used_at: minutesAgo(60 * 24 * 4), use_count: 6, created_at: minutesAgo(60 * 24 * 50) },
    { id: 'at4', member_id: 'm3', kind: 'personal', label: 'Claude de Valentina', token_prefix: 'gf_pat_m7B', scopes: ['read'], expires_at: inDays(200), revoked_at: null, last_used_at: minutesAgo(60 * 5), use_count: 21, created_at: minutesAgo(60 * 24 * 12) },
    { id: 'at5', member_id: 'm2', kind: 'personal', label: 'Grok de Tomás', token_prefix: 'gf_pat_c4L', scopes: ['read'], expires_at: inDays(75), revoked_at: null, last_used_at: null, use_count: 0, created_at: minutesAgo(60 * 24 * 2) },
  ],
  audit: [
    ['m1', 'at1', 'list_retainers_at_risk', true, null, 412, 7, 42], ['m1', 'at1', 'list_overdue_invoices', true, null, 188, 4, 44], ['m1', 'at1', 'get_agency_summary', true, null, 530, 1, 49],
    ['m3', 'at4', 'get_my_day', true, null, 241, 1, 300], ['m3', 'at4', 'get_agency_summary', false, 'forbidden', 35, null, 304], ['m1', 'at1', 'search_clients', true, null, 97, 3, 60 * 26],
    ['m2', 'at5', 'get_client_overview', true, null, 366, 1, 60 * 27], ['m1', 'at2', 'get_hours', true, null, 204, 9, 60 * 24 * 20], ['m1', 'at1', 'list_content_waiting_client', true, null, 150, 5, 60 * 24 * 21],
    ['m1', 'at2', 'list_alerts', false, 'invalid_token', 12, null, 60 * 24 * 11],
  ].map(([member_id, token_id, tool, ok, error_code, duration_ms, rows, min], i) => ({ id: 'au' + i, member_id, token_id, tool, ok, error_code, duration_ms, rows, created_at: minutesAgo(min) })),
};

const demoAll = () => demoHas('equipo:manage');

const rand = n => Array.from({ length: n }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 55)]).join('');

export const demoApi = {
  async tokens(meId, all) {
    await delay(); const mine = demoMeId();
    return clone(demoState().tokens.filter(t => (all && demoAll()) || t.member_id === mine).sort((a, b) => b.created_at.localeCompare(a.created_at)));
  },
  async audit(meId, all) {
    await delay(); const mine = demoMeId();
    return clone(demoState().audit.filter(a => (all && demoAll()) || a.member_id === mine).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, AUDIT_LIMIT));
  },
  async people() { await delay(60); return table('member').list().map(m => ({ id: m.id, name: m.name })); },
  async create(label, days, write = false) {
    await delay(); const mine = demoMeId(), s = demoState();
    const m = table('member').get(mine);
    if (!m || m.auth_user_id === null || m.active === false) fail('Tu invitación todavía está pendiente: aceptala para crear tokens.');
    const l = String(label || '').trim();
    if (l.length < 1 || l.length > LABEL_MAX) fail(`El nombre del token va de 1 a ${LABEL_MAX} caracteres.`);
    if (!EXPIRY_OPTIONS.some(o => o.days === days)) fail('El vencimiento puede ser de 30, 90 o 365 días.');
    if (activeCount(s.tokens.filter(t => t.member_id === mine)) >= MAX_ACTIVE_TOKENS) fail(`Ya tenés ${MAX_ACTIVE_TOKENS} tokens vigentes. Revocá alguno para crear otro.`);
    const token = 'gf_pat_DEMO' + rand(39), id = uid('at');
    const row = { id, member_id: mine, kind: 'personal', label: l, token_prefix: token.slice(0, 10), scopes: write ? ['read', 'write'] : ['read'], expires_at: inDays(days), revoked_at: null, last_used_at: null, use_count: 0, created_at: new Date().toISOString() };
    s.tokens.push(row);
    return { id, token, prefix: row.token_prefix, expires_at: row.expires_at, scopes: row.scopes };
  },
  async revoke(id) {
    await delay(); const s = demoState(), t = s.tokens.find(x => x.id === id);
    if (!t) fail('No existe o no tenés acceso.', 'P0002');
    if (t.member_id !== demoMeId()) requirePerm('equipo:manage', 'Solo podés revocar tus propios tokens.');
    if (!t.revoked_at) t.revoked_at = new Date().toISOString();
  },
};
