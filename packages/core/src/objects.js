// Utilidades de objetos sin DOM ni red: armar un patch con solo las claves que corresponden.

/** Copia de `o` solo con las claves que tiene de `keys` (para armar un patch). */
export const pick = (o, keys) => Object.fromEntries(keys.filter(k => k in o).map(k => [k, o[k]]));
/** Fila con exactamente las columnas `cols` (las que faltan, en null): para insertar en una tabla. */
export const pickCols = (o, cols) => Object.fromEntries(cols.map(k => [k, o[k] ?? null]));
