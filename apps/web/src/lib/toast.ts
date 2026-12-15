// Avisos de resultado (toasts) para cualquier feature: toast('success', 'Gasto cargado', 'Pauta Meta · $ 520.000,00').
// Un store chico fuera de React: se puede llamar desde un onSuccess sin pasar nada por props. Lo pinta components/toaster.tsx.
// Mismas duraciones que la app de Alpine (apps/app/js/shell.js → toast): el error se queda 10 s para que no se pierda; éxito e info, 5 s.
import { logEvent } from '@growthfy/ui/devlog.js';

export type ToastCategory = 'success' | 'error' | 'info' | 'warning';
export interface Toast { id: number; category: ToastCategory; title: string; description?: string; duration: number; closing: boolean }

let toasts: readonly Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = (next: readonly Toast[]) => { toasts = next; for (const l of listeners) l(); };

export const toastDuration = (category: ToastCategory) => (category === 'error' ? 10000 : 5000);

/** Muestra un aviso y devuelve su id. */
export function toast(category: ToastCategory, title: string, description?: string, duration = toastDuration(category)): number {
  // Los errores que ve la persona quedan en el registro (se adjuntan a «Reportar un error»), igual que en Alpine.
  if (category === 'error') logEvent('warn', 'toast', title + (description ? ': ' + description : ''));
  const id = nextId++;
  emit([...toasts, { id, category, title, description, duration, closing: false }]);
  return id;
}

/** Empieza a cerrar un aviso: queda marcado (la animación de salida de Basecoat) hasta que removeToast lo saca. */
export const closeToast = (id: number) => emit(toasts.map(t => (t.id === id && !t.closing ? { ...t, closing: true } : t)));
export const removeToast = (id: number) => emit(toasts.filter(t => t.id !== id));

export const toastStore = {
  subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  getSnapshot: () => toasts,
};
