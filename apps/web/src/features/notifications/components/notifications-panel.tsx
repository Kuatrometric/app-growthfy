// Panel «Notificaciones» de la persona (menú de la persona): qué avisos le llegan por email y WhatsApp, su número con el consentimiento,
// «Enviar prueba» y los últimos envíos. El mismo panel que apps/app/features/notifications/notifications.html; reglas en
// packages/client/src/notifications/model.js. En la demo no sale ningún mensaje.
import { useEffect, useRef, useState } from 'react';
import { KINDS, KIND_TEXT, STATUS_TEXT } from '@growthfy/core/notify.js';
import { dayIn } from '@growthfy/core/format.js';
import { prefForm, prefFormErrors, prefKey, prefToSave, scheduleText, statusTone, testToast, waReady, withNumber, type PrefForm } from '@growthfy/client/notifications/model.js';
import { ConfirmDialog } from '../../../components/confirm-dialog.tsx';
import { Dialog } from '../../../components/dialog.tsx';
import { Icon } from '../../../components/icon.tsx';
import { demo } from '../../../lib/env.ts';
import { useFormat } from '../../../lib/format.ts';
import { useCurrentSession } from '../../../lib/session-context.ts';
import { toast } from '../../../lib/toast.ts';
import { explain, savePref, sendTest, useNotifications } from '../api/notifications.ts';

const KIND = KIND_TEXT as Record<string, string>;
const STATUS = STATUS_TEXT as Record<string, string>;

export function NotificationsPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  return open ? <Panel onClose={onClose} /> : null;
}

