// tasks: implementación de la demo (?demo) sobre la base en memoria. Devuelve y falla igual que ./real.js.
import * as A from '../../../core/src/agency.js';
import * as AI from '../../../core/src/task-ai.js';
import { EMPTY_TASK, MANAGE, NO_APPROVE, NO_EDIT, RANK, VIEW, WRITABLE, approves, doneAtFor } from './model.js';
import { LABELS, emitChange, pick } from '../../../ui/src/core.js';
import { delay, demoDb, demoHas, demoMeId, demoToday, deny, fail, nowIso, requirePerm, table } from '../demo/db.js';
import { ensureDemoBots, finishTaskBotRun, recordTaskBotRun } from '../../../core/src/bots.js';

/** approved_at / approved_by como los fija la base (c_task_approval): al entrar a «Aprobada», ahora y quien la mueve; al volver a «Pendiente»,
 *  nada; en el resto, lo que tenía. */
export const approvalFor = (status, prev, meId) => approves(status, prev) ? { approved_at: nowIso(), approved_by: meId || null }
  : (status === 'pending' || !prev) ? { approved_at: null, approved_by: null } : { approved_at: prev.approved_at ?? null, approved_by: prev.approved_by ?? null };

const T = () => table('task');

const demoVisible = t => demoHas(VIEW) || t.assigned_to === demoMeId();

const demoGet = id => { const t = T().get(id); if (!t || !demoVisible(t)) fail('No existe o no tenés acceso.', 'P0002'); return t; };

function demoValidate(t) {
  const title = String(t.title || '').trim();
  if (!title || title.length > 200) fail('El título es obligatorio (hasta 200 caracteres).');
  if (!LABELS.taskStatus[t.status]) fail('Estado de tarea inválido.');
  if (!(t.priority in RANK)) fail('Prioridad inválida.');
  if (t.start_date && t.end_date && t.end_date < t.start_date) fail('La finalización no puede ser anterior al inicio.');
  if (t.estimate_minutes != null && !(Number.isInteger(t.estimate_minutes) && t.estimate_minutes > 0)) fail('La estimación tiene que ser un número de horas mayor a cero.');
  if (t.project_id && !table('project').get(t.project_id)) fail('El proyecto no existe.', 'P0002');
  if (t.assigned_to && !table('member').get(t.assigned_to)) fail('La persona no existe.', 'P0002');
}

/** Texto y menciones de un comentario como los deja la base (o el error con su mensaje). */
function demoCommentFields(c) {
  const body = String(c.body ?? '').trim();
  if (!body) fail('Escribí el comentario.', '22023');
  if (body.length > 4000) fail('El comentario puede tener hasta 4000 caracteres.', '22023');
  const mentions = [...new Set((c.mentions || []).filter(Boolean))];
  if (mentions.length > 20) fail('Podés mencionar hasta 20 personas por comentario.', '22023');
  if (mentions.some(id => !demoDb.members.find(m => m.id === id && m.active))) fail('Solo podés mencionar a personas activas de la agencia.', '22023');
  return { body, mentions };
}

// ---- Grok como compañero en la demo (como 20261215000100_ai_teammates). No hay bot: el agente se simula.
const isAgentId = id => !!id && demoDb.members.some(m => m.id === id && m.kind === 'ai' && m.active);

const activeRun = taskId => table('task_ai_run').find(r => r.task_id === taskId && AI.isActive(r));

const runAt = () => new Date().toISOString();

/** Asignar/sacar: como private.task_ai_on_assign (cancela el pedido de otro y, si la nueva es un agente, se la da). */
function demoOnAssign(t, prevAssignee) {
  if (!t || t.assigned_to === prevAssignee) return;
  for (const r of table('task_ai_run').list(r => r.task_id === t.id && AI.isActive(r) && r.agent_id !== t.assigned_to))
    table('task_ai_run').update(r.id, { status: 'canceled', finished_at: runAt(), canceled_by: demoMeId() });
  if (isAgentId(t.assigned_to) && t.status !== 'done' && !activeRun(t.id)) {
    table('task_ai_run').insert({ task_id: t.id, status: 'queued', source: 'button', requested_by: demoMeId(), requested_at: runAt(), agent_id: t.assigned_to,
      message: null, started_at: null, finished_at: null, canceled_by: null, note: null, moved_from: null });
    const actor = demoDb.members.find(m => m.id === demoMeId())?.name || 'Equipo';
    const clientName = demoDb.clients.find(c => c.id === t.client_id)?.name || 'Agencia';
    recordTaskBotRun(demoDb, { task: t, botId: t.assigned_to, actorName: actor, clientName, today: demoToday() });
    emitChange('bot_run', 'demo');
    demoAgentWorks(t.id, t.assigned_to);
  }
}

