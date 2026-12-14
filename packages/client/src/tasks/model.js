// tasks: reglas, textos y datos que comparten la pantalla (apps/app/features/tasks/) y la demo. Sin red.
import { nowIso } from '../demo/db.js';

export const VIEW = 'tareas:view', MANAGE = 'tareas:manage';

export const NO_EDIT = 'No tenés permiso para editar esta tarea.';

export const NO_APPROVE = 'Solo quien gestiona las tareas puede aprobarlas.';

export const RANK = { urgent: 3, high: 2, normal: 1, low: 0 };

export const EMPTY_TASK = { id: null, title: '', description: '', status: 'pending', priority: 'normal', start_date: '', end_date: '', assigned_to: '', project_id: '',
  estimate_minutes: null, out_of_scope: false, position: 0 };

/** done_at según el cambio de estado: se fija al pasar a «Terminada» y se limpia si sale de ahí. */
export const doneAtFor = (status, prev) => status === 'done' ? (prev?.status === 'done' && prev.done_at ? prev.done_at : nowIso()) : null;

/** ¿Este cambio aprueba la tarea? (entra a «Aprobada» desde otro estado o se crea aprobada). Pide tareas:manage. */
export const approves = (status, prev) => status === 'approved' && prev?.status !== 'approved';

export const WRITABLE = ['title', 'description', 'status', 'priority', 'assigned_to', 'project_id', 'start_date', 'end_date', 'estimate_minutes', 'out_of_scope', 'position'];
