// Panel de una conexión: nombre y dirección; con inicio de sesión (Google, Meta), la cuenta, sus sitios o propiedades y la sincronización;
// con token (servidor MCP), el token (vive en el estado solo hasta que se envía), la prueba, el asistente de IA, las herramientas y las cuentas.
import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { isSubmitShortcut, useShortcuts } from '@growthfy/react';
import { accountErrors, connectionErrors, providerOf, tokenError } from '@growthfy/connectors/connections.js';
import { MISSING_CODES } from '@growthfy/core/errors.js';
import {
  STATUS_ICON, accessExpiry, assistantBlock, assistantPatch, clientChoices, connectionSummary, hasAssistant, isMissingColumn, isOauth,
  lastSync, losesToken, providerText, sortAccounts, syncState, toolRows,
} from '@growthfy/client/connections/model.js';
import { Dialog } from '../../../components/dialog.tsx';
import { ConfirmDialog } from '../../../components/confirm-dialog.tsx';
import { Icon } from '../../../components/icon.tsx';
import { useFormat } from '../../../lib/format.ts';
import { isMac } from '../../../lib/env.ts';
import { missingFeature } from '../../../lib/errors.ts';
import { toast } from '../../../lib/toast.ts';
import {
  ASSISTANT_MIGRATION, explain, useAddAccount, useRemoveAccount, useRemoveConnection, useSaveConnection, useSetAccountClient, useSetAssistant,
  useSetSecret, useSyncConnection, useTestConnection,
} from '../api/connection-actions.ts';
import type { Account, AccountDraft, ConnectionsData, Draft, Provider, ProviderText, Status, Summary, ToolRow } from '../types.ts';
import { connectionKeys } from '../api/get-connections.ts';
import type { OauthState } from './connections-page.tsx';
import { lastCheck } from './connections-page.tsx';

interface Props {
  open: { id: string } | { provider: string };
  data: ConnectionsData;
  counts: Record<string, { total: number; unassigned: number }>;
  oauth: OauthState;
  onReconnect: (providerId: string) => void;
  onClose: () => void;
}

const emptyAccount = (): AccountDraft => ({ external_id: '', name: '', client_id: '' });
const statusIcon = (s: Status) => (STATUS_ICON as Record<Status, string>)[s];
type Errs = Partial<Record<'provider' | 'name' | 'endpoint_url', string>>;
type AccErrs = Partial<Record<'external_id' | 'name', string>>;

