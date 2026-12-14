// bots: cómo la pantalla le habla a la API. En la demo (?demo) usa ./demo.js; si no, ./real.js.
import { demoApi } from './demo.js';

export const api = () => demoApi;
export { demoApi } from './demo.js';