function Panel({ onClose }: { onClose: () => void }) {
  const session = useCurrentSession();
  const { fmt, timezone } = useFormat();
  const query = useNotifications(session.me.id, session.tenant.id, true);
  const [f, setF] = useState<PrefForm | null>(null);
  const [orig, setOrig] = useState('');
  const [tried, setTried] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [discard, setDiscard] = useState(false);
  const body = useRef<HTMLElement>(null);

  const fill = (pref: unknown) => { const next = prefForm(pref); setF(next); setOrig(prefKey(next)); setTried(false); setError(''); };
  // El formulario se arma una vez, con lo guardado: las relecturas (después de guardar o probar) no pisan lo que se está editando.
  useEffect(() => { if (query.data && !f) fill(query.data.pref); }, [query.data, f]);

  const data = query.data;
  const settings = data?.settings;
  const emailOff = !settings?.email_enabled, waOff = !settings?.whatsapp_enabled;
  const dirty = !!f && prefKey(f) !== orig;
  const errors = prefFormErrors(f);
  const nErr = Object.keys(errors).length;
  const show = (k: string) => tried && !!errors[k];
  const hint = nErr ? (tried ? (nErr === 1 ? 'Hay 1 cosa para revisar' : `Hay ${nErr} cosas para revisar`) : '') : dirty ? '' : 'Sin cambios';
  const pending = session.me.auth_user_id === null;
  const wa = waReady(settings, f);
  const schedule = settings ? scheduleText(settings, timezone) : '';

  const requestClose = () => { if (busy) return; if (dirty) setDiscard(true); else onClose(); };
  const save = async () => {
    if (busy || !f) return;
    if (nErr) { setTried(true); requestAnimationFrame(() => body.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()); return; }
    if (!dirty) return;
    setBusy(true); setError('');
    try {
      fill(await savePref(session.me.id, prefToSave(f)));
      toast('success', 'Notificaciones guardadas', wa ? 'Te van a llegar por email y WhatsApp según elegiste.' : 'Te van a llegar según elegiste.');
    } catch (e) { const t = explain(e); setError(t); toast('error', 'No se pudieron guardar las notificaciones', t); }
    setBusy(false);
  };
  const test = async () => {
    if (testing) return;
    if (dirty) { toast('info', 'Guardá los cambios primero', 'La prueba usa lo que tenés guardado.'); return; }
    setTesting(true);
    try { toast(...testToast(await sendTest(), wa)); }
    catch (e) { toast('error', 'No se pudo enviar la prueba', explain(e)); }
    setTesting(false);
  };
  const toggle = (channel: 'email' | 'whatsapp', key: string) => f && setF({ ...f, [channel]: { ...f[channel], [key]: !f[channel][key] } });

  return (
    <>
      <Dialog open onRequestClose={requestClose} className="drawer nt-drawer" side="right" labelledBy="nt-title" describedBy="nt-desc">
        <article>
          <header>
            <div className="row xs muted">
              <Icon name="bell" className="i sm" /><span>Notificaciones</span><span className="grow" />
              <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" aria-label="Cerrar" onClick={requestClose}><Icon name="x" /></button>
            </div>
            <h2 id="nt-title" className="nt-title">Tus avisos por email y WhatsApp</h2>
            <p id="nt-desc" className="muted small">Además de la campana, elegí qué te llega afuera de la app y por dónde.</p>
          </header>

          <section className="drawer-body" ref={body}>
            {demo && <div className="alert" data-variant="warning"><Icon name="alert" /><section>
              <p><strong>En la demo no se envían mensajes.</strong> Podés cambiar tus preferencias y probar «Enviar prueba» para ver cómo funciona.</p></section></div>}
            {query.error && <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" /><section>
              <p>{explain(query.error)}</p><button type="button" className="btn mt-sm" data-variant="outline" data-size="sm" onClick={() => void query.refetch()}>Reintentar</button></section></div>}
            {query.isPending && <div className="stack" aria-busy="true" aria-label="Cargando tus notificaciones"><div className="skeleton panel" /><div className="skeleton panel" /></div>}

            {f && data && (
              <div className="stack-lg">
                {emailOff && waOff && <div className="alert"><Icon name="bell" /><section>
                  <p>La agencia no tiene activado ningún canal: por ahora los avisos quedan solo en la campana. Lo cambia quien configura la agencia (Configuración → Notificaciones).</p></section></div>}
                {schedule && <p className="muted small">{schedule}</p>}

                <section className="nt-card" aria-labelledby="nt-kinds-t">
                  <div className="nt-grid nt-head" aria-hidden="true">
                    <span id="nt-kinds-t" className="small"><strong>Aviso</strong></span><span className="xs muted">Email</span><span className="xs muted">WhatsApp</span>
                  </div>
                  {(KINDS as { key: string; label: string; hint: string }[]).map(k => (
                    <div className="nt-grid nt-row" key={k.key}>
                      <div className="stack-2xs"><span className="small" id={'nt-k-' + k.key}>{k.label}</span><span className="muted xs">{k.hint}</span></div>
                      <label className="nt-switch"><input className="input" type="checkbox" role="switch" checked={!!f.email[k.key]} disabled={emailOff}
                        aria-label={k.label + ' por email'} onChange={() => toggle('email', k.key)} /><span className="nt-ch">Email</span></label>
                      <label className="nt-switch"><input className="input" type="checkbox" role="switch" checked={!!f.whatsapp[k.key]} disabled={waOff}
                        aria-label={k.label + ' por WhatsApp'} onChange={() => toggle('whatsapp', k.key)} /><span className="nt-ch">WhatsApp</span></label>
                    </div>
                  ))}
                  {emailOff && !waOff && <p className="muted xs">La agencia apagó el email: solo puede llegarte por WhatsApp.</p>}
                  {waOff && !emailOff && <p className="muted xs">WhatsApp no está activado en la agencia: los avisos te llegan por email.</p>}
                </section>

                {!waOff && (
                  <section className="nt-card" aria-labelledby="nt-wa-t">
                    <header><h3 id="nt-wa-t" className="small"><strong>Tu WhatsApp</strong></h3>
                      <p className="muted xs">Solo para los avisos que marcaste arriba. Nunca se comparte con clientes.</p></header>
                    <div className="field" data-invalid={show('whatsapp_number') || undefined}>
                      <label className="label" htmlFor="nt-wa">Número con código de país</label>
                      <input className="input" id="nt-wa" type="tel" inputMode="tel" autoComplete="tel" placeholder="+54 9 11 2233 4455" maxLength={24} value={f.whatsapp_number}
                        onChange={e => setF(withNumber(f, e.target.value))} aria-invalid={show('whatsapp_number') || undefined} aria-describedby="nt-wa-err" />
                      {show('whatsapp_number') && <p className="field-error" id="nt-wa-err" role="alert">{errors.whatsapp_number}</p>}
                    </div>
                    <div className="field" data-invalid={show('whatsapp_opt_in') || undefined}>
                      <label className="row small check nt-optin"><input className="input" type="checkbox" checked={f.whatsapp_opt_in} onChange={e => setF({ ...f, whatsapp_opt_in: e.target.checked })}
                        aria-invalid={show('whatsapp_opt_in') || undefined} aria-describedby="nt-optin-err" />
                        <span>{'Acepto recibir avisos de ' + (session.tenant.name || 'la agencia') + ' por WhatsApp a este número. Lo puedo desactivar cuando quiera.'}</span></label>
                      {show('whatsapp_opt_in') && <p className="field-error" id="nt-optin-err" role="alert">{errors.whatsapp_opt_in}</p>}
                      {f.whatsapp_opt_in && f.whatsapp_opt_in_at && !dirty && <span className="muted xs">{'Aceptado el ' + fmt.fmtShort(dayIn(f.whatsapp_opt_in_at, timezone), true) + '.'}</span>}
                    </div>
                  </section>
                )}

                <section className="nt-card" aria-labelledby="nt-log-t">
                  <header className="row"><h3 id="nt-log-t" className="small grow"><strong>Últimos envíos</strong></h3>
                    <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => void test()} disabled={testing || pending}>
                      <Icon name="send" />{testing ? 'Enviando…' : 'Enviar prueba'}</button></header>
                  {pending && <p className="muted xs">Tu invitación todavía está pendiente: aceptala para recibir avisos.</p>}
                  {data.outbox.length > 0 ? (
                    <ul className="nt-log">
                      {data.outbox.map(o => (
                        <li className="nt-log-row" key={o.id}>
                          <Icon name={o.channel === 'whatsapp' ? 'message' : 'mail'} className="i sm muted" />
                          <span className="grow stack-2xs"><span className="small">{(KIND[o.kind] ?? o.kind) + ' · ' + (o.channel === 'whatsapp' ? 'WhatsApp' : 'Email')}</span>
                            <span className="muted xs">{fmt.when(o.sent_at || o.created_at) + (o.last_error ? ' · ' + o.last_error : '')}</span></span>
                          <span className={'nt-status pace-' + statusTone(o)}><span className={'pace-dot pace-' + statusTone(o)} aria-hidden="true" /><span className="xs">{STATUS[o.status] ?? o.status}</span></span>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="muted xs">Todavía no te llegó ningún aviso. Probá con «Enviar prueba».</p>}
                </section>
              </div>
            )}
          </section>

          <footer>
            <span className="grow" />
            {f && hint && !error && <span className={'form-summary' + (tried ? '' : ' muted')} role={tried ? 'alert' : undefined}>{hint}</span>}
            {error && <span className="form-summary" role="alert">{error}</span>}
            <button type="button" className="btn" data-variant="outline" onClick={requestClose}>Cancelar</button>
            <button type="button" className="btn" onClick={() => void save()} disabled={busy || !f}>{busy ? 'Guardando…' : 'Guardar'}</button>
          </footer>
        </article>
      </Dialog>
      <ConfirmDialog id="nt-discard" open={discard} title="¿Descartar los cambios?" confirm="Descartar cambios" cancel="Seguir editando" destructive
        onConfirm={onClose} onCancel={() => setDiscard(false)}>Los avisos que cambiaste no se guardan.</ConfirmDialog>
    </>
  );
}