export function ConnectionDrawer({ open, data, counts, oauth, onReconnect, onClose }: Props) {
  const { fmt } = useFormat();
  const saved = 'id' in open ? data.connections.find(c => c.id === open.id) ?? null : null;
  const queryClient = useQueryClient();
  // El borrador arranca de lo guardado al abrir (o vacío para una nueva); después vive aparte de la lista.
  const [initial] = useState<Draft>(() => (saved ? { id: saved.id, provider: saved.provider, name: saved.name, endpoint_url: saved.endpoint_url || '' }
    : { id: null, provider: 'provider' in open ? open.provider : 'mcp', name: '', endpoint_url: '' }));
  const [draft, setDraft] = useState<Draft>(initial);
  const [snap, setSnap] = useState(() => JSON.stringify(initial));
  const [tried, setTried] = useState(false);
  const [error, setError] = useState('');
  const [token, setToken] = useState('');
  const [tokenErr, setTokenErr] = useState('');
  const [replacing, setReplacing] = useState(false);
  const [testError, setTestError] = useState('');
  const [syncError, setSyncError] = useState('');
  const [asMissing, setAsMissing] = useState(() => (saved && !hasAssistant(saved) && !isOauth(saved) ? missingFeature({ code: MISSING_CODES[0] }, ASSISTANT_MIGRATION) ?? '' : ''));
  const [acc, setAcc] = useState<AccountDraft>(emptyAccount);
  const [accTried, setAccTried] = useState(false);
  const [accError, setAccError] = useState('');
  const [rowBusy, setRowBusy] = useState('');
  const [ask, setAsk] = useState<'' | 'delete' | 'write' | 'discard'>('');

  const save = useSaveConnection(), remove = useRemoveConnection(), secret = useSetSecret(), test = useTestConnection(), sync = useSyncConnection();
  const assistant = useSetAssistant(), addAccount = useAddAccount(), setClient = useSetAccountClient(), removeAccount = useRemoveAccount();

  const cur = draft.id ? data.connections.find(c => c.id === draft.id) ?? null : null;
  const provider = providerOf(draft.provider) as Provider | null;
  const isOa = isOauth(draft);
  const txt = providerText(draft.provider) as ProviderText;
  const summary = cur ? connectionSummary(cur, counts) as Summary : null;
  const accounts = draft.id ? sortAccounts(data.accounts, draft.id) as Account[] : [];
  const unassigned = accounts.filter(a => !a.client_id).length;
  const tools = toolRows(cur) as ToolRow[];
  const offered = tools.filter(t => t.offered).length;
  const block = cur ? assistantBlock(cur) as '' | 'token' | 'check' : '';
  const hasToken = !!cur?.secret_set_at;
  const tokenHint = cur?.secret_hint && cur.secret_hint !== '…' ? cur.secret_hint : '';
  const expiry = accessExpiry(cur) as { expired: boolean; soon: boolean; text: string } | null;
  const curSync = lastSync(cur) as { ok: boolean; label: string; message: string; at: string } | null;
  const syncInfo = syncState(cur, data.accounts, data.clients) as { can: boolean; reason: string };
  const formDirty = JSON.stringify(draft) !== snap;
  const dirty = formDirty || !!token.trim() || !!acc.external_id.trim() || !!acc.name.trim();
  const errs: Errs = tried ? connectionErrors(draft) : {};
  const errList = Object.values(errs);
  const accErrs: AccErrs = accTried ? accountErrors(acc) : {};
  const willLoseToken = losesToken(cur, draft);
  const busy = save.isPending || remove.isPending;
  const writeTools = (() => { const w = tools.filter(t => !t.readOnly).map(t => t.name); return w.slice(0, 2).join(', ') + (w.length > 2 ? ' y ' + (w.length - 2) + ' más' : ''); })();
  const choices = (current: string | null) => clientChoices(data.clients, current) as { id: string; label: string }[];
  const focus = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.focus());

  const requestClose = () => { if (busy) return; if (dirty) setAsk('discard'); else onClose(); };

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    setTried(true); setError('');
    if (Object.keys(connectionErrors(draft)).length) { requestAnimationFrame(() => document.querySelector<HTMLElement>('#cn-form [aria-invalid="true"]')?.focus()); return; }
    const lost = willLoseToken, wasNew = !draft.id;
    save.mutate(draft, {
      onSuccess: row => {
        const next = { id: row.id, provider: row.provider, name: row.name, endpoint_url: row.endpoint_url || '' };
        setDraft(next); setSnap(JSON.stringify(next)); setTried(false);
        if (lost) { setReplacing(false); setTestError(''); }
        toast('success', wasNew ? 'Conexión creada' : 'Conexión guardada', !wasNew ? (lost ? 'Cambió la dirección: cargá el token de nuevo.' : row.name) : 'Ahora cargá el token para poder probarla.');
        if ((wasNew || lost) && !isOauth(row)) focus('cn-token');
      },
      onError: err => { const m = explain(err); setError(m); toast('error', 'No se pudo guardar la conexión', m); },
    });
  };
  useShortcuts(e => { if (isSubmitShortcut(e) && !ask) { e.preventDefault(); submit(); } }, true);

  const saveToken = (e: FormEvent) => {
    e.preventDefault();
    if (!cur || secret.isPending) return;
    const err = tokenError(token) as string;
    setTokenErr(err);
    if (err) { focus('cn-token'); return; }
    const value = token.trim();
    setToken('');   // se borra del estado antes de esperar la respuesta
    secret.mutate({ id: cur.id, token: value }, {
      onSuccess: () => { setReplacing(false); setTestError(''); toast('success', 'Token guardado', 'Probá la conexión para ver si el servidor lo acepta.'); },
      onError: err2 => { const m = explain(err2); setTokenErr(m + ' Pegá el token de nuevo.'); toast('error', 'No se pudo guardar el token', m); },
    });
  };

  const runTest = () => {
    if (!cur || test.isPending || !hasToken) return;
    setTestError('');
    test.mutate(cur.id, {
      onSuccess: async r => {
        if (isOa) {   // «Actualizar sitios» / «Actualizar propiedades»: los escribe el servidor, así que se vuelven a leer antes de contar
          if (!r?.ok) { toast('error', txt.refreshFailed, r?.message || ''); return; }
          await queryClient.refetchQueries({ queryKey: connectionKeys.lists() });
          const fresh = queryClient.getQueryData<ConnectionsData>(connectionKeys.lists());
          const left = (fresh?.accounts ?? []).filter(a => a.connection_id === cur.id && !a.client_id).length;
          toast('success', txt.refreshed, r.message + (left ? ' Hay ' + left + ' sin asignar.' : ''));
        } else if (r?.ok) toast('success', 'La conexión funciona', r.message); else toast('error', 'La prueba falló', r?.message || '');
      },
      onError: err => { const m = explain(err); setTestError(m); toast('error', 'No se pudo probar la conexión', m); },
    });
  };

  const runSync = () => {
    if (!cur || sync.isPending || !syncInfo.can) return;
    setSyncError('');
    sync.mutate(cur.id, {
      onSuccess: r => { if (r?.ok) toast('success', 'Datos sincronizados', r.message); else toast('error', 'La sincronización falló', r?.message || ''); },
      onError: err => { const m = explain(err); setSyncError(m); toast('error', 'No se pudo sincronizar', m); },
    });
  };

  const saveAssistant = (x: { assistant_enabled?: boolean; assistant_write?: boolean }) => {
    if (!cur || assistant.isPending) return;
    const patch = assistantPatch(cur, x) as { assistant_enabled: boolean; assistant_write: boolean };
    if (patch.assistant_enabled === !!cur.assistant_enabled && patch.assistant_write === !!cur.assistant_write) return;
    assistant.mutate({ id: cur.id, patch }, {
      onError: err => {
        const m = isMissingColumn(err) ? missingFeature({ code: MISSING_CODES[0] }, ASSISTANT_MIGRATION) ?? '' : '';
        if (m) setAsMissing(m);
        toast('error', 'No se pudo guardar el cambio', m || explain(err));
      },
    });
  };
  /** Encender «modificar» pide confirmación; el interruptor sigue lo guardado hasta que se confirme. */
  const toggleAssistant = (field: 'assistant_enabled' | 'assistant_write', on: boolean) => {
    if (field === 'assistant_write' && on) { setAsk('write'); return; }
    saveAssistant({ [field]: on });
  };

  const submitAccount = (e: FormEvent) => {
    e.preventDefault();
    if (!cur || addAccount.isPending) return;
    setAccTried(true); setAccError('');
    if (Object.keys(accountErrors(acc)).length) { requestAnimationFrame(() => document.querySelector<HTMLElement>('#cn-acc-form [aria-invalid="true"]')?.focus()); return; }
    addAccount.mutate({ connection_id: cur.id, ...acc }, {
      onSuccess: () => { setAcc(emptyAccount()); setAccTried(false); focus('cn-acc-id'); },
      onError: err => { const m = explain(err, 'account'); setAccError(m); toast('error', 'No se pudo agregar la cuenta', m); },
    });
  };
  const assign = (a: Account, clientId: string) => {
    if (rowBusy || (a.client_id || null) === (clientId || null)) return;
    setRowBusy(a.id);
    setClient.mutate({ id: a.id, clientId: clientId || null }, {
      onError: err => toast('error', 'No se pudo asignar la cuenta', explain(err, 'account')),
      onSettled: () => setRowBusy(''),
    });
  };
  const dropAccount = (a: Account) => {
    if (rowBusy) return;
    setRowBusy(a.id);
    removeAccount.mutate(a.id, {
      onSuccess: () => toast('success', isOa ? txt.removed : 'Cuenta quitada', a.name || a.external_id),
      onError: err => toast('error', 'No se pudo quitar la cuenta', explain(err, 'account')),
      onSettled: () => setRowBusy(''),
    });
  };

  const confirmDelete = () => {
    if (!cur) return;
    const name = cur.name;
    remove.mutate(cur.id, {
      onSuccess: () => { setAsk(''); onClose(); toast('success', 'Conexión quitada', name); },
      onError: err => { setAsk(''); const m = explain(err); setError(m); toast('error', 'No se pudo quitar la conexión', m); },
    });
  };

  const alertBox = (msg: string, variant: 'destructive' | 'warning' | 'success' | '' = 'destructive', extra?: string) => (
    <div className="alert" data-variant={variant || undefined} role={variant === 'success' || !variant ? 'status' : 'alert'}>
      <Icon name={variant === 'success' ? 'circle-check' : variant ? 'alert' : 'info'} /><section><p>{msg}</p>{extra && <p className="xs">{extra}</p>}</section></div>
  );
  const accountRow = (a: Account, oauthStyle: boolean) => {
    const label = a.name || a.external_id;
    return (
      <li key={a.id} className="cn-acc">
        <span className="cn-acc-main">
          {oauthStyle ? <><strong className="small">{label}</strong>{a.name && <code className="cn-code">{a.external_id}</code>}</>
            : <><code className="cn-code">{a.external_id}</code>{a.name && <span className="muted xs">{a.name}</span>}</>}
        </span>
        <label className="cn-acc-client"><span className="sr-only">{oauthStyle ? txt.clientOf(label) : 'Cliente de la cuenta ' + label}</span>
          <select className="select" value={a.client_id || ''} disabled={rowBusy === a.id} onChange={e => assign(a, e.target.value)}>
            <option value="">Sin asignar</option>
            {choices(a.client_id).map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select></label>
        <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" aria-label={oauthStyle ? txt.removeLabel(label) : 'Quitar la cuenta ' + label}
          title={oauthStyle ? txt.removeTitle : 'Quitar la cuenta'} disabled={rowBusy === a.id} onClick={() => dropAccount(a)}><Icon name="trash" /></button>
      </li>
    );
  };

  return (
    <>
      <Dialog open onRequestClose={requestClose} className="drawer cn-drawer" side="right" labelledBy="cn-drawer-title">
        <article>
          <header>
            <div className="row xs muted">
              <Icon name="link" className="i sm" />
              <span>{(draft.id ? 'Conexión' : 'Conectar') + ' · ' + (provider?.label || '')}</span>
              <span className="grow" />
              <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" aria-label="Cerrar" onClick={requestClose}><Icon name="x" /></button>
            </div>
            <div className="row wrap cn-title-row">
              <h2 className="cn-title" id="cn-drawer-title">{draft.id ? (cur?.name || draft.name) : 'Nueva conexión'}</h2>
              {summary && <span className={'badge ' + summary.tone} data-variant="outline"><Icon name={statusIcon(summary.status)} className="i xs" /><span>{summary.statusText}</span></span>}
            </div>
          </header>

          <section className="drawer-body">
            <form className="stack" id="cn-form" onSubmit={submit} noValidate>
              {!draft.id && <p className="muted small">{provider?.hint}</p>}
              <div className="field" data-invalid={!!errs.name || undefined}><label className="label" htmlFor="cn-name">Nombre</label>
                <input className="input" id="cn-name" maxLength={80} value={draft.name} onChange={e => setDraft(d => ({ ...d, name: e.target.value }))} placeholder="Meta Ads de la agencia" autoComplete="off"
                  autoFocus={!draft.id} aria-invalid={!!errs.name || undefined} aria-describedby="cn-name-err" />
                {errs.name && <p className="field-error" id="cn-name-err" role="alert">{errs.name}</p>}</div>
              {!isOa && (
                <div className="field" data-invalid={!!errs.endpoint_url || undefined}><label className="label" htmlFor="cn-url">Dirección del servidor</label>
                  <input className="input mono" id="cn-url" type="url" inputMode="url" maxLength={500} value={draft.endpoint_url} onChange={e => setDraft(d => ({ ...d, endpoint_url: e.target.value }))}
                    placeholder="https://mcp.ejemplo.com/mcp" autoComplete="off" spellCheck={false} aria-invalid={!!errs.endpoint_url || undefined} aria-describedby="cn-url-err cn-url-help" />
                  {errs.endpoint_url && <p className="field-error" id="cn-url-err" role="alert">{errs.endpoint_url}</p>}
                  <span className="field-help" id="cn-url-help">Tiene que empezar con https://. El token se carga aparte, no va en la dirección.</span></div>
              )}
              {!isOa && willLoseToken && alertBox('Si cambiás la dirección, se borran el token guardado y la última prueba: vas a tener que cargar el token de nuevo.', 'warning')}
              {!draft.id && <p className="muted small">Después de crearla cargás el token y la probás.</p>}
            </form>

            {cur && isOa && (
              <div className="stack-lg">
                <section className="cn-sec" aria-labelledby="cn-g-t">
                  <h3 className="section-title" id="cn-g-t">{txt.accountTitle}</h3>
                  <div className="cn-token-set">
                    <span className="state" data-tone={hasToken ? 'ok' : 'warn'}><Icon name={hasToken ? 'check' : 'alert'} className="i sm" /><span>{hasToken ? 'Cuenta conectada' : 'Falta conectar la cuenta'}</span></span>
                    {cur.account_label && <span className="cn-account">{cur.account_label}</span>}
                    <span className="grow" />
                    <button type="button" className="btn" data-variant="outline" data-size="sm" disabled={!!oauth.busy || formDirty} aria-busy={!!oauth.busy} onClick={() => onReconnect(cur.provider)}>
                      <Icon name="external" /><span>{oauth.busy ? txt.opening : hasToken ? 'Volver a conectar' : txt.connectWith}</span></button>
                  </div>
                  {expiry && <span className="state xs" data-tone={expiry.expired || expiry.soon ? 'warn' : 'muted'}>{expiry.text}</span>}
                  {formDirty && <span className="muted xs">Guardá los cambios antes de volver a conectar.</span>}
                  {oauth.error && oauth.from === 'panel' && alertBox(oauth.error)}
                  <p className="muted small">{txt.reconnectHelp}</p>
                </section>

                <section className="cn-sec" aria-labelledby="cn-sites-t">
                  <div className="row wrap">
                    <h3 className="section-title" id="cn-sites-t"><span>{txt.title}</span> {accounts.length > 0 && <span className="tab-count">{accounts.length}</span>}</h3>
                    <span className="grow" />
                    {!hasToken && <span className="muted xs">{txt.connectFirst}</span>}
                    <button type="button" className="btn" data-variant="outline" data-size="sm" disabled={!hasToken || test.isPending} onClick={runTest}><Icon name="refresh" /><span>{test.isPending ? 'Actualizando…' : txt.refresh}</span></button>
                  </div>
                  <p className="muted small">{txt.listHelp}</p>
                  {testError && alertBox(testError)}
                  {!testError && cur.last_check_at && cur.last_check_ok === false && alertBox(lastCheck(cur), 'destructive', 'Se intentó el ' + fmt.when(cur.last_check_at))}
                  {accounts.length > 0 && (
                    <p className="cn-as-state" role="status"><span className="state" data-tone={unassigned ? 'warn' : 'ok'}><Icon name={unassigned ? 'alert' : 'check'} className="i sm" /><span>{txt.assignment(unassigned, accounts.length)}</span></span></p>
                  )}
                  {accounts.length > 0 && <ul className="cn-accounts">{accounts.map(a => accountRow(a, true))}</ul>}
                  {!accounts.length && <p className="muted small">{hasToken ? txt.listEmpty : txt.listOff}</p>}
                </section>

                <section className="cn-sec" aria-labelledby="cn-data-t">
                  <div className="row wrap">
                    <h3 className="section-title" id="cn-data-t">Datos</h3>
                    <span className="grow" />
                    <button type="button" className="btn" data-variant="outline" data-size="sm" disabled={!syncInfo.can || sync.isPending} aria-describedby="cn-sync-why" onClick={runSync}>
                      <Icon name="download" /><span>{sync.isPending ? 'Sincronizando…' : 'Sincronizar ahora'}</span></button>
                  </div>
                  {!syncInfo.can && <span className="muted xs" id="cn-sync-why">{'No se puede sincronizar todavía. ' + syncInfo.reason}</span>}
                  {syncError && alertBox(syncError)}
                  {curSync && !syncError && (
                    <div className="alert" data-variant={curSync.ok ? 'success' : 'destructive'} role={curSync.ok ? 'status' : 'alert'}><Icon name={curSync.ok ? 'circle-check' : 'alert'} />
                      <section><p><strong>{curSync.label + ':'}</strong> <span>{curSync.message}</span></p><p className="xs">{'Última sincronización: ' + fmt.when(curSync.at)}</p></section></div>
                  )}
                  {!curSync && !syncError && <p className="muted small">Todavía no se sincronizó.</p>}
                  <p className="muted small">{txt.dataHelp}</p>
                </section>
              </div>
            )}

            {cur && !isOa && (
              <div className="stack-lg">
                <section className="cn-sec" aria-labelledby="cn-token-t">
                  <h3 className="section-title" id="cn-token-t">Token</h3>
                  {hasToken && !replacing && (
                    <div className="cn-token-set">
                      <span className="state" data-tone="ok"><Icon name="check" className="i sm" /><span>Token cargado</span></span>
                      {tokenHint && <span className="muted small">(termina en <span className="mono">{tokenHint}</span>)</span>}
                      <span className="grow" />
                      <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => { setReplacing(true); setTokenErr(''); focus('cn-token'); }}>Reemplazar</button>
                    </div>
                  )}
                  {(!hasToken || replacing) && (
                    <form className="stack-sm" onSubmit={saveToken} noValidate>
                      <div className="field" data-invalid={!!tokenErr || undefined}><label className="label" htmlFor="cn-token">{hasToken ? 'Token nuevo' : 'Token del servidor'}</label>
                        <div className="cn-inline">
                          <input className="input mono" id="cn-token" type="password" autoComplete="off" spellCheck={false} maxLength={4000} value={token} onChange={e => setToken(e.target.value)} placeholder="Pegá el token"
                            aria-invalid={!!tokenErr || undefined} aria-describedby="cn-token-err cn-token-help" />
                          <button type="submit" className="btn" data-variant="outline" data-size="sm" disabled={secret.isPending}><span>{secret.isPending ? 'Guardando…' : 'Guardar token'}</span></button>
                          {replacing && <button type="button" className="btn" data-variant="ghost" data-size="sm" disabled={secret.isPending} onClick={() => { setReplacing(false); setToken(''); setTokenErr(''); }}>Cancelar</button>}
                        </div>
                        {tokenErr && <p className="field-error" id="cn-token-err" role="alert">{tokenErr}</p>}
                        <span className="field-help" id="cn-token-help">{hasToken ? 'Reemplaza al token guardado. Se guarda cifrado y no se vuelve a mostrar.' : 'Se guarda cifrado y no se vuelve a mostrar: si lo perdés, generá otro en el servicio y reemplazalo acá.'}</span></div>
                    </form>
                  )}
                </section>

                <section className="cn-sec" aria-labelledby="cn-test-t">
                  <div className="row wrap">
                    <h3 className="section-title" id="cn-test-t">Prueba</h3>
                    <span className="grow" />
                    {!hasToken && <span className="muted xs">Cargá el token para poder probarla.</span>}
                    <button type="button" className="btn" data-variant="outline" data-size="sm" disabled={!hasToken || test.isPending || formDirty} onClick={runTest}><span>{test.isPending ? 'Probando…' : 'Probar conexión'}</span></button>
                  </div>
                  {hasToken && formDirty && <span className="muted xs">Guardá los cambios antes de probar.</span>}
                  {testError && alertBox(testError)}
                  {!testError && cur.last_check_at && cur.last_check_ok && alertBox(lastCheck(cur), 'success', 'Probada el ' + fmt.when(cur.last_check_at))}
                  {!testError && cur.last_check_at && cur.last_check_ok === false && alertBox(lastCheck(cur), 'destructive', 'Probada el ' + fmt.when(cur.last_check_at))}
                  {!testError && !cur.last_check_at && hasToken && <p className="muted small">Todavía no se probó con este token.</p>}
                </section>

                <section className="cn-sec" aria-labelledby="cn-as-t">
                  <h3 className="section-title" id="cn-as-t">Asistente de IA</h3>
                  {asMissing ? alertBox(asMissing, '') : (
                    <div className="stack-sm">
                      <label className="cn-switch">
                        <input className="input" type="checkbox" role="switch" checked={!!cur.assistant_enabled} disabled={assistant.isPending} onChange={e => toggleAssistant('assistant_enabled', e.target.checked)} aria-describedby="cn-as-on-help" />
                        <span><strong>Disponible para el asistente</strong>
                          <span className="muted xs" id="cn-as-on-help">Las personas del equipo que conectaron una IA a Growthfy y pueden ver clientes van a poder consultar este servicio desde su IA. Solo las herramientas de lectura, y cada consulta queda registrada en «Conectar con IA».</span></span>
                      </label>
                      <label className={cur.assistant_enabled ? 'cn-switch' : 'cn-switch off'}>
                        <input className="input" type="checkbox" role="switch" checked={!!cur.assistant_write} disabled={assistant.isPending || !cur.assistant_enabled} onChange={e => toggleAssistant('assistant_write', e.target.checked)} aria-describedby="cn-as-wr-help" />
                        <span><strong>Permitir herramientas que modifican datos</strong>
                          <span className="muted xs" id="cn-as-wr-help">La IA va a poder cambiar cosas en este servicio (pausar una campaña, editar un presupuesto). Además hace falta un token de IA con permiso de escritura.</span>
                          {!cur.assistant_enabled && <span className="muted xs">Primero habilitá la conexión para el asistente.</span>}</span>
                      </label>
                      {block && alertBox(blockText(block, !!cur.assistant_enabled), 'warning')}
                      {!block && (
                        <p className="cn-as-state" role="status"><span className="state" data-tone={cur.assistant_enabled ? 'ok' : undefined}><Icon name={cur.assistant_enabled ? 'check' : 'minus'} className="i sm" />
                          <span>{!cur.assistant_enabled ? 'El asistente no ve esta conexión' : offered ? 'El asistente ofrece ' + fmt.plural(offered, 'herramienta', 'herramientas') + ' de ' + tools.length
                            : tools.length ? 'Habilitada, pero ninguna herramienta entra en lo permitido' : 'Habilitada: probá la conexión para ver sus herramientas'}</span></span></p>
                      )}
                    </div>
                  )}
                </section>

                <section className="cn-sec" aria-labelledby="cn-tools-t">
                  <h3 className="section-title" id="cn-tools-t">Herramientas del servidor {tools.length > 0 && <span className="tab-count">{tools.length}</span>}</h3>
                  {tools.length > 0 ? (
                    <ul className="cn-tools">
                      {tools.map(t => (
                        <li key={t.name}>
                          <span className="cn-tool-head"><code className="cn-code">{t.name}</code>
                            <span className={'badge ' + (t.readOnly ? 'muted' : 'warn')} data-variant="outline"><Icon name={t.readOnly ? 'eye' : 'pencil'} className="i xs" /><span>{t.readOnly ? 'Lectura' : 'Modifica datos'}</span></span></span>
                          {t.description && <span className="muted small">{t.description}</span>}
                          {!asMissing && t.offered && <span className="cn-tool-ai xs"><span className="state" data-tone="ok"><Icon name="check" className="i sm" /><span>El asistente la ofrece como</span></span> <code className="cn-code">{t.aiName}</code></span>}
                          {!asMissing && !t.offered && <span className="cn-tool-ai xs"><span className="state"><Icon name="minus" className="i sm" /><span>{'El asistente no la ofrece: ' + t.reason}</span></span></span>}
                        </li>
                      ))}
                    </ul>
                  ) : <p className="muted small">Las herramientas que expone el servidor se ven acá después de probar la conexión.</p>}
                </section>

                <section className="cn-sec" aria-labelledby="cn-acc-t">
                  <h3 className="section-title" id="cn-acc-t">Cuentas {accounts.length > 0 && <span className="tab-count">{accounts.length}</span>}</h3>
                  <p className="muted small">Cargá cada cuenta de este servicio y asignala a un cliente: así un dato que llega de afuera sabe de quién es.</p>
                  {accounts.length > 0 ? <ul className="cn-accounts">{accounts.map(a => accountRow(a, false))}</ul> : <p className="muted small">Todavía no hay cuentas en esta conexión.</p>}
                  <form className="cn-add stack-sm" id="cn-acc-form" onSubmit={submitAccount} aria-labelledby="cn-add-t" noValidate>
                    <strong className="small" id="cn-add-t">Agregar una cuenta</strong>
                    <div className="grid2">
                      <div className="field" data-invalid={!!accErrs.external_id || undefined}><label className="label" htmlFor="cn-acc-id">{'Identificador de la ' + (provider?.accountLabel || 'Cuenta').toLowerCase()}</label>
                        <input className="input" id="cn-acc-id" maxLength={200} value={acc.external_id} onChange={e => setAcc(a => ({ ...a, external_id: e.target.value }))} autoComplete="off" spellCheck={false}
                          aria-invalid={!!accErrs.external_id || undefined} aria-describedby="cn-acc-id-err cn-acc-id-help" />
                        {accErrs.external_id && <p className="field-error" id="cn-acc-id-err" role="alert">{accErrs.external_id}</p>}</div>
                      <div className="field" data-invalid={!!accErrs.name || undefined}><label className="label" htmlFor="cn-acc-name">Nombre <span className="muted">(opcional)</span></label>
                        <input className="input" id="cn-acc-name" maxLength={80} value={acc.name} onChange={e => setAcc(a => ({ ...a, name: e.target.value }))} autoComplete="off" aria-invalid={!!accErrs.name || undefined} aria-describedby="cn-acc-name-err" />
                        {accErrs.name && <p className="field-error" id="cn-acc-name-err" role="alert">{accErrs.name}</p>}</div>
                    </div>
                    <span className="field-help" id="cn-acc-id-help">{provider?.accountHint}</span>
                    <div className="cn-inline">
                      <label className="grow"><span className="sr-only">Cliente de la cuenta nueva</span>
                        <select className="select" value={acc.client_id} onChange={e => setAcc(a => ({ ...a, client_id: e.target.value }))}>
                          <option value="">Sin asignar</option>
                          {choices(null).map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
                        </select></label>
                      <button type="submit" className="btn" data-variant="outline" data-size="sm" disabled={addAccount.isPending}><Icon name="plus" /><span>{addAccount.isPending ? 'Agregando…' : 'Agregar cuenta'}</span></button>
                    </div>
                    {accError && <p className="field-error" role="alert">{accError}</p>}
                  </form>
                </section>
              </div>
            )}
          </section>

          <footer>
            {draft.id && <button type="button" className="btn" data-variant="ghost" data-size="sm" disabled={busy} onClick={() => setAsk('delete')}><Icon name="trash" />Quitar conexión</button>}
            <span className="grow" />
            {(errList.length > 0 || error) && (
              <div className="form-summary" role="alert"><span>{errList.length ? errList[0] + (errList.length > 1 ? ` (y ${errList.length - 1} más para revisar)` : '') : error}</span>
                {errList.length > 0 && <button type="button" onClick={() => document.querySelector<HTMLElement>('#cn-form [aria-invalid="true"]')?.focus()}>Ver</button>}</div>
            )}
            {!errList.length && !error && draft.id && !formDirty && <span className="form-summary muted hide-sm">Sin cambios</span>}
            <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={requestClose}>{!draft.id || dirty ? 'Cancelar' : 'Cerrar'}</button>
            <button type="submit" form="cn-form" className="btn" data-size="sm" disabled={busy}>
              <span>{save.isPending ? 'Guardando…' : draft.id ? 'Guardar' : 'Crear conexión'}</span><kbd className="kbd ml-xs hide-sm">{isMac ? '⌘↵' : 'Ctrl↵'}</kbd></button>
          </footer>
        </article>
      </Dialog>

      <ConfirmDialog id="cn-del" open={ask === 'delete'} title="¿Quitar esta conexión?" confirm="Quitar conexión" busy={remove.isPending} busyText="Quitando…" destructive
        onConfirm={confirmDelete} onCancel={() => setAsk('')}>
        <strong>{cur?.name}</strong>: {isOa ? txt.deleteText(accounts.length)
          : <>se borran su token y sus cuentas{accounts.length > 0 && ' (' + fmt.plural(accounts.length, 'cuenta', 'cuentas') + ', con el cliente que tenían asignado)'}.</>} No se puede deshacer.
      </ConfirmDialog>
      <ConfirmDialog id="cn-wr" open={ask === 'write'} title="¿Permitir que la IA modifique datos?" confirm="Permitir"
        onConfirm={() => { setAsk(''); saveAssistant({ assistant_write: true }); }} onCancel={() => setAsk('')}>
        La IA de quien tenga un token con permiso de escritura va a poder usar las herramientas de <strong>{cur?.name}</strong> que cambian cosas en ese servicio{writeTools && ' (' + writeTools + ')'}. Cada llamada queda registrada, pero lo que cambie afuera no se deshace desde Growthfy.
      </ConfirmDialog>
      <ConfirmDialog id="cn-discard" open={ask === 'discard'} title="¿Descartar los cambios?" confirm="Descartar cambios" cancel="Seguir editando" destructive
        onConfirm={() => { setAsk(''); setToken(''); onClose(); }} onCancel={() => setAsk('')}>
        Hay cambios sin guardar. Si salís ahora, se pierden.
      </ConfirmDialog>
    </>
  );
}

/** Por qué el asistente no ve la conexión (falta el token o la última prueba falló), según esté habilitada o no. */
function blockText(block: 'token' | 'check', on: boolean): string {
  if (block === 'token') return on ? 'Está habilitada, pero el asistente no la ve: falta cargar el token.' : 'Aunque la habilites, el asistente no la va a ver hasta que cargues el token.';
  return on ? 'Está habilitada, pero el asistente no la ve: la última prueba falló. Probala de nuevo.' : 'Aunque la habilites, el asistente no la va a ver mientras la última prueba siga fallando.';
}