/** El tablero lleva el cronómetro: como private.task_agent_status. */
function demoOnStatus(t, prevStatus, byAgent = false) {
  if (!t || t.status === prevStatus) return;
  const r = activeRun(t.id);
  if (!r) {
    if (t.status === 'in_progress' && byAgent && isAgentId(t.assigned_to))
      table('task_ai_run').insert({ task_id: t.id, status: 'working', source: 'bot', requested_by: demoMeId(), requested_at: runAt(), started_at: runAt(), agent_id: t.assigned_to,
        message: null, finished_at: null, canceled_by: null, note: null, moved_from: null });
    return;
  }
  if (t.status === 'in_progress' && r.status === 'queued') table('task_ai_run').update(r.id, { status: 'working', started_at: runAt() });
  else if (['review', 'done'].includes(t.status)) table('task_ai_run').update(r.id, { status: 'done', finished_at: runAt() });
  else if (t.status === 'pending' && r.status === 'working') table('task_ai_run').update(r.id, { status: 'failed', finished_at: runAt() });
}

/** El agente (simulado): a los 4 s la pasa a «En curso», a los 25 s comenta con su nombre y la deja «En revisión». */
function demoAgentWorks(taskId, agentId, { first = 4000, then = 25000 } = {}) {
  const mine = () => { const t = T().get(taskId); return t && t.assigned_to === agentId ? t : null; };
  const move = (status, note) => {
    const t = mine(); if (!t) return;
    const prev = t.status;
    T().update(taskId, { status, position: Math.max(-1, ...T().list(x => x.status === status).map(x => x.position)) + 1, done_at: doneAtFor(status, t) });
    demoOnStatus(T().get(taskId), prev, true);
    const r = table('task_ai_run').list(x => x.task_id === taskId).sort((a, b) => b.requested_at.localeCompare(a.requested_at))[0];
    if (r && note) table('task_ai_run').update(r.id, { note });
    emitChange('task', 'demo'); emitChange('task_ai_run', 'demo');
  };
  setTimeout(() => { const t = mine(); if (t && ['pending', 'approved'].includes(t.status)) move('in_progress', 'Leyendo el brief (simulado en la demo).'); }, first);
  setTimeout(() => {
    const t = mine(); if (!t || t.status !== 'in_progress') return;
    const botName = demoDb.members.find(m => m.id === agentId)?.name || 'El bot';
    const summary = `Listo: ${botName} dejó el borrador en la carpeta del cliente y pasó la tarea a revisión (corrida registrada en Bots).`;
    table('task_comment').insert({ task_id: taskId, author_id: agentId, body: summary, mentions: [], edited_at: null });
    emitChange('task_comment', 'demo');
    finishTaskBotRun(demoDb, taskId, summary);
    emitChange('bot_run', 'demo');
    move('review', 'Borrador listo para revisar por el equipo.');
  }, then);
}

