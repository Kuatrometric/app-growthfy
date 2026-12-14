// capacity: reglas, textos y datos que comparten la pantalla (apps/app/features/capacity/) y la demo. Sin red.


export const P = { VIEW: 'equipo:view', MANAGE: 'capacidad:manage', H_ALL: 'horas:view_all', H_OWN: 'horas:own' };

export const MAX_WEEK_MIN = 10080;

export const MSG = { noPerm: 'No tenés permiso para planificar.' };

// ================================================================ funciones puras (apps/app/features/capacity/capacity.test.mjs)
export const akey = (member_id, project_id, week_start) => member_id + '|' + project_id + '|' + week_start;
