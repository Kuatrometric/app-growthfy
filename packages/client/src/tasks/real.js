// tasks: implementación real (Supabase: tablas, RPC y Edge Functions). Misma interfaz que ./demo.js (lo vigila tests/client-contract.test.mjs).
import * as A from '../../../core/src/agency.js';
import { VIEW, WRITABLE, doneAtFor } from './model.js';
import { addDays, app, check, db, pick } from '../../../ui/src/core.js';
import { fail } from '../demo/db.js';
import { usage } from '../queries.js';

// ---------------------------------------------------------------------------
// Datos: Supabase real o demo en memoria (misma interfaz y mismos errores)
// ---------------------------------------------------------------------------
export const realApi = {
  async board(tid, meId) {
    let tq = db.from('task').select('*').eq('tenant_id', tid).order('position');
    if (!app().has(VIEW)) tq = tq.eq('assigned_to', meId);
    const [tasks, members, projects, clients] = await Promise.all([
      tq,
      db.from(app().memberTable).select('id, name, title, active, kind, ai_owner_id').eq('tenant_id', tid).order('name'),   // con los agentes de IA
      db.from('project').select('id, name, client_id, status, archived_at').eq('tenant_id', tid).order('name'),
      db.from('client').select('id, name, is_internal, archived_at').eq('tenant_id', tid).order('name'),
    ]).then(r => r.map(check));
    return { tasks, members, projects, clients };
  },
  async myOpenCount(tid, meId) {
    const { count, error } = await db.from('task').select('id', { count: 'exact', head: true }).eq('tenant_id', tid).eq('assigned_to', meId).neq('status', 'done');
    if (error) throw error; return count || 0;
  },
  async save(tid, task, prev) {
    const { id } = task, values = pick(task, WRITABLE);
    if ('status' in values) values.done_at = doneAtFor(values.status, prev);
    const q = id ? db.from('task').update(values).eq('tenant_id', tid).eq('id', id)
                 : db.from('task').insert({ ...values, tenant_id: tid, created_by: app().me.id });
    return check(await q.select().single());
  },
  async move(tid, id, { status, position }, prev) {
    return check(await db.from('task').update({ status, position, done_at: doneAtFor(status, prev) }).eq('tenant_id', tid).eq('id', id).select().single());
  },
  async requestChanges(task, message, position) {
    return check(await db.rpc('request_task_changes', {
      p_task_id: task.id, p_version: task.review_version, p_message: message, p_position: position,
    }));
  },
  async remove(tid, id) { check(await db.from('task').delete().eq('tenant_id', tid).eq('id', id).select('id').single()); },
  // ---- pedidos a la IA (solo lectura directa; pedir y cancelar van por RPC, que validan y avisan con el webhook)
  async aiRuns(tid) {
    const { data, error } = await db.from('task_ai_run').select('id, task_id, status, source, requested_by, requested_at, started_at, finished_at, canceled_by, note, agent_id, message')
      .eq('tenant_id', tid).order('requested_at', { ascending: false }).limit(5000);
    if (error) return [];   // sin la migración 20261212000100: sin pedidos
    return data || [];
  },
  /** Minutos cargados en la tarea por todo el equipo (project_usage, con tareas:view o proyectos:view); sin esos permisos, solo los propios. */
  // ---- comentarios
  async commentCounts(tid) {
    const { data, error } = await db.from('task_comment').select('task_id').eq('tenant_id', tid).limit(20000);
    if (error) return {};   // sin la migración de comentarios: sin contador
    const out = {}; for (const r of data || []) out[r.task_id] = (out[r.task_id] || 0) + 1; return out;
  },
  async comments(tid, taskId) {
    return check(await db.from('task_comment').select('id, task_id, author_id, body, mentions, edited_at, created_at').eq('tenant_id', tid).eq('task_id', taskId).order('created_at'));
  },
  async addComment(tid, c) { return check(await db.from('task_comment').insert({ tenant_id: tid, task_id: c.task_id, body: c.body, mentions: c.mentions }).select().single()); },
  async editComment(tid, id, c) {
    const rows = check(await db.from('task_comment').update({ body: c.body, mentions: c.mentions }).eq('tenant_id', tid).eq('id', id).select());
    if (!rows?.length) fail('No existe o no tenés acceso.', 'P0002'); return rows[0];
  },
  async deleteComment(tid, id) {
    const rows = check(await db.from('task_comment').delete().eq('tenant_id', tid).eq('id', id).select('id'));
    if (!rows?.length) fail('No existe o no tenés acceso.', 'P0002');
  },
  /** Minutos de la persona asignada en la tarea (para «¿Cuánto te llevó?»); null si no se puede saber. */
  async assigneeMinutes(tid, task) {
    if (!task.project_id || !task.assigned_to) return null;
    if (app().hasAny(VIEW, 'proyectos:view')) {
      const rows = await usage('2000-01-01', addDays(app().today, 366), [task.project_id]);
      return A.sum(rows.filter(r => r.task_id === task.id && r.member_id === task.assigned_to), r => r.minutes);
    }
    if (task.assigned_to !== app().me.id) return null;
    return A.sum(check(await db.from('time_entry').select('minutes').eq('tenant_id', tid).eq('task_id', task.id).eq('member_id', app().me.id)), e => e.minutes);
  },
  async logged(tid, task) {
    if (!task.project_id) return 0;   // toda hora cuelga de un proyecto: sin proyecto no puede haber horas
    if (app().hasAny(VIEW, 'proyectos:view')) {
      const rows = await usage('2000-01-01', addDays(app().today, 366), [task.project_id]);
      return A.sum(rows.filter(r => r.task_id === task.id), r => r.minutes);
    }
    const rows = check(await db.from('time_entry').select('id, minutes').eq('tenant_id', tid).eq('task_id', task.id).eq('member_id', app().me.id));
    return A.sum(rows, e => e.minutes);
  },
};