export const demoApi = {
  async board() {
    await delay(320);
    ensureDemoBots(demoDb, demoToday());
    return {
      tasks: T().list(demoVisible),
      members: table('member').list().map(({ id, name, title, active, kind, ai_owner_id }) => ({ id, name, title, active, kind: kind || 'human', ai_owner_id: ai_owner_id || null })),
      projects: table('project').list().map(({ id, name, client_id, status, archived_at }) => ({ id, name, client_id, status, archived_at })),
      clients: table('client').list().map(({ id, name, is_internal, archived_at }) => ({ id, name, is_internal, archived_at })),
    };
  },
  async myOpenCount() { return T().list(t => t.assigned_to === demoMeId() && t.status !== 'done').length; },
  async save(_, task) {
    await delay();
    requirePerm(MANAGE, NO_EDIT);
    const values = pick(task, WRITABLE);
    const prev = task.id ? demoGet(task.id) : null, next = { ...(prev || EMPTY_TASK), ...values };
    if ('title' in values) next.title = values.title = String(values.title).trim();
    demoValidate(next);
    if ('project_id' in values) values.client_id = values.project_id ? table('project').get(values.project_id).client_id : null;   // trigger de la base
    if ('status' in values) values.done_at = doneAtFor(values.status, prev);
    Object.assign(values, approvalFor(next.status, prev, demoMeId()));
    if (prev) {
      const row = T().update(task.id, values);
      demoOnStatus(row, prev.status); demoOnAssign(row, prev.assigned_to);
      return row;
    }
    if (!('position' in values)) values.position = Math.max(0, ...T().list(t => t.status === next.status).map(t => t.position + 1));
    const { id: _id, ...blank } = EMPTY_TASK;
    const row = T().insert({ ...blank, client_id: null, done_at: null, approved_at: null, approved_by: null, ...values, created_by: demoMeId() });
    demoOnAssign(row, null);
    return row;
  },
  async move(_, id, { status, position }) {
    await delay(150);
    const t = demoGet(id);
    if (!demoHas(MANAGE) && t.assigned_to !== demoMeId()) deny(NO_EDIT);
    if (!LABELS.taskStatus[status] || !Number.isFinite(position)) fail('Estado o posición inválidos.');
    if (approves(status, t) && !demoHas(MANAGE)) deny(NO_APPROVE);
    const row = T().update(id, { status, position, done_at: doneAtFor(status, t), ...approvalFor(status, t, demoMeId()) });
    demoOnStatus(row, t.status);
    return row;
  },
  async requestChanges(task, message, position) {
    await delay();
    requirePerm(MANAGE, NO_EDIT);
    const current = demoGet(task.id);
    if (current.status !== 'review' || current.review_version !== task.review_version)
      fail('La revisión cambió. Volvé a abrir la tarea antes de pedir cambios.');
    if (!message.trim() || message.length > 2000) fail('Escribí los cambios en hasta 2000 caracteres.');
    const who = current.assigned_to && table('member').get(current.assigned_to);
    const body = who && !message.startsWith('@' + who.name) ? '@' + who.name + ' ' + message : message;
    const fields = demoCommentFields({ body, mentions: who ? [who.id] : [] });
    const status = who?.kind === 'ai' ? 'pending' : 'in_progress';
    const row = T().update(task.id, { status, position, done_at: null, ...approvalFor(status, current, demoMeId()) });
    table('task_comment').insert({ task_id: task.id, author_id: demoMeId(), ...fields, edited_at: null });
    demoOnStatus(row, current.status);
    if (status === 'pending') demoAgentWorks(row.id, row.assigned_to, { first: 3000, then: 20000 });
    return row;
  },
  async remove(_, id) {
    await delay(); requirePerm(MANAGE, NO_EDIT); demoGet(id);
    for (const e of table('time_entry').rows()) if (e.task_id === id) e.task_id = null;   // en la base: ON DELETE SET NULL
    T().remove(id);
  },
  // ---- el cronómetro de los agentes (task_ai_run, solo lectura): lo mueven demoOnAssign / demoOnStatus / demoAgentWorks
  async aiRuns() { return table('task_ai_run').list(r => { const t = T().get(r.task_id); return t && demoVisible(t); }); },
  // ---- comentarios (mismas reglas y mensajes que private.task_comment_biu y la RLS)
  async commentCounts() { const out = {}; for (const c of table('task_comment').list(c => { const t = T().get(c.task_id); return t && demoVisible(t); })) out[c.task_id] = (out[c.task_id] || 0) + 1; return out; },
  async comments(_, taskId) { await delay(120); demoGet(taskId); return table('task_comment').list(c => c.task_id === taskId).sort((a, b) => a.created_at.localeCompare(b.created_at)); },
  async addComment(_, c) {
    await delay(); demoGet(c.task_id);
    const row = table('task_comment').insert({ task_id: c.task_id, author_id: demoMeId(), ...demoCommentFields(c), edited_at: null });
    // @agente: le llega el mensaje (private.task_comment_ai). En la demo, si la tarea es suya y la dejó en «Pendiente» esperando, la retoma.
    const t = T().get(c.task_id);
    for (const id of row.mentions || []) if (isAgentId(id) && t?.assigned_to === id && t.status === 'pending') demoAgentWorks(t.id, id, { first: 3000, then: 20000 });
    return row;
  },
  async editComment(_, id, c) {
    await delay();
    const cur = table('task_comment').get(id);
    if (!cur || cur.author_id !== demoMeId() || !demoVisible(T().get(cur.task_id) || {})) fail('No existe o no tenés acceso.', 'P0002');
    const f = demoCommentFields(c);
    return table('task_comment').update(id, { ...f, edited_at: f.body !== cur.body ? nowIso() : cur.edited_at });
  },
  async deleteComment(_, id) {
    await delay();
    const cur = table('task_comment').get(id), t = cur && T().get(cur.task_id);
    if (!cur || !t || !demoVisible(t) || !(cur.author_id === demoMeId() || demoHas(MANAGE))) fail('No existe o no tenés acceso.', 'P0002');
    table('task_comment').remove(id);
  },
  async assigneeMinutes(_, task) {
    await delay(80);
    if (!task.project_id || !task.assigned_to) return null;
    if (!(demoHas(VIEW) || demoHas('proyectos:view')) && task.assigned_to !== demoMeId()) return null;
    return A.sum(table('time_entry').list(e => e.task_id === task.id && e.member_id === task.assigned_to), e => e.minutes);
  },
  async logged(_, task) {
    await delay(120);
    const all = demoHas(VIEW) || demoHas('proyectos:view');   // igual que project_usage; si no, solo las propias
    return A.sum(table('time_entry').list(e => e.task_id === task.id && (all || e.member_id === demoMeId())), e => e.minutes);
  },
};
