// Pestañas de la ficha con su propia carga: contactos, registro de accesos (nunca contraseñas), checklist de onboarding e historial.
// Cada una avisa (report) si tiene un formulario abierto o a medio llenar, así cerrar el panel pregunta antes de perderlo.
import { useEffect, useState, type ReactNode } from 'react';
import { isSubmitShortcut } from '@growthfy/react';
import { ACCESS_CLASS, ACCESS_STATUS, ACT_ICON, KINDS, PLATFORMS, localInput, normalizeAccess, normalizeContact, safeHttps, validateAccess, validateActivity,
  validateContact, validateItemTitle } from '@growthfy/client/clients/model.js';
import { telHref, waLink } from '@growthfy/core/text.js';
import { Icon } from '../../../components/icon.tsx';
import { toast } from '../../../lib/toast.ts';
import { explain, type ClientActions } from '../api/client-actions.ts';
import type { Access, AccessDraft, ContactDraft, Detail, Item } from '../types.ts';
import { hueStyle, initials, lbl, type ClientsView } from './view.ts';

export type Ask = (b: { title: string; desc: string; label: string; run: () => unknown; destructive?: boolean }) => void;
export type Report = (key: string, s: { open?: boolean; dirty: boolean }) => void;
/** Lo que reciben todas las pestañas de la ficha. */
export interface Common {
  cid: string; view: ClientsView; actions: ClientActions; detail: Detail | undefined; detailLoading: boolean; canEdit: boolean; ask: Ask; report: Report;
}
type TabProps = Common & { hidden: boolean };

export const ErrorAlert = ({ text }: { text: string }) => (text ? <div className="alert" data-variant="destructive" role="alert"><Icon name="alert" /><section><p>{text}</p></section></div> : null);
export const Skeleton = ({ rows = 2, show }: { rows?: number; show: boolean }) => (show ? <div className="stack-xs">{Array.from({ length: rows }, (_, k) => <div key={k} className="skeleton row" />)}</div> : null);
export function Panel({ id, hidden, className = 'stack-md', children }: { id: string; hidden: boolean; className?: string; children: ReactNode }) {
  return <div className={className} role="tabpanel" id={'cl-panel-' + id} aria-labelledby={'cl-tab-' + id} hidden={hidden}>{children}</div>;
}

/** Corre una escritura de una pestaña: ocupado mientras tanto, el aviso si salió bien y el error en su lugar si no. */
function useRun(setError: (t: string) => void) {
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, ok?: string, okDetail = '') => {
    setBusy(true); setError('');
    try { await fn(); if (ok) toast('success', ok, okDetail); setBusy(false); return true; }
    catch (e) { setError(explain(e)); setBusy(false); return false; }
  };
  return { busy, run };
}

