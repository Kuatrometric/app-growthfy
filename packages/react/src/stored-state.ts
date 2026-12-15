// Estado que sobrevive a recargar: se guarda en localStorage con una clave. Agnóstico: no sabe qué se guarda.
import { useCallback, useState } from 'react';

/** Un almacén con la forma de localStorage (así se prueba en Node sin DOM). */
export interface StorageLike { getItem(key: string): string | null; setItem(key: string, value: string): void }

const local = (): StorageLike | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };

/** Lee un valor guardado y lo valida; si no hay, no se puede leer o no pasa `parse`, devuelve `fallback`. */
export function readStored<T>(key: string, fallback: T, parse: (raw: string) => T | undefined, storage: StorageLike | null = local()): T {
  try {
    const raw = storage?.getItem(key);
    if (raw == null) return fallback;
    const v = parse(raw);
    return v === undefined ? fallback : v;
  } catch { return fallback; }
}

/** Guarda un valor (sin romper si el navegador no deja: modo privado, cuota llena). */
export function writeStored(key: string, value: string, storage: StorageLike | null = local()): void {
  try { storage?.setItem(key, value); } catch { /* sin almacenamiento: vale solo para esta visita */ }
}

/**
 * useState que se guarda en localStorage con `key`. `parse` convierte lo guardado (y descarta lo que no sirve);
 * `format` lo convierte a texto (por defecto, String).
 */
export function useStoredState<T>(key: string, fallback: T, parse: (raw: string) => T | undefined, format: (v: T) => string = String): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => readStored(key, fallback, parse));
  const set = useCallback((v: T) => { setValue(v); writeStored(key, format(v)); }, [key, format]);
  return [value, set];
}
