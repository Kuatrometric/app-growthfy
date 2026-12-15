// Atajos de teclado de una pantalla. Agnóstico: no sabe qué hace cada tecla, solo cuándo no corresponde atenderla.
import { useEffect, useRef } from 'react';

/** Lo mínimo de un KeyboardEvent que hace falta para decidir (así se prueba en Node sin DOM). */
export interface KeyLike {
  key: string;
  metaKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  target?: unknown;
}

const EDITABLE = 'input, textarea, select, [contenteditable]';

/**
 * Un atajo de una tecla no se atiende si viene con un modificador, si hay un diálogo abierto o si la persona está escribiendo.
 * `dialogOpen` permite decidirlo sin DOM; por defecto mira si hay un <dialog open> en la página.
 */
export function shortcutBlocked(e: KeyLike, dialogOpen: () => boolean = () => typeof document !== 'undefined' && !!document.querySelector('dialog[open]')): boolean {
  if (e.metaKey || e.ctrlKey || e.altKey) return true;
  if (dialogOpen()) return true;
  const t = e.target as { closest?: (s: string) => unknown } | null | undefined;
  return !!t?.closest?.(EDITABLE);
}

/** Cmd+Enter o Ctrl+Enter: el atajo para guardar un formulario, que sí se atiende mientras se escribe. */
export const isSubmitShortcut = (e: KeyLike) => !!(e.metaKey || e.ctrlKey) && e.key === 'Enter';

/**
 * Escucha el teclado mientras `enabled` sea verdadero y llama a `onKey` con cada tecla.
 * El handler se lee de una ref: puede cambiar en cada render sin volver a suscribirse.
 */
export function useShortcuts(onKey: (e: KeyboardEvent) => void, enabled = true): void {
  const ref = useRef(onKey);
  ref.current = onKey;
  useEffect(() => {
    if (!enabled) return;
    const listener = (e: KeyboardEvent) => ref.current(e);
    addEventListener('keydown', listener);
    return () => removeEventListener('keydown', listener);
  }, [enabled]);
}
