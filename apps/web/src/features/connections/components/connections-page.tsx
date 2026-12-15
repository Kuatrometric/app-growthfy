// Pantalla Conexiones: servidores MCP remotos con token y servicios con inicio de sesión (Search Console, GA4, Google Ads, Meta Ads),
// y el cliente de cada cuenta externa. La misma pantalla que apps/app/features/connections/; reglas y textos en packages/client/src/connections/model.js.
import { useEffect, useRef, useState } from 'react';
import { shortcutBlocked, usePermission, useShortcuts } from '@growthfy/react';
import { MAX_CONNECTIONS, PROVIDERS, providerOf } from '@growthfy/connectors/connections.js';
import { MANAGE, MAX_CONN, NO_PERM, STATUS_ICON, accountCounts, brandOf, connectionSummary, isOauth, oauthProviders, providerText } from '@growthfy/client/connections/model.js';
import '@growthfy/ui/connections.css';
import { ModulePage } from '../../../components/module-page.tsx';
import { Icon } from '../../../components/icon.tsx';
import { Menu } from '../../../components/menu.tsx';
import { useFormat } from '../../../lib/format.ts';
import { toast } from '../../../lib/toast.ts';
import { missingFeature, errorText } from '../../../lib/errors.ts';
import { isDenied } from '@growthfy/core/errors.js';
import { useConnections } from '../api/get-connections.ts';
import { MIGRATION, explain, useOauthStart } from '../api/connection-actions.ts';
import type { Connection, GoogleBack, Provider, ProviderText, Status, Summary } from '../types.ts';
import { ConnectionDrawer } from './connection-drawer.tsx';

const providers = PROVIDERS as Provider[];
const text = (id: string) => providerText(id) as ProviderText;
/** Cómo se nombra cada servicio en el menú «Conectar» (el mismo texto que en Alpine). */
const MENU_LABEL: Record<string, string> = { search_console: 'Google Search Console', ga4: 'Google Analytics 4', google_ads: 'Google Ads', meta_ads: 'Meta Ads, Facebook e Instagram' };
const statusIcon = (s: Status) => (STATUS_ICON as Record<Status, string>)[s];
const SEP = ' · ';

/** Qué panel está abierto: una conexión guardada o una nueva de un proveedor. */
type Open = { id: string } | { provider: string } | null;
export interface OauthState { busy: string; from: 'catalog' | 'panel' | ''; for: string; error: string }

interface Props {
  /** Resultado de la vuelta de Google o Meta (#/conexiones?google=ok&id=…), ya leído por la ruta. */
  googleBack?: GoogleBack | null;
  /** Avisa que ya se atendió, para sacarlo de la dirección. */
  onGoogleHandled?: () => void;
}

