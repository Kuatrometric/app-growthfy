// Una IA del equipo: nombre, rol y de quién es; su acceso por MCP (token, que se muestra una sola vez) y a dónde se le avisa
// (Growthfy Watch o su propia rutina, con «Probar avisos»). Edita quien administra el equipo, o con ia:manage si la base dice can_admin.
import { useEffect, useRef, useState } from 'react';
import { api as agentsApi } from '@growthfy/client/agents/index.js';
import { authValue, endpointProblem, routineInstructions } from '@growthfy/core/agents.js';
import { mcpUrl } from '@growthfy/core/assistant.js';
import { Dialog } from '../../../components/dialog.tsx';
import { Icon } from '../../../components/icon.tsx';
import { cfg } from '../../../lib/env.ts';
import { useFormat } from '../../../lib/format.ts';
import { toast } from '../../../lib/toast.ts';
import { explain, useAgentAction, type AgentPatch } from '../api/team-actions.ts';
import type { Agent, TeamData } from '../types.ts';
import { allowedAiRoles, copyText, useMyPerms, type TeamView } from './shared.ts';

interface Props { id: string; data: TeamData; view: TeamView; onClose: () => void }

export function AgentDrawer({ id, data, view, onClose }: Props) {
  const agent = data.agents.find(a => a.id === id);
  return agent ? <AgentCard agent={agent} data={data} view={view} onClose={onClose} /> : null;
}

const draftOf = (a: Agent) => ({ name: a.name, role: a.role?.id ?? '', owner: a.owner?.id ?? '' });
const NO_HOOK = { open: false, url: '', auth: '', error: '' };
type Tone = '' | 'ok' | 'bad';

