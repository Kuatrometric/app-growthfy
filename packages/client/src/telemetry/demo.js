// telemetry: en la demo (?demo) no se registran visitas ni errores. Misma interfaz que ./real.js.
const none = async () => ({ data: null, error: null });

export const demoApi = { visit: none, log: none };