export function ConnectionsPage({ googleBack = null, onGoogleHandled }: Props) {
  const { fmt } = useFormat();
  const canManage = usePermission(MANAGE as string[]);
  const query = useConnections(canManage);
  const data = query.data;
  const [open, setOpen] = useState<Open>(null);
  const [oauth, setOauth] = useState<OauthState>({ busy: '', from: '', for: '', error: '' });
  const start = useOauthStart();
  const handled = useRef(false);

  const missing = query.error ? missingFeature(query.error, MIGRATION) ?? '' : '';
  const loadError = query.error && !missing ? 'No se pudieron cargar las conexiones: ' + (isDenied(query.error) ? NO_PERM : errorText(query.error)) : '';
  const connections = data?.connections ?? [];
  const counts = accountCounts(data?.accounts ?? []) as Record<string, { total: number; unassigned: number }>;
  const rows = connections.map(c => ({ c, s: connectionSummary(c, counts) as Summary }));
  const atLimit = connections.length >= MAX_CONNECTIONS;
  const oauthList = oauthProviders() as Provider[];

  const openCreate = (providerId = 'mcp') => {
    if (!canManage) { toast('error', NO_PERM, 'Pedile el acceso a quien administra la agencia.'); return; }
    if (missing || loadError || !providerOf(providerId)?.available) return;
    if (isOauth({ provider: providerId })) { void connectOauth(providerId); return; }
    if (atLimit) { toast('error', 'No se puede sumar otra conexión', MAX_CONN); return; }
    setOpen({ provider: providerId });
  };
  const openConnection = (id: string) => {
    if (!connections.some(c => c.id === id)) { toast('error', 'Esa conexión ya no existe', 'Puede que alguien la haya quitado.'); return; }
    setOpen({ id });
  };

  /** Inicia sesión en Google o Meta: en real la página se va y vuelve a #/conexiones?google=…; la demo lo simula sin salir. */
  async function connectOauth(providerId: string, from: 'catalog' | 'panel' = 'catalog') {
    if (!canManage) { toast('error', NO_PERM, 'Pedile el acceso a quien administra la agencia.'); return; }
    if (missing || loadError || oauth.busy) return;
    if (from !== 'panel' && atLimit) { toast('error', 'No se puede sumar otra conexión', MAX_CONN); return; }
    setOauth({ busy: providerId, from, for: providerId, error: '' });
    try {
      const r = await start.mutateAsync(providerId);
      if (r?.demo && r.connection) { setOauth(o => ({ ...o, busy: '' })); await query.refetch(); afterGoogle({ result: 'ok', id: r.connection.id }, r.connection); return; }
      if (!r?.url) throw new Error(`El servidor no devolvió la dirección de ${brandOf(providerId)}. Probá de nuevo.`);
      location.assign(r.url);   // el botón sigue en «Abriendo Google…» hasta que la página se va
    } catch (e) {
      const msg = explain(e);
      setOauth({ busy: '', from, for: providerId, error: msg });
      toast('error', 'No se pudo abrir ' + brandOf(providerId), msg);
    }
  }

  /** Lo que se le dice a la persona al volver de Google o Meta: con `ok` abre la conexión para asignar sus cuentas. */
  function afterGoogle(r: GoogleBack, conn?: Connection) {
    const brand = r.via === 'meta' ? 'Meta' : 'Google';
    if (r.result === 'cancelada') { toast('info', 'No se conectó con ' + brand, `Cancelaste el permiso en ${brand}. Podés intentarlo de nuevo cuando quieras.`); return; }
    if (r.result === 'error') {
      const services = oauthList.filter(p => brandOf(p.id) === brand).map(p => text(p.id).service).join(', ');
      toast('error', 'No se pudo conectar con ' + brand, `${brand} no completó la conexión o pasaron más de 10 minutos. Probá de nuevo con «Conectar con ${brand}» y revisá que esa cuenta tenga acceso al servicio que querés conectar (${services}).`);
      return;
    }
    const c = conn ?? connections.find(x => x.id === r.id);
    if (c) setOpen({ id: c.id });
    const k = (c && counts[c.id]) || { total: 0, unassigned: 0 };
    toast('success', `Cuenta de ${c ? brandOf(c.provider) : brand} conectada`, !c ? 'Abrí la conexión y asigná cada cuenta a un cliente.' : text(c.provider).connected(k.total, k.unassigned));
  }

  // Vuelta de Google o Meta: se atiende una vez, cuando están las conexiones (o enseguida si no salió bien).
  useEffect(() => {
    if (!googleBack || handled.current || !canManage) return;
    if (googleBack.result === 'ok' && !data) return;
    handled.current = true;
    afterGoogle(googleBack);
    onGoogleHandled?.();
  }, [googleBack, data, canManage]);

  // C abre «Conectar» (el mismo atajo que en Alpine). Cmd/Ctrl+Enter guarda: lo atiende el panel.
  useShortcuts(e => {
    if (shortcutBlocked(e)) return;
    if (e.key.toLowerCase() === 'c' && !missing) { e.preventDefault(); const b = document.getElementById('cn-new-trigger'); b?.focus(); if (b?.getAttribute('aria-expanded') !== 'true') b?.click(); }
  }, canManage);

  return (
    <ModulePage id="connections" className="connections">
      <div className="page-head">
        <div>
          <h1>Conexiones</h1>
          <p className="muted small">Servicios externos y el cliente de cada cuenta. Las claves se guardan cifradas.</p>
        </div>
        {canManage && !missing && (
          <div className="row wrap">
            <Menu id="cn-new-trigger" variant="primary" icon="plus" kbd="C" disabled={!!oauth.busy}
              label={oauth.busy && oauth.from === 'catalog' ? text(oauth.busy).opening : 'Conectar'} items={[
                { label: 'Servidor MCP', icon: 'link', onSelect: () => openCreate('mcp') },
                ...oauthList.map(p => ({ label: MENU_LABEL[p.id] ?? p.label, icon: p.icon, onSelect: () => void connectOauth(p.id) })),
              ]} />
          </div>
        )}
      </div>

      {!canManage ? (
        <div className="empty-state" data-kind="denied">
          <span className="ic"><Icon name="lock" /></span>
          <strong>No tenés acceso a Conexiones</strong>
          <span className="small">Pedile a quien administra la agencia el permiso para configurar la agencia.</span>
        </div>
      ) : (
        <div className="stack-lg">
          {loadError && (
            <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" />
              <section><p>{loadError}</p><button type="button" className="btn mt-sm" data-variant="outline" data-size="sm" onClick={() => void query.refetch()}>Reintentar</button></section></div>
          )}
          {missing && <div className="alert"><Icon name="info" /><section><p>{missing}</p></section></div>}

          {!missing && !loadError && (
            <section className="stack-sm" aria-labelledby="cn-list-t">
              <h2 className="section-title" id="cn-list-t">Conexiones de la agencia</h2>
              {query.isPending && (
                <div className="list-wrap" aria-busy="true" aria-label="Cargando conexiones">
                  <div className="stack-sm" style={{ padding: '0.75rem' }}>{[1, 2].map(k => <div key={k} className="skeleton row" />)}</div>
                </div>
              )}
              {rows.length > 0 && (
                <ul className="list-wrap cn-list">
                  {rows.map(({ c, s }) => (
                    <li key={c.id}>
                      <button type="button" className="cn-row" aria-label={'Abrir la conexión ' + c.name} onClick={() => openConnection(c.id)}>
                        <span className="cn-ic" aria-hidden="true"><Icon name={providerOf(c.provider)?.icon || 'link'} /></span>
                        <span className="cn-main">
                          <strong className="cn-name">{c.name}</strong>
                          <span className="cn-sub"><span>{s.provider + (s.host || s.account ? SEP : '')}</span>{s.host && <span className="mono">{s.host}</span>}{s.account && <span>{s.account}</span>}</span>
                          {!s.oauth && c.last_check_at && <span className="cn-check"><span>{lastCheck(c)}</span> <span className="nowrap">{'Probada el ' + fmt.when(c.last_check_at)}</span></span>}
                          {!s.oauth && !c.last_check_at && <span className="cn-check">{s.status === 'needs_secret' ? 'Cargá el token para poder probarla.' : 'Todavía no se probó.'}</span>}
                          {s.oauth && <span className="cn-check"><span>{s.sync + (s.syncAt ? ' ·' : '')}</span> {s.syncAt && <span className="nowrap">{'Última sincronización: ' + fmt.when(s.syncAt)}</span>}</span>}
                        </span>
                        <span className="cn-side">
                          <span className={'badge ' + s.tone} data-variant="outline"><Icon name={statusIcon(s.status)} className="i xs" /><span>{s.statusText}</span></span>
                          <span className="cn-counts">{s.counts}</span>
                          {s.assistant && <span className="cn-counts">{s.assistant}</span>}
                        </span>
                        <Icon name="chevron-right" className="i sm cn-go" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {data && !rows.length && (
                <div className="empty-state" data-kind="never">
                  <span className="ic"><Icon name="link" /></span>
                  <strong>Todavía no hay conexiones</strong>
                  <span className="small">{'Conectá ' + oauthList.map(p => p.label).join(' o ') + ' iniciando sesión, o un servidor MCP con su dirección y su token, y asigná cada cuenta a un cliente.'}</span>
                  <div className="row wrap cn-empty-actions">
                    {oauthList.map(p => (
                      <button key={p.id} type="button" className="btn" data-variant="outline" data-size="sm" disabled={!!oauth.busy} onClick={() => void connectOauth(p.id)}>
                        {oauth.busy === p.id ? text(p.id).opening : text(p.id).connectLabel}</button>
                    ))}
                    <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => openCreate('mcp')}>Conectar un servidor MCP</button>
                  </div>
                </div>
              )}
            </section>
          )}

          {!missing && (
            <section className="stack-sm" aria-labelledby="cn-cat-t">
              <h2 className="section-title" id="cn-cat-t">Qué se puede conectar</h2>
              <ul className="cn-catalog">
                {providers.map(p => (
                  <li key={p.id} className={p.available ? 'card cn-card' : 'card cn-card soon'}>
                    <div className="cn-card-head">
                      <span className="cn-ic" aria-hidden="true"><Icon name={p.icon} /></span>
                      <strong>{p.label}</strong>
                      {!p.available && <span className="badge" data-variant="secondary">Próximamente</span>}
                    </div>
                    <p className="muted small">{p.hint}</p>
                    {p.available && p.auth !== 'oauth' && <div><button type="button" className="btn" data-variant="outline" data-size="sm" disabled={!!loadError} onClick={() => openCreate(p.id)}>Conectar</button></div>}
                    {p.available && p.auth === 'oauth' && (
                      <div><button type="button" className="btn" data-variant="outline" data-size="sm" disabled={!!loadError || !!oauth.busy} aria-busy={oauth.busy === p.id} onClick={() => void connectOauth(p.id)}>
                        <Icon name="external" /><span>{oauth.busy === p.id ? text(p.id).opening : text(p.id).connectWith}</span></button></div>
                    )}
                    {oauth.for === p.id && oauth.error && oauth.from === 'catalog' && (
                      <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" /><section><p>{oauth.error}</p></section></div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {open && data && (
        // Al crear una, el panel sigue abierto (mismo key) y lee la conexión guardada en cuanto llega a la lista.
        <ConnectionDrawer key={'id' in open ? open.id : 'new:' + open.provider} open={open} data={data} counts={counts} oauth={oauth}
          onReconnect={id => void connectOauth(id, 'panel')} onClose={() => { setOpen(null); setOauth(o => (o.from === 'panel' ? { ...o, error: '' } : o)); }} />
      )}
    </ModulePage>
  );
}

/** Lo que dijo la última prueba de una conexión ('' si nunca se probó). */
export const lastCheck = (c: Connection | null | undefined) => (c?.last_check_at ? (c.last_check_message || (c.last_check_ok ? 'La prueba salió bien.' : 'La prueba falló.')) : '');