function AgentCard({ agent: ag, data, view, onClose }: Omit<Props, 'id'> & { agent: Agent }) {
  const { fmt } = useFormat();
  const mine = useMyPerms();
  const aiRoles = allowedAiRoles(data.roles, view.canManage, mine);
  const owners = data.members.filter(m => m.active !== false);
  const [ed, setEd] = useState(() => draftOf(ag));
  const [error, setError] = useState('');
  const [reveal, setReveal] = useState('');
  const [hook, setHook] = useState(NO_HOOK);
  const [test, setTest] = useState<{ busy: boolean; text: string; tone: Tone }>({ busy: false, text: '', tone: '' });
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);
  const action = useAgentAction();
  const busy = action.isPending;
  const canEdit = view.canManage || (view.canManageAI && ag.can_admin);
  const url = mcpUrl(cfg.SUPABASE_URL) as string;
  const tokens = ag.tokens ?? [];
  const dirty = ed.name.trim() !== ag.name || ed.role !== (ag.role?.id ?? '') || ed.owner !== (ag.owner?.id ?? '');

  /** Corre una acción sobre la IA; con `ok`, avisa con su nombre. */
  const run = (a: Parameters<typeof action.mutate>[0], ok: string, after?: (out: { token?: string } | null) => void) => {
    if (busy) return;
    setError('');
    action.mutate(a, {
      onSuccess: out => { if (ok) toast('success', ok, ag.name); after?.(out); },
      onError: e => setError(explain(e)),
    });
  };
  const save = () => {
    const patch: Partial<AgentPatch> = {
      name: ed.name.trim() !== ag.name ? ed.name.trim() : null,
      role: ed.role !== ag.role?.id ? ed.role : null,
      owner: ed.owner !== ag.owner?.id ? ed.owner : null,
    };
    run({ kind: 'update', id: ag.id, patch }, 'Cambios guardados', () => setEd(x => ({ ...x, name: x.name.trim() })));
  };
  const toggle = () => run({ kind: 'update', id: ag.id, patch: { active: !ag.active } }, ag.active ? 'Desactivada: su token dejó de servir' : 'Activada: generale un token nuevo');
  const newToken = () => run({ kind: 'token', id: ag.id }, '', out => { if (out?.token) setReveal(out.token); });
  const revoke = () => run({ kind: 'revoke', id: ag.id }, 'Acceso revocado: su token ya no sirve', () => setReveal(''));
  const saveHook = () => {
    const problem = endpointProblem(hook) as string;
    if (problem) { setHook(h => ({ ...h, error: problem })); return; }
    run({ kind: 'endpoint', id: ag.id, body: { url: hook.url.trim(), auth: authValue(hook.auth) as string } }, 'Avisos configurados', () => setHook(NO_HOOK));
  };
  const clearHook = () => run({ kind: 'endpoint', id: ag.id, body: { clear: true } }, 'Avisos por Growthfy Watch');

  /** «Probar avisos»: manda un aviso de prueba a su rutina y espera (hasta ~2 min, el envío sale cada minuto) a ver si llegó. */
  const testHook = async () => {
    if (test.busy) return;
    setTest({ busy: true, text: 'Enviando un aviso de prueba…', tone: '' });
    try {
      const t = await agentsApi().test(ag.id) as { event_id: string; destination: string };
      if (!alive.current) return;
      setTest({ busy: true, text: 'Esperando respuesta de ' + t.destination + ' (sale en menos de un minuto)…', tone: '' });
      for (let i = 0; i < 30; i++) {
        await new Promise(r => setTimeout(r, i ? 5000 : 1500));
        if (!alive.current) return;
        const st = await agentsApi().testStatus(t.event_id) as { status: string; error?: string | null };
        if (!alive.current) return;
        if (st.status === 'ok') { setTest({ busy: false, text: 'Llegó: ' + t.destination + ' recibió el aviso de prueba.', tone: 'ok' }); return; }
        if (st.status === 'failed') { setTest({ busy: false, text: 'No llegó: ' + (st.error || 'sin respuesta') + '. Revisá la Webhook URL y el Authorization header de su rutina.', tone: 'bad' }); return; }
      }
      setTest({ busy: false, text: 'Todavía no hubo respuesta: probá de nuevo en un rato.', tone: 'bad' });
    } catch (e) { if (alive.current) setTest({ busy: false, text: explain(e), tone: 'bad' }); }
  };

  const access = tokens.length ? 'Tiene acceso' + (tokens[0]?.last_used_at ? ' · entró ' + fmt.relTime(tokens[0].last_used_at) : ' · todavía no entró') : 'Sin token: todavía no puede entrar.';

  return (
    <Dialog open onRequestClose={() => { if (!busy) onClose(); }} className="drawer" side="right" labelledBy="tm-ag-title">
      <article>
        <header>
          <div className="row xs muted"><Icon name="sparkles" className="i sm" /><span id="tm-ag-title">IA del equipo</span>
            {ag.active === false && <span className="badge" data-variant="outline">Inactiva</span>}
            <span className="grow" />
            <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" aria-label="Cerrar" onClick={onClose}><Icon name="x" /></button></div>
        </header>
        <section className="drawer-body stack-sm">
          <input className="task-title-input" maxLength={100} value={ed.name} aria-label="Nombre" readOnly={!canEdit} onChange={e => setEd(x => ({ ...x, name: e.target.value }))} />
          <p className="muted small">Entra por el MCP con su token (no por email). Comenta y mueve tareas con su nombre y puede lo que su rol le permite. No cuenta en capacidad, horas ni costos.</p>
          <dl className="props">
            <dt><Icon name="key" className="i sm" />Rol</dt>
            <dd><select className="select" value={ed.role} disabled={!canEdit} aria-label="Rol" onChange={e => setEd(x => ({ ...x, role: e.target.value }))}>
              {!aiRoles.some(r => r.id === ed.role) && ag.role && <option value={ag.role.id}>{ag.role.name}</option>}
              {aiRoles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></dd>
            <dt><Icon name="user" className="i sm" />De quién es</dt>
            <dd><select className="select" value={ed.owner} disabled={!canEdit} aria-label="De quién es" onChange={e => setEd(x => ({ ...x, owner: e.target.value }))}>
              {!owners.some(m => m.id === ed.owner) && ag.owner && <option value={ag.owner.id}>{ag.owner.name}</option>}
              {owners.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></dd>
          </dl>

          {ag.can_admin && (
            // acceso por MCP: su «contraseña»
            <section className="ag-hook stack-xs" aria-labelledby="tm-ag-mcp">
              <h3 id="tm-ag-mcp" className="small">Acceso por MCP</h3>
              <p className={tokens.length ? 'xs' : 'xs muted'}>{access}</p>
              {reveal && (
                <div className="stack-xs">
                  <p className="xs"><strong>Token nuevo (se muestra una sola vez):</strong> pegalo en la bóveda segura de su Grok Bot.</p>
                  <div className="row as-token"><code className="grow ag-code">{reveal}</code>
                    <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => void copyText(reveal, 'Token copiado', toast)}><Icon name="copy" />Copiar</button></div>
                </div>
              )}
              <p className="xs muted">Dirección del servidor MCP: <code className="ag-code">{url}</code>
                <button type="button" className="btn" data-variant="ghost" data-size="sm" onClick={() => void copyText(url, 'Dirección copiada', toast)}>Copiar</button></p>
              <div className="row wrap gap-xs">
                <button type="button" className="btn" data-variant="outline" data-size="sm" disabled={busy || ag.active === false} onClick={newToken}><Icon name="key" /><span>{tokens.length ? 'Generar otro token' : 'Generar token'}</span></button>
                <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => void copyText(routineInstructions(ag.name) as string, 'Instrucciones copiadas', toast)}><Icon name="copy" />Copiar instrucciones para su Grok Bot</button>
                {tokens.length > 0 && <button type="button" className="btn" data-variant="ghost" data-size="sm" disabled={busy} onClick={revoke}>Revocar acceso</button>}
              </div>
              <p className="xs">{ag.endpoint ? 'Avisos: a su propia rutina (' + ag.endpoint.host + ')' : 'Avisos: por Growthfy Watch'}</p>
              {!hook.open && (
                <div className="row wrap gap-xs">
                  <button type="button" className="btn" data-variant="outline" data-size="sm" disabled={test.busy} onClick={() => void testHook()}><Icon name="send" /><span>{test.busy ? 'Probando…' : 'Probar avisos'}</span></button>
                  <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => setHook(h => ({ ...h, open: true }))}><Icon name="send" /><span>{ag.endpoint ? 'Cambiar a dónde avisarle' : 'Configurar a dónde avisarle'}</span></button>
                  {ag.endpoint && <button type="button" className="btn" data-variant="ghost" data-size="sm" disabled={busy} onClick={clearHook}>Volver a Growthfy Watch</button>}
                </div>
              )}
              {test.text && <p className={'xs ' + (test.tone === 'bad' ? 'danger' : test.tone === 'ok' ? 'tm-ok' : 'muted')} role="status">{test.text}</p>}
              {hook.open && (
                <div className="stack-xs">
                  <p className="xs muted">Pegá la <b>Webhook URL</b> y el <b>Authorization header</b> que te da la rutina de su bot (por ejemplo, un Grok Bot de otra persona). Le van a llegar ahí las tareas que le asignes y los mensajes con @.</p>
                  <input className="input" type="url" placeholder="Webhook URL (https://…)" value={hook.url} autoComplete="off" aria-label="Webhook URL" onChange={e => setHook(h => ({ ...h, url: e.target.value }))} />
                  <input className="input" type="password" placeholder="Authorization header" value={hook.auth} autoComplete="off" aria-label="Authorization header" onChange={e => setHook(h => ({ ...h, auth: e.target.value }))} />
                  {hook.error && <p className="field-error" role="alert">{hook.error}</p>}
                  <div className="row gap-xs"><span className="grow" />
                    <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => setHook(NO_HOOK)}>Cancelar</button>
                    <button type="button" className="btn" data-size="sm" disabled={busy} onClick={saveHook}>Guardar</button></div>
                </div>
              )}
            </section>
          )}
          {error && <p className="field-error" role="alert">{error}</p>}
        </section>
        {canEdit && (
          <footer>
            <button type="button" className="btn" data-variant="ghost" data-size="sm" disabled={busy} onClick={toggle}>{ag.active === false ? 'Activar' : 'Desactivar'}</button>
            <span className="grow" />
            <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={onClose}>Cerrar</button>
            <button type="button" className="btn" data-size="sm" disabled={busy || !dirty} onClick={save}>Guardar cambios</button>
          </footer>
        )}
      </article>
    </Dialog>
  );
}