// ---------------------------------------------------------------- contactos
export function ContactsTab({ cid, actions, detail, detailLoading, canEdit, ask, report, hidden }: TabProps) {
  const [ct, setCt] = useState<ContactDraft | null>(null);
  const [orig, setOrig] = useState('');
  const [error, setError] = useState('');
  const [field, setField] = useState('');
  const { busy, run } = useRun(setError);
  const contacts = (detail?.contacts ?? []).slice().sort((a, b) => (Number(b.is_primary) - Number(a.is_primary)) || a.name.localeCompare(b.name, 'es'));
  useEffect(() => report('ct', { open: !!ct, dirty: !!ct && JSON.stringify(ct) !== orig }), [ct, orig]);

  const edit = (c: (typeof contacts)[number] | null = null) => {
    setError(''); setField('');
    const x: ContactDraft = c ? { ...c, role: c.role || '', email: c.email || '', phone: c.phone || '', notes: c.notes || '' }
      : { id: null, client_id: cid, name: '', role: '', email: '', phone: '', whatsapp: false, is_primary: !contacts.length, notes: '' };
    setCt(x); setOrig(JSON.stringify(x));
    requestAnimationFrame(() => document.getElementById('cl-ct-name')?.focus());
  };
  const save = async () => {
    if (!ct) return;
    const row = normalizeContact({ ...ct, client_id: cid }) as Record<string, unknown>, v = validateContact(row) as { field: string; message: string } | null;
    if (v) { setError(v.message); setField(v.field); document.getElementById('cl-ct-' + v.field)?.focus(); return; }
    if (await run(() => actions.saveContact(row), row.id ? 'Contacto actualizado' : 'Contacto agregado', String(row.name))) setCt(null);
  };
  const set = (patch: Partial<ContactDraft>) => setCt(x => (x ? { ...x, ...patch } : x));

  return (
    <Panel id="contactos" hidden={hidden}>
      <div className="row small"><strong className="grow">Contactos</strong>
        {canEdit && !ct && <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => edit()}><Icon name="plus" />Agregar contacto</button>}</div>
      {ct && (
        <form className="mini-list form-box cl-form" onSubmit={e => { e.preventDefault(); void save(); }} noValidate>
          <div className="stack-sm">
            <strong className="small">{ct.id ? 'Editar contacto' : 'Nuevo contacto'}</strong>
            <div className="grid2">
              <div className="field"><label className="label" htmlFor="cl-ct-name">Nombre</label><input className="input" id="cl-ct-name" maxLength={120} required autoComplete="off" value={ct.name} onChange={e => set({ name: e.target.value })} aria-invalid={field === 'name'} /></div>
              <div className="field"><label className="label" htmlFor="cl-ct-role">Cargo</label><input className="input" id="cl-ct-role" maxLength={80} autoComplete="off" placeholder="Dueño, marketing…" value={ct.role} onChange={e => set({ role: e.target.value })} /></div>
              <div className="field"><label className="label" htmlFor="cl-ct-email">Email</label><input className="input" type="email" id="cl-ct-email" maxLength={200} autoComplete="off" value={ct.email} onChange={e => set({ email: e.target.value })} aria-invalid={field === 'email'} /></div>
              <div className="field"><label className="label" htmlFor="cl-ct-phone">Teléfono</label><input className="input" type="tel" id="cl-ct-phone" maxLength={40} autoComplete="off" placeholder="+54 9 11 5555-1234" value={ct.phone} onChange={e => set({ phone: e.target.value })} aria-invalid={field === 'phone'} /></div>
            </div>
            <div className="row wrap gap-sm">
              <label className="label check small"><input type="checkbox" className="input" checked={ct.whatsapp} disabled={!ct.phone} onChange={e => set({ whatsapp: e.target.checked })} />Usa WhatsApp en ese número</label>
              <label className="label check small"><input type="checkbox" className="input" checked={ct.is_primary} onChange={e => set({ is_primary: e.target.checked })} />Contacto principal</label>
            </div>
            <div className="field"><label className="label" htmlFor="cl-ct-notes">Notas</label><input className="input" id="cl-ct-notes" maxLength={1000} autoComplete="off" value={ct.notes} onChange={e => set({ notes: e.target.value })} /></div>
            <ErrorAlert text={error} />
            <div className="row end"><button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => { setCt(null); setError(''); }}>Cancelar</button>
              <button type="submit" className="btn" data-size="sm" disabled={busy}>{busy ? 'Guardando…' : ct.id ? 'Guardar' : 'Agregar'}</button></div>
          </div>
        </form>
      )}
      {!ct && <ErrorAlert text={error} />}
      <Skeleton show={detailLoading} />
      {contacts.length > 0 && (
        <div className="mini-list">
          {contacts.map(p => (
            <div key={p.id} className="cl-contact">
              <span className="av lg" style={hueStyle(p.id)} aria-hidden="true">{initials(p.name)}</span>
              <div className="grow cl-min0 stack-2xs">
                <div className="small"><strong>{p.name}</strong> {p.is_primary && <span className="badge ok" data-variant="outline">Principal</span>}</div>
                {p.role && <div className="muted xs">{p.role}</div>}
                <div className="cl-links xs">
                  {p.email && <a className="link-u" href={'mailto:' + p.email}>{p.email}</a>}
                  {p.phone && <a className="link-u" href={telHref(p.phone)}>{p.phone}</a>}
                  {p.whatsapp && waLink(p.phone) && <a className="link-u cl-wa" href={waLink(p.phone)} target="_blank" rel="noopener noreferrer" aria-label={'Abrir WhatsApp con ' + p.name}><Icon name="message" className="i xs" />WhatsApp</a>}
                </div>
                {p.notes && <div className="muted xs">{p.notes}</div>}
              </div>
              {canEdit && (
                <div className="row-actions">
                  <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" aria-label={'Editar a ' + p.name} title="Editar" onClick={() => edit(p)}><Icon name="pencil" className="i sm" /></button>
                  <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" aria-label={'Eliminar a ' + p.name} title="Eliminar"
                    onClick={() => ask({ title: '¿Quitar a ' + p.name + '?', desc: 'Se borra el contacto de la ficha del cliente. El historial no cambia.', label: 'Quitar contacto',
                      run: () => run(() => actions.removeContact(p.id), 'Contacto quitado', p.name) })}><Icon name="trash" className="i sm" /></button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {detail && !contacts.length && !ct && (
        <div className="empty-state compact"><span className="ic"><Icon name="user" /></span><strong>Todavía no hay contactos</strong>{canEdit && <span>Sumá al menos uno y marcalo como principal.</span>}</div>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------- accesos
export function AccessTab({ cid, view, actions, detail, detailLoading, canEdit, ask, report, hidden }: TabProps) {
  const { fmt, today } = view;
  const [ac, setAc] = useState<AccessDraft | null>(null);
  const [orig, setOrig] = useState('');
  const [error, setError] = useState('');
  const [field, setField] = useState('');
  const { busy, run } = useRun(setError);
  const platform = (k: string) => lbl('accessPlatform', k);
  const list = (detail?.access ?? []).slice().sort((a, b) => ACCESS_STATUS.indexOf(a.status) - ACCESS_STATUS.indexOf(b.status) || platform(a.platform).localeCompare(platform(b.platform), 'es'));
  const granted = (detail?.access ?? []).filter(a => a.status === 'granted').length;
  useEffect(() => report('ac', { open: !!ac, dirty: !!ac && JSON.stringify(ac) !== orig }), [ac, orig]);

  const edit = (a: Access | null = null) => {
    setError(''); setField('');
    const x: AccessDraft = a ? { ...a, account_ref: a.account_ref || '', notes: a.notes || '', granted_on: a.granted_on || '' }
      : { id: null, client_id: cid, platform: 'meta_bm', account_ref: '', status: 'requested', granted_on: '', notes: '' };
    setAc(x); setOrig(JSON.stringify(x));
    requestAnimationFrame(() => document.getElementById('cl-ac-platform')?.focus());
  };
  const save = async () => {
    if (!ac) return;
    const row = normalizeAccess({ ...ac, client_id: cid }, today) as Record<string, unknown>, v = validateAccess(row) as { field: string; message: string } | null;
    if (v) { setError(v.message); setField(v.field); document.getElementById('cl-ac-' + v.field)?.focus(); return; }
    if (await run(() => actions.saveAccess(row), row.id ? 'Acceso actualizado' : 'Acceso registrado', platform(String(row.platform)))) setAc(null);
  };
  const set = (patch: Partial<AccessDraft>) => setAc(x => (x ? { ...x, ...patch } : x));

  return (
    <Panel id="accesos" hidden={hidden}>
      <div className="alert" role="note"><Icon name="lock" />
        <section><p>Acá se registra <strong>a qué cuentas tenemos acceso</strong> (el ID o la URL), <strong>nunca contraseñas</strong>. Las claves van en el gestor de contraseñas de la agencia (1Password, Bitwarden…).</p></section></div>
      <div className="row small"><strong className="grow">{detail?.access.length ? granted + ' de ' + fmt.plural(detail.access.length, 'acceso otorgado', 'accesos otorgados') : 'Accesos'}</strong>
        {canEdit && !ac && <button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => edit()}><Icon name="plus" />Registrar acceso</button>}</div>
      {ac && (
        <form className="mini-list form-box cl-form" onSubmit={e => { e.preventDefault(); void save(); }} noValidate>
          <div className="stack-sm">
            <strong className="small">{ac.id ? 'Editar acceso' : 'Nuevo acceso'}</strong>
            <div className="grid2">
              <div className="field"><label className="label" htmlFor="cl-ac-platform">Plataforma</label>
                <select className="select" id="cl-ac-platform" value={ac.platform} onChange={e => set({ platform: e.target.value })} aria-invalid={field === 'platform'}>
                  {(PLATFORMS as string[]).map(k => <option key={k} value={k}>{platform(k)}</option>)}</select></div>
              <div className="field"><label className="label" htmlFor="cl-ac-status">Estado</label>
                <select className="select" id="cl-ac-status" value={ac.status} onChange={e => set({ status: e.target.value })} aria-invalid={field === 'status'}>
                  {(ACCESS_STATUS as string[]).map(k => <option key={k} value={k}>{lbl('accessStatus', k)}</option>)}</select></div>
              <div className="field"><label className="label" htmlFor="cl-ac-account_ref">Cuenta (ID o URL)</label>
                <input className="input mono" id="cl-ac-account_ref" maxLength={300} autoComplete="off" placeholder="act_123…, BM 123…, https://…" value={ac.account_ref} onChange={e => set({ account_ref: e.target.value })} aria-invalid={field === 'account_ref'} /></div>
              {ac.status !== 'requested' && (
                <div className="field"><label className="label" htmlFor="cl-ac-granted_on">Otorgado el</label>
                  <input className="input" type="date" id="cl-ac-granted_on" max={today} value={ac.granted_on} onChange={e => set({ granted_on: e.target.value })} /></div>
              )}
            </div>
            <div className="field"><label className="label" htmlFor="cl-ac-notes">Notas</label>
              <input className="input" id="cl-ac-notes" maxLength={1000} autoComplete="off" placeholder="Con qué usuario o rol, a quién pedirlo… (sin contraseñas)" value={ac.notes} onChange={e => set({ notes: e.target.value })} aria-invalid={field === 'notes'} /></div>
            <ErrorAlert text={error} />
            <div className="row end"><button type="button" className="btn" data-variant="outline" data-size="sm" onClick={() => { setAc(null); setError(''); }}>Cancelar</button>
              <button type="submit" className="btn" data-size="sm" disabled={busy}>{busy ? 'Guardando…' : ac.id ? 'Guardar' : 'Registrar'}</button></div>
          </div>
        </form>
      )}
      {!ac && <ErrorAlert text={error} />}
      <Skeleton show={detailLoading} />
      {list.length > 0 && (
        <div className="mini-list">
          {list.map(a => (
            <div key={a.id} className="cl-access">
              <span className="cl-plat" aria-hidden="true"><Icon name="key" /></span>
              <div className="grow cl-min0 stack-2xs">
                <div className="small row gap-sm wrap"><strong>{platform(a.platform)}</strong>
                  <span className={'badge ' + (ACCESS_CLASS[a.status] ?? '')} data-variant="outline">{lbl('accessStatus', a.status)}</span></div>
                {a.account_ref ? (
                  <div className="xs mono cl-ref">{safeHttps(a.account_ref) ? <a className="link-u" href={safeHttps(a.account_ref)} target="_blank" rel="noopener noreferrer">{a.account_ref}</a> : <span>{a.account_ref}</span>}</div>
                ) : <div className="muted xs">Sin cuenta anotada</div>}
                {a.granted_on && <div className="muted xs">{(a.status === 'revoked' ? 'Otorgado el ' : 'Desde el ') + fmt.fmtShort(a.granted_on)}</div>}
                {a.notes && <div className="muted xs">{a.notes}</div>}
              </div>
              {canEdit && (
                <div className="row-actions">
                  {a.status === 'requested' && <button type="button" className="btn" data-variant="outline" data-size="xs" disabled={busy} aria-label={'Marcar otorgado el acceso a ' + platform(a.platform)}
                    onClick={() => void run(() => actions.grantAccess(a.id, today), 'Acceso otorgado', platform(a.platform))}><Icon name="check" className="i sm" />Marcar otorgado</button>}
                  <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" aria-label={'Editar acceso a ' + platform(a.platform)} title="Editar" onClick={() => edit(a)}><Icon name="pencil" className="i sm" /></button>
                  <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" aria-label={'Eliminar acceso a ' + platform(a.platform)} title="Eliminar"
                    onClick={() => ask({ title: '¿Quitar el acceso a ' + platform(a.platform) + '?', desc: 'Se borra solo del registro. Si todavía tenemos acceso en la plataforma, quitalo allá también.',
                      label: 'Quitar del registro', run: () => run(() => actions.removeAccess(a.id), 'Acceso quitado del registro') })}><Icon name="trash" className="i sm" /></button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {detail && !list.length && !ac && (
        <div className="empty-state compact"><span className="ic"><Icon name="key" /></span><strong>No hay accesos registrados</strong>
          {canEdit && <span>Anotá los que pediste (Meta BM, Google Ads, GA4…) y marcalos cuando te los den.</span>}</div>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------- onboarding
export function OnboardingTab({ cid, view, actions, detail, detailLoading, canEdit, ask, report, hidden }: TabProps) {
  const { fmt } = view;
  const [newItem, setNewItem] = useState('');
  const [editItem, setEditItem] = useState<{ id: string; title: string } | null>(null);
  const [error, setError] = useState('');
  const { busy, run } = useRun(setError);
  const items = (detail?.items ?? []).slice().sort((a, b) => a.position - b.position);
  const done = items.filter(i => i.done_at).length;
  const pct = fmt.pct(done, items.length) as number;
  useEffect(() => report('item', { dirty: !!newItem.trim() || !!editItem }), [newItem, editItem]);

  const add = async () => {
    const t = newItem.trim(), v = validateItemTitle(t) as string;
    if (v) { setError(v); document.getElementById('cl-new-item')?.focus(); return; }
    const pos = items.reduce((m, i) => Math.max(m, i.position), -1) + 1;
    if (await run(() => actions.addItem(cid, t, pos))) { setNewItem(''); requestAnimationFrame(() => document.getElementById('cl-new-item')?.focus()); }
  };
  const saveRename = async () => {
    const e = editItem; if (!e) return;
    const i = items.find(x => x.id === e.id);
    if (!i || e.title.trim() === i.title) { setEditItem(null); return; }
    const v = validateItemTitle(e.title) as string; if (v) { setError(v); return; }
    if (await run(() => actions.renameItem(e.id, e.title.trim()))) setEditItem(null);
  };
  const move = async (i: Item, dir: -1 | 1) => {
    const k = items.findIndex(x => x.id === i.id), j = k + dir; if (j < 0 || j >= items.length) return;
    let a: Pick<Item, 'id' | 'position'> = items[k]!, b: Pick<Item, 'id' | 'position'> = items[j]!;
    if (a.position === b.position) { a = { id: a.id, position: k }; b = { id: b.id, position: j }; }   // posiciones repetidas: se ordenan por índice
    await run(() => actions.swapItems(a, b));
    requestAnimationFrame(() => document.getElementById(`cl-item-${i.id}-${dir < 0 ? 'up' : 'down'}`)?.focus());
  };

  return (
    <Panel id="onboarding" hidden={hidden}>
      {items.length > 0 && (
        <div className="stack-xs">
          <div className="row small"><strong className="grow">Checklist de onboarding</strong><span className="tnum">{done + ' de ' + items.length}</span></div>
          <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Avance del onboarding"><span style={{ width: pct + '%', background: 'var(--status-done)' }} /></div>
          {done === items.length && <span className="muted xs">Onboarding completo.</span>}
        </div>
      )}
      <Skeleton rows={3} show={detailLoading} />
      {items.length > 0 && (
        <ul className="mini-list cl-checklist" aria-label="Ítems del onboarding">
          {items.map((i, k) => (
            <li key={i.id} className={'cl-item' + (i.done_at ? ' done' : '')}>
              <input type="checkbox" className="input" id={'cl-item-' + i.id} checked={!!i.done_at} disabled={!canEdit || busy} onChange={() => void run(() => actions.setItemDone(i.id, !i.done_at, view.me?.id))} />
              <div className="grow cl-min0">
                {editItem?.id === i.id ? (
                  <form className="row gap-xs" onSubmit={e => { e.preventDefault(); void saveRename(); }}>
                    <input className="input sm grow" id="cl-item-edit" maxLength={200} aria-label="Nuevo nombre del ítem" value={editItem.title} autoFocus
                      onChange={e => setEditItem({ ...editItem, title: e.target.value })} onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setEditItem(null); } }} />
                    <button type="submit" className="btn" data-size="xs" disabled={busy}>Guardar</button></form>
                ) : <label className="cl-item-title" htmlFor={'cl-item-' + i.id}>{i.title}</label>}
                {i.done_at && <div className="muted xs">{'Listo el ' + fmt.fmtShort(fmt.dayIn(i.done_at)) + (view.memberName(i.done_by) ? ' · ' + view.memberName(i.done_by) : '')}</div>}
              </div>
              {canEdit && editItem?.id !== i.id && (
                <div className="row-actions">
                  <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" id={'cl-item-' + i.id + '-up'} disabled={k === 0 || busy} aria-label={'Subir «' + i.title + '»'} title="Subir" onClick={() => void move(i, -1)}><Icon name="chevron-down" className="i sm rot-180" /></button>
                  <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" id={'cl-item-' + i.id + '-down'} disabled={k === items.length - 1 || busy} aria-label={'Bajar «' + i.title + '»'} title="Bajar" onClick={() => void move(i, 1)}><Icon name="chevron-down" className="i sm" /></button>
                  <button type="button" className="btn" data-variant="ghost" data-size="icon-sm" aria-label={'Renombrar «' + i.title + '»'} title="Renombrar" onClick={() => { setEditItem({ id: i.id, title: i.title }); setError(''); }}><Icon name="pencil" className="i sm" /></button>
                  <button type="button" className="btn" data-variant="ghost" data-size="icon-xs" disabled={busy} aria-label={'Eliminar «' + i.title + '»'} title="Eliminar"
                    onClick={() => ask({ title: '¿Quitar «' + i.title + '»?', desc: 'Se borra el ítem del checklist de onboarding.', label: 'Quitar ítem', run: () => run(() => actions.removeItem(i.id), 'Ítem quitado', i.title) })}><Icon name="trash" className="i sm" /></button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {detail && !items.length && (
        <div className="empty-state compact"><span className="ic"><Icon name="list-check" /></span><strong>El checklist está vacío</strong>{canEdit && <span>Agregá los pasos para arrancar con este cliente.</span>}</div>
      )}
      {canEdit && detail && (
        <form className="row gap-sm" onSubmit={e => { e.preventDefault(); void add(); }}>
          <label className="sr-only" htmlFor="cl-new-item">Nuevo ítem del checklist</label>
          <input className="input grow" id="cl-new-item" maxLength={200} autoComplete="off" placeholder="Nuevo ítem: «Acceso a TikTok Ads»…" value={newItem} onChange={e => { setNewItem(e.target.value); setError(''); }} />
          <button type="submit" className="btn" data-variant="outline" disabled={busy || !newItem.trim()}><Icon name="plus" />Agregar</button>
        </form>
      )}
      <ErrorAlert text={error} />
    </Panel>
  );
}

// ---------------------------------------------------------------- historial
export function ActivityTab({ cid, view, actions, detail, detailLoading, canEdit, report, hidden }: TabProps) {
  const { fmt } = view;
  const [act, setAct] = useState({ kind: 'note', body: '', happened_at: localInput() as string });
  const [error, setError] = useState('');
  const { busy, run } = useRun(setError);
  const list = (detail?.activity ?? []).slice().sort((a, b) => String(b.happened_at).localeCompare(String(a.happened_at)));
  useEffect(() => report('act', { dirty: !!act.body.trim() }), [act.body]);

  const add = async () => {
    if (busy) return;
    const a = { client_id: cid, kind: act.kind, body: act.body.trim(), happened_at: act.happened_at ? new Date(act.happened_at).toISOString() : '' };
    const v = validateActivity(a) as string;
    if (v) { setError(v); document.getElementById('cl-act-body')?.focus(); return; }
    if (await run(() => actions.addActivity(a, view.me?.id), 'Se agregó al historial', lbl('activityKind', a.kind))) setAct({ kind: a.kind, body: '', happened_at: localInput() as string });
  };

  return (
    <Panel id="actividad" hidden={hidden}>
      {canEdit && (
        <form className="mini-list form-box cl-form" onSubmit={e => { e.preventDefault(); void add(); }} noValidate>
          <div className="grid2">
            <div className="field"><label className="label" htmlFor="cl-act-kind">Tipo</label>
              <select className="select" id="cl-act-kind" value={act.kind} onChange={e => setAct({ ...act, kind: e.target.value })}>
                {(KINDS as string[]).map(k => <option key={k} value={k}>{lbl('activityKind', k)}</option>)}</select></div>
            <div className="field"><label className="label" htmlFor="cl-act-when">Cuándo</label>
              <input className="input" type="datetime-local" id="cl-act-when" value={act.happened_at} onChange={e => setAct({ ...act, happened_at: e.target.value })} /></div>
          </div>
          <div className="field"><label className="label" htmlFor="cl-act-body">Qué pasó</label>
            <textarea className="textarea" id="cl-act-body" rows={2} maxLength={4000} placeholder="Resumen de la llamada, acuerdos, próximos pasos…" value={act.body}
              onChange={e => { setAct({ ...act, body: e.target.value }); setError(''); }}
              onKeyDown={e => { if (isSubmitShortcut(e)) { e.preventDefault(); e.stopPropagation(); void add(); } }} /></div>
          <ErrorAlert text={error} />
          <div className="row end"><button type="submit" className="btn" data-size="sm" disabled={busy || !act.body.trim()}>{busy ? 'Guardando…' : 'Agregar al historial'}</button></div>
        </form>
      )}
      <Skeleton show={detailLoading} />
      {list.length > 0 && (
        <ol className="cl-timeline" aria-label="Historial del cliente">
          {list.map(a => (
            <li key={a.id}>
              <span className="cl-tl-ic" aria-hidden="true"><Icon name={(ACT_ICON as Record<string, string>)[a.kind] ?? 'pencil'} className="i sm" /></span>
              <div className="stack-2xs cl-min0">
                <div className="xs muted"><strong className="cl-tl-kind">{lbl('activityKind', a.kind)}</strong> · <span>{view.memberName(a.author_id) || 'Alguien del equipo'}</span> · <time dateTime={a.happened_at} title={fmt.when(a.happened_at)}>{fmt.when(a.happened_at)}</time></div>
                <p className="small cl-tl-body">{a.body}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
      {detail && !list.length && (
        <div className="empty-state compact"><span className="ic"><Icon name="message" /></span><strong>Sin historial todavía</strong>
          <span>Anotá llamadas, reuniones y acuerdos: así cualquiera del equipo sabe en qué está el cliente.</span></div>
      )}
    </Panel>
  );
}
