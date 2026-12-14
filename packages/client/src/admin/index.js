// admin: cómo el backoffice le habla a la API. En la demo (?demo) usa ./demo.js; si no, ./real.js.
import { demo } from '../../../ui/src/core.js';
import { realApi } from './real.js';
import { demoApi } from './demo.js';

export const api = () => (demo ? demoApi : realApi);
export { realApi, demoApi };
