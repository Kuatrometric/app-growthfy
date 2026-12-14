// time: reglas, textos y datos que comparten la pantalla (apps/app/features/time/) y la demo. Sin red.


export const P = { OWN: 'horas:own', ALL: 'horas:view_all', MANAGE: 'horas:manage_all' };

export const MAX_MIN = 1440;

export const MSG = {
  own: 'Solo podés cargar y editar tus propias horas.',
  invoiced: 'Esta hora ya se facturó.',
  noPerm: 'No tenés permiso para cargar horas.',
};

/** Valida una entrada como la base. Devuelve el mensaje de error o null. ctx = { today, project, task, checkProject } */
export function validateEntry(e, { today, project, task, checkProject = true } = {}) {
  if (!e.project_id) return 'Elegí un proyecto.';
  if (checkProject) {
    if (!project) return 'El proyecto no existe o no tenés acceso.';
    if (project.archived_at || project.status === 'cancelled') return 'No se pueden cargar horas en un proyecto archivado o cancelado.';
  }
  if (e.task_id && task && task.project_id !== e.project_id) return 'Esa tarea no es de ese proyecto.';
  if (!Number.isInteger(e.minutes) || e.minutes < 1 || e.minutes > MAX_MIN) return 'La duración tiene que ser de 1 minuto a 24 horas.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date || '')) return 'Elegí la fecha.';
  if (today && e.date > today) return 'No se pueden cargar horas en una fecha futura.';
  if (e.note && String(e.note).length > 1000) return 'La nota es demasiado larga (máximo 1000 caracteres).';
  return null;
}

export const byDateDesc = (a, b) => b.date.localeCompare(a.date) || String(b.created_at || '').localeCompare(String(a.created_at || '')) || String(b.id).localeCompare(String(a.id));
