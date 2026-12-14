// notifications: cómo la pantalla le habla a la API. En la demo (?demo) usa ./demo.js; si no, ./real.js.
import { demo } from '../runtime.js';
import { realApi } from './real.js';
import { demoApi } from './demo.js';

export const api = () => (demo ? demoApi : realApi);
export { realApi } from './real.js';
export { demoApi } from './demo.js';
