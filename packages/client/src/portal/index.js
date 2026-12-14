// portal: cómo el portal público le habla a la API. En la demo (?demo) usa ./demo.js; si no, ./real.js.
// La demo se importa solo en ?demo: el portal real no descarga la base en memoria.
import { realApi } from './real.js';
import { demo } from '../runtime.js';

export const api = async () => (demo ? (await import('./demo.js')).demoApi : realApi);
export { realApi };
