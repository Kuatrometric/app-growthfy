// bots: implementación de la demo (?demo) sobre la base en memoria. Devuelve y falla igual que ./real.js.
import { FLOW_TRIGGERS, GATEWAY_MODELS, createCustomAgencyBot, ensureDemoBots, executeDemoChatTurn, saveDemoBotsState, syncBotMembers } from '../../../core/src/bots.js';
import { app } from '../../../ui/src/core.js';
import { delay, demoDb, demoHas, demoToday, deny, fail, table } from '../demo/db.js';

// El prototipo solo existe en la demo. Las cuentas reales administran agentes desde Equipo.
const canDemoAdmin = () => demoHas('equipo:manage') || demoHas('agencia:manage') || demoHas('ia:manage');

export const demoApi = {
  async state() {
    await delay(90);
    const { bots, runs, memory, flows, messages, sandbox } = ensureDemoBots(demoDb, demoToday());
    const roles = table('role').list();
    const clients = table('client').list(c => !c.is_internal && !c.archived_at && c.status !== 'churned');
    return {
      bots: bots.map(b => ({ ...b, tools: (b.tools || []).map(t => ({ ...t })), scope_clients: [...(b.scope_clients || [])], quick_prompts: [...(b.quick_prompts || [])] })),
      runs: runs.map(r => ({ ...r, steps: (r.steps || []).map(s => ({ ...s })), rejected_calls: [...(r.rejected_calls || [])] })),
      memory: memory.map(m => ({ ...m })),
      flows: flows.map(f => ({ ...f })),
      messages: messages.map(m => ({ ...m, tools_used: [...(m.tools_used || [])] })),
      sandbox: sandbox ? { ...sandbox, files: (sandbox.files || []).map(f => ({ ...f })) } : null,
      roles,
      clients,
    };
  },
  async createBot(_, payload) {
    await delay(160);
    if (!canDemoAdmin()) deny('Solo quien administra la agencia, el equipo o la IA puede crear un bot nuevo.');
    const name = String(payload?.name || '').trim();
    if (name.length < 2) fail('Escribí un nombre de al menos 2 caracteres.', '22023');
    ensureDemoBots(demoDb, demoToday());
    if (demoDb.bots_catalog.some(b => b.name.toLowerCase() === name.toLowerCase())) fail('Ya hay un bot con ese nombre en la agencia.', '23505');
    return createCustomAgencyBot(demoDb, { ...payload, authorName: app().me?.name || 'Equipo' });
  },
  async updateBot(_, id, patch) {
    await delay(120);
    if (!canDemoAdmin()) deny('Solo quien administra la agencia, el equipo o la IA puede cambiar la configuración de un bot.');
    ensureDemoBots(demoDb, demoToday());
    const b = demoDb.bots_catalog.find(x => x.id === id);
    if (!b) fail('No se encontró ese bot.', 'P0002');
    if (patch.role_id) {
      const r = demoDb.roles.find(x => x.id === patch.role_id);
      if (!r || (r.perms || []).includes('*')) fail('Elegí un rol acotado: un bot no puede tener el rol de dueño.', '22023');
      b.role_id = patch.role_id;
    }
    if (patch.active != null) b.active = !!patch.active;
    if (patch.model) {
      const gm = GATEWAY_MODELS.find(m => m.id === patch.model);
      b.model = patch.model;
      if (gm) b.model_label = gm.label.split(' · ')[0];
    }
    if (patch.scope_mode) b.scope_mode = patch.scope_mode;
    if (Array.isArray(patch.scope_clients)) b.scope_clients = [...patch.scope_clients];
    syncBotMembers(demoDb);
    saveDemoBotsState(demoDb);
    return { ...b };
  },
  async sendMessage(_, { bot_id, text, client_id }) {
    await delay(650);
    ensureDemoBots(demoDb, demoToday());
    const bot = demoDb.bots_catalog.find(b => b.id === bot_id);
    if (!bot) fail('No se encontró ese bot.', 'P0002');
    if (!bot.active) fail('Este bot está apagado: prendelo antes de darle trabajo.', '22023');
    return executeDemoChatTurn(demoDb, {
      botId: bot_id,
      text,
      clientId: client_id || null,
      authorId: app().me?.id || 'm1',
      authorName: app().me?.name || 'Equipo',
      hoursOn: app().hoursOn,
    });
  },
  async createFlow(_, payload) {
    await delay(140);
    const name = String(payload?.name || '').trim();
    const instructions = String(payload?.instructions || '').trim();
    if (name.length < 3) fail('Escribí un nombre corto para el flujo.', '22023');
    if (instructions.length < 10) fail('Describí qué tiene que hacer el bot cuando corra este flujo.', '22023');
    ensureDemoBots(demoDb, demoToday());
    const trig = FLOW_TRIGGERS.find(t => t.id === payload.trigger_id) || FLOW_TRIGGERS[0];
    const row = {
      id: 'fl-' + Date.now(),
      bot_id: payload.bot_id,
      name,
      trigger_id: trig.id,
      trigger_label: trig.label,
      active: true,
      last_run_label: 'Sin ejecuciones todavía',
      runs_count: 0,
      instructions,
      created_by: app().me?.name || 'Equipo',
    };
    demoDb.bot_flows.unshift(row);
    saveDemoBotsState(demoDb);
    return row;
  },
  async toggleFlow(_, id, active) {
    await delay(90);
    ensureDemoBots(demoDb, demoToday());
    const fl = demoDb.bot_flows.find(f => f.id === id);
    if (!fl) fail('No se encontró ese flujo.', 'P0002');
    fl.active = !!active;
    saveDemoBotsState(demoDb);
    return fl;
  },
  async deleteFlow(_, id) {
    await delay(90);
    ensureDemoBots(demoDb, demoToday());
    const idx = demoDb.bot_flows.findIndex(f => f.id === id);
    if (idx >= 0) demoDb.bot_flows.splice(idx, 1);
    saveDemoBotsState(demoDb);
  },
  async runFlow(_, id) {
    await delay(550);
    ensureDemoBots(demoDb, demoToday());
    const fl = demoDb.bot_flows.find(f => f.id === id);
    if (!fl) fail('No se encontró ese flujo.', 'P0002');
    const bot = demoDb.bots_catalog.find(b => b.id === fl.bot_id);
    if (!bot?.active) fail(`Prendé a ${bot?.name || 'este bot'} antes de ejecutar sus flujos.`, '22023');
    fl.runs_count = (fl.runs_count || 0) + 1;
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    fl.last_run_label = `Hoy ${hhmm}`;
    return executeDemoChatTurn(demoDb, {
      botId: bot.id,
      text: `[Flujo: ${fl.name}] ${fl.instructions}`,
      clientId: null,
      authorId: app().me?.id || 'm1',
      authorName: `${app().me?.name || 'Equipo'} (ejecutó flujo)`,
      hoursOn: app().hoursOn,
    });
  },
  async addMemory(_, entry) {
    await delay(120);
    const note = String(entry?.note || '').trim();
    if (note.length < 6) fail('Escribí un criterio claro (al menos 6 caracteres).', '22023');
    ensureDemoBots(demoDb, demoToday());
    const client = entry.client_id ? demoDb.clients.find(c => c.id === entry.client_id) : null;
    const row = {
      id: 'bm-' + Date.now(),
      bot_id: entry.bot_id,
      client_id: client?.id || null,
      client_name: client?.name || 'Toda la agencia',
      author_name: app().me?.name || 'Equipo',
      created_at: new Date().toISOString(),
      note,
    };
    demoDb.bot_memory.unshift(row);
    saveDemoBotsState(demoDb);
    return row;
  },
  async removeMemory(_, id) {
    await delay(100);
    ensureDemoBots(demoDb, demoToday());
    const idx = demoDb.bot_memory.findIndex(m => m.id === id);
    if (idx >= 0) demoDb.bot_memory.splice(idx, 1);
    saveDemoBotsState(demoDb);
  },
  async resolveRun(_, id, decision) {
    await delay(160);
    ensureDemoBots(demoDb, demoToday());
    const run = demoDb.bot_runs.find(r => r.id === id);
    if (!run) fail('No se encontró esa corrida.', 'P0002');
    const who = app().me?.name || 'Equipo';
    if (decision === 'approve') {
      run.status = 'done';
      run.duration_sec = (run.duration_sec || 18) + 14;
      run.tokens = (run.tokens || 31000) + 22000;
      run.output = `Aprobado por ${who}: el pedido quedó marcado fuera de alcance y se dejó nota en FitBox Gimnasios para cotizarlo por separado.`;
      for (const s of run.steps || []) if (s.status === 'waiting_approval') s.status = 'done';
      run.steps.push({ bot_id: 'bot-coordinador', label: `Reanudó el workflow tras OK de ${who} y actualizó la tarea`, status: 'done', sec: 14, tokens: 22000, model: 'GPT-6.1 Terra' });
    } else {
      run.status = 'canceled';
      run.output = `Frenado por ${who}: no se aplicaron cambios sobre la tarea.`;
      for (const s of run.steps || []) if (s.status === 'waiting_approval') s.status = 'canceled';
    }
    saveDemoBotsState(demoDb);
    return run;
  },
};
