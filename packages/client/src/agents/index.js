// Integrantes de IA (20261214000100_ai_agents, 20261215000100_ai_teammates): datos para Equipo (apps/app/features/team/team.js). Una IA es un integrante más
// que entra por el MCP en vez de por email: su «contraseña» es su token (va a la bóveda de su Grok Bot) y, opcional, la rutina (URL + key del
// webhook de su Grok Bot) a donde le llegan las tareas que se le asignan y los mensajes con @. Sin pantalla propia: todo se hace en Equipo.
// Permisos (la base los vuelve a validar): crear y editar agentes pide equipo:manage, o ia:manage si el rol del agente no tiene permisos que
// quien lo administra no tenga (20261218000100_no_money); el token y la rutina, lo mismo o ser su dueño.
// En la demo (?demo) usa ./demo.js; si no, ./real.js. Lo usa Equipo como agentsApi().
import { demo } from '../../../ui/src/core.js';
import { realApi } from './real.js';
import { demoApi } from './demo.js';

export const api = () => (demo ? demoApi : realApi);
export { realApi } from './real.js';
export { demoApi } from './demo.js';
