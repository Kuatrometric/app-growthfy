// Lo que comparten las pestañas de Configuración: los pasos del onboarding con su clave, la clave del formulario y las props de cada pestaña.
import { ONBOARDING_TEMPLATE } from '@growthfy/client/demo/seed.js';
import type { Form, OnbStep } from '../types.ts';

let onbSeq = 0;
/** Los pasos del onboarding con una clave estable para la lista (la de fábrica si no hay propia). */
export const onbItems = (list: string[] | null | undefined): OnbStep[] => ((list || ONBOARDING_TEMPLATE) as string[]).map(title => ({ k: ++onbSeq, title }));
export const isFactory = (onb: OnbStep[]) => JSON.stringify(onb.map(x => x.title.trim())) === JSON.stringify(ONBOARDING_TEMPLATE);
/** La clave del formulario: sirve para saber si hay cambios. */
export const keyOf = (f: Form | null) => { if (!f) return ''; const { onb, ...rest } = f; return JSON.stringify([rest, onb.map(x => x.title)]); };

/** Lo que se ve de cada campo: el error después de intentar guardar (los de contacto, emisor, CUIT y logo también al escribir). */
export type ErrOf = (k: string) => string;
export interface TabProps { f: Form; set: (patch: Partial<Form>) => void; err: ErrOf; busy: boolean }

/** Un campo con su etiqueta, su error y su ayuda (ids: ag-<id>, ag-<id>-err, ag-<id>-h). */
export const fieldIds = (id: string, err: string, hint = false) => ({ id: 'ag-' + id, 'aria-invalid': err ? true : undefined, 'aria-describedby': 'ag-' + id + '-err' + (hint ? ' ag-' + id + '-h' : '') });
